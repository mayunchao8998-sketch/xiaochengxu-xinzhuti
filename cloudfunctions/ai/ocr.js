// 腾讯云文字识别：通用印刷体（认字 + 坐标）与车牌识别。
// 密钥与 settle 同一对，配在 ai 云函数的环境变量里（TENCENT_SECRET_ID / TENCENT_SECRET_KEY）。
const cloud = require('wx-server-sdk');

const SID = process.env.TENCENT_SECRET_ID || '';
const SKEY = process.env.TENCENT_SECRET_KEY || '';
const REGION = process.env.TENCENT_OCR_REGION || 'ap-guangzhou';

let _client = null;              // lab 注入假客户端：{ GeneralBasicOCR, LicensePlateOCR }
function _setClient(c) { _client = c; }

function client() {
  if (_client) return _client;
  // 走查 M4：部署细节（环境变量名）不该弹给库管、业务员看，只记日志给运维
  if (!SID || !SKEY) {
    console.error('[ocr] 未配置 TENCENT_SECRET_ID / TENCENT_SECRET_KEY（云函数 ai 的环境变量）');
    throw new Error('识别服务暂不可用，请联系管理员');
  }
  let C;
  try { C = require('tencentcloud-sdk-nodejs/tencentcloud/services/ocr/v20181119/ocr_client').Client; }
  catch (e) { C = require('tencentcloud-sdk-nodejs').ocr.v20181119.Client; }
  _client = new C({ credential: { secretId: SID, secretKey: SKEY }, region: REGION,
    profile: { httpProfile: { endpoint: 'ocr.tencentcloudapi.com', reqTimeout: 15 } } });
  return _client;
}

function explain(e) {
  const all = String((e && e.code) || '') + ' ' + String((e && e.message) || e);
  // 走查 M4：密钥、账户这类问题只说「联系管理员」，原始英文报错进日志，不弹给用户
  if (/AuthFailure|SecretId|Signature|UnauthorizedOperation|NotOpen|ResourceNotFound|Arrears|Balance/i.test(all)) {
    console.error('[ocr] 服务侧问题：' + all.slice(0, 200));
    return '识别服务暂不可用，请联系管理员';
  }
  if (/LimitExceeded|Quota|FreqLimit/i.test(all)) return '识别用得太频繁了，过一会儿再试';
  if (/FailedOperation\.(NoPlate|OcrFailed|ImageNoText)|NoText|NoPlate/i.test(all)) return '';
  console.error('[ocr] ' + all.slice(0, 200));
  return '这张图没认出来，可以手动填';
}

async function b64(fileID) {
  const r = await cloud.downloadFile({ fileID });
  return r.fileContent;
}

// 通用认字：返回 [{ text, x, y, w, h }]
async function readText(fileID, buf, extra) {
  const data = buf || await b64(fileID);
  try {
    const r = await client().GeneralBasicOCR(Object.assign({ ImageBase64: data.toString('base64') }, extra || {}));
    return ((r && r.TextDetections) || []).map(d => {
      const p = (d.Polygon || []);
      const xs = p.map(q => q.X), ys = p.map(q => q.Y);
      return { text: String(d.DetectedText || ''), x: xs.length ? Math.min(...xs) : 0, y: ys.length ? Math.min(...ys) : 0,   // 真实最小值（原 Math.min(...xs, 0) 对正坐标恒为 0，toLines 把整页并成一行）；空数组取 0
              
               w: xs.length ? Math.max(...xs) - Math.min(...xs) : 0, h: ys.length ? Math.max(...ys) - Math.min(...ys) : 0 };
    });
  } catch (e) {
    const m = explain(e); if (!m) return []; throw new Error(m);
  }
}

// 车牌：返回 [{ plate, conf, color }]，一张图可能有多块牌
async function readPlates(fileID, buf) {
  const data = buf || await b64(fileID);
  try {
    const r = await client().LicensePlateOCR({ ImageBase64: data.toString('base64') });
    const list = (r && r.LicensePlateInfos && r.LicensePlateInfos.length) ? r.LicensePlateInfos
      : (r && r.Number ? [{ Number: r.Number, Confidence: r.Confidence, Color: r.Color }] : []);
    return list.map(x => ({ plate: String(x.Number || ''), conf: Number(x.Confidence || 0), color: String(x.Color || '') }));
  } catch (e) {
    const m = explain(e); if (!m) return []; throw new Error(m);
  }
}

// OCR 结果按行拼（给模型读的纯文字版本，带行号和大致坐标）
function toLines(cells) {
  const cs = (cells || []).filter(c => c && c.text).map(c => Object.assign({}, c, { cy: c.y + c.h / 2 }));
  cs.sort((a, b) => a.cy - b.cy || a.x - b.x);
  const rows = [];
  cs.forEach(c => {
    const r = rows[rows.length - 1];
    if (r && Math.abs(r.cy - c.cy) <= Math.max(8, c.h * 0.6)) { r.cells.push(c); r.cy = (r.cy + c.cy) / 2; }
    else rows.push({ cy: c.cy, cells: [c] });
  });
  return rows.map(r => r.cells.sort((a, b) => a.x - b.x).map(c => c.text).join('  '));
}

// ---------- 问088 PDF：先取文字层（L083），没有再逐页 OCR（L328）；读之前先估页数，超限只读前 10 页并照实说 ----------
//   通用文字识别一次只认 PDF 的一页（IsPdf＋PdfPageNumber），所以逐页读：串行，不并发。
//   3 页以内全读；4～10 页逐页全读；超过 10 页只读前 10 页，其余页数记 cut，由页面提示「请对照原件补全」。
//   页数从文件里数 /Type /Page；压缩对象流里的页数数不出来（返回 0）时，最多先读 3 页、遇到空页就停，并标 unknown。
//   局限：只读版面文字，扫描件质量差或加密 PDF 读不出就是空，照旧走「没认出来」；未用真服务验证过 IsPdf 参数，上线前需真样本复核。
const zlib = require('zlib');
const PDF_FULL = 3, PDF_MAX = 10, PDF_MAX_PAGES = PDF_MAX;
function isPdf(buf) { return !!(buf && buf.length && buf.slice(0, 5).toString('latin1') === '%PDF-'); }
function pdfPageCount(buf) {
  const t = Buffer.isBuffer(buf) ? buf.toString('latin1') : String(buf || '');
  if (t.slice(0, 5) !== '%PDF-') return 0;
  return (t.match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length;
}
function pdfPlan(pages) {
  if (!(pages > 0)) return { read: PDF_FULL, cut: 0, unknown: true };
  if (pages <= PDF_FULL) return { read: pages, cut: 0, unknown: false };
  return { read: Math.min(pages, PDF_MAX), cut: Math.max(0, pages - PDF_MAX), unknown: false };
}
// PDF 字符串转义解码（\n \r \t \b \f、\ddd 八进制、\续行），返回原始字节；filetext.js 复用
function pdfUnescape(raw) {
  const out = []; let i = 0;
  while (i < raw.length) {
    const c = raw[i];
    if (c === 0x5c && i + 1 < raw.length) {
      const n = raw[i + 1];
      if (n >= 0x30 && n <= 0x37) { let j = i + 1, v = 0, k = 0; while (k < 3 && j < raw.length && raw[j] >= 0x30 && raw[j] <= 0x37) { v = v * 8 + raw[j] - 0x30; j++; k++; } out.push(v & 255); i = j; continue; }
      if (n === 0x0a || n === 0x0d) { i += 2; continue; }   // 反斜杠加换行＝续行，不产出字符
      const m = { 0x6e: 10, 0x72: 13, 0x74: 9, 0x62: 8, 0x66: 12 }[n];
      out.push(m !== undefined ? m : n); i += 2; continue;
    }
    out.push(c); i++;
  }
  return Buffer.from(out);
}
function pdfStr(raw) {
  const b = pdfUnescape(raw);
  if (b.length >= 2 && b[0] === 0xfe && b[1] === 0xff) { let t = ''; for (let k = 2; k + 1 < b.length; k += 2) t += String.fromCharCode(b[k] * 256 + b[k + 1]); return t; }
  return b.toString('latin1').replace(/[^\x20-\x7e]/g, '');   // 单字节字体只认可见 ASCII；中文字体用 CID 编码，无 ToUnicode 解不出，交给 OCR
}
function pdfContentText(content) {
  const cells = []; let line = [];
  const flush = () => { if (line.length) { cells.push(line.join('')); line = []; } };
  const re = /\(((?:\\.|[^\\)])*)\)\s*Tj|\[((?:\\.|[^\]\\])*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj|(T\*|Td|TD|Tm|ET|')/g;
  let m;
  while ((m = re.exec(content))) {
    if (m[4]) { flush(); continue; }
    if (m[1] !== undefined) line.push(pdfStr(Buffer.from(m[1], 'latin1')));
    else if (m[2] !== undefined) { const r2 = /\(((?:\\.|[^\\)])*)\)|<([0-9A-Fa-f\s]+)>/g; let q; while ((q = r2.exec(m[2]))) { if (q[1] !== undefined) line.push(pdfStr(Buffer.from(q[1], 'latin1'))); else { const h = q[2].replace(/\s/g, ''); if (/^FEFF/i.test(h)) line.push(pdfStr(Buffer.from(h, 'hex'))); } } }
    else if (m[3] !== undefined) { const h = m[3].replace(/\s/g, ''); if (/^FEFF/i.test(h)) line.push(pdfStr(Buffer.from(h, 'hex'))); }
  }
  flush();
  return cells;
}
// 取文字层：返回 { lines, usable }。usable＝可读字符够多（≥ 30 个有效字，且可见字占比 ≥ 0.8），否则当没有文字层（扫描件），走 OCR
function pdfText(buf) {
  const lines = [];
  if (!isPdf(buf)) return { lines, usable: false };
  const s = buf.toString('latin1');
  const re = /stream\r?\n/g; let m;
  while ((m = re.exec(s))) {
    const st = m.index + m[0].length, en = s.indexOf('endstream', st);
    if (en < 0) break;
    let body = buf.slice(st, en);
    re.lastIndex = en + 9;
    let txt = null;
    try { txt = zlib.inflateSync(body).toString('latin1'); } catch (e) { txt = body.toString('latin1'); }
    if (!/\bBT\b/.test(txt)) continue;
    pdfContentText(txt).forEach(t => { if (t.trim()) lines.push(t.trim()); });
  }
  const all = lines.join('');
  const good = (all.match(/[一-龥A-Za-z0-9.,:：\-\/Φ×]/g) || []).length;
  return { lines, usable: good >= 30 && good / Math.max(1, all.length) >= 0.8 };
}
// 读 PDF：文字层可用就用，不调 OCR；否则逐页 OCR（串行）。
// 返回 { via, lines, cells, pages, used, read, cut, unknown }：used 与 read 同值；cells 仅 OCR 路径有（页与页错开，不混行）
async function readPdf(fileID, buf) {
  const data = buf || await b64(fileID);
  if (!isPdf(data)) throw new Error('这个文件不是有效的 PDF');
  const pages = pdfPageCount(data);
  const layer = pdfText(data);
  if (layer.usable) return { via: 'text', pages, used: pages, read: pages, cut: 0, unknown: false, lines: layer.lines, cells: [] };
  const plan = pdfPlan(pages);
  const cells = []; let off = 0, read = 0;
  let partial = false, failPage = 0;
  for (let n = 1; n <= plan.read; n++) {
    let cs;
    try { cs = await readText(fileID, data, { IsPdf: true, PdfPageNumber: n }); }
    catch (e) {
      if (!read) throw e;                  // 一页都没读到：照旧抛错
      partial = true; failPage = n; break; // 某页失败（限流等）：停在这一页，已读的页保留
    }
    if (plan.unknown && !cs.length) break;
    read++;
    let maxY = 0;
    cs.forEach(c => { cells.push(Object.assign({}, c, { y: c.y + off })); maxY = Math.max(maxY, c.y + c.h); });
    off += maxY + 100;   // 下一页接在上一页下面，按行拼时页与页不混行
  }
  if (partial) return { via: 'ocr', pages, used: read, read, cut: 0, unknown: plan.unknown, partial: true, failPage, lines: toLines(cells), cells };
  return { via: 'ocr', pages, used: read, read, cut: plan.cut, unknown: plan.unknown, lines: toLines(cells), cells };
}

module.exports = { readText, readPlates, readPdf, pdfPageCount, pdfPlan, pdfStr, pdfUnescape, pdfContentText, pdfText, PDF_MAX_PAGES, PDF_MAX, PDF_FULL, toLines, b64, _setClient };
