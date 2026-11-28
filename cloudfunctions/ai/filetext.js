// 2026-10-19 P83-2 上传文件：把用户传的 Excel（xlsx）和 PDF 读成文字，交给模型当资料。
// 只读内容：不执行宏（xlsx 不读 VBA、不读公式串）、不访问外链（超链接、PDF 里的链接和脚本一律不碰）、不联网。
// 依赖：xlsx（package.json 已有 0.18.5，带原型污染防护）；PDF 用 Node 自带 zlib 解析、字符串转义复用 ocr.js，不新增任何依赖。
// 入口与 docx.js（m1019-088H）同形：toText(buf, name, opts)；也可直接调 xlsxToText(buf, opts)／pdfToText(buf, opts)。
// 返回：成功 { ok:true, kind, pages, readPages:[页号], text, chars, truncated, total }；失败 { ok:false, err }。
// 文字超过 MAX_CHARS 截断并在末尾标「已截断」；文件超过大小上限报出具体数字。
'use strict';
const zlib = require('zlib');
// PDF 字符串转义解码复用 ocr.js 的 pdfUnescape，不再自己写一套（ocr.js 依赖云函数 SDK，lab 里由桩提供）
const ocr = require('./ocr.js');

const MAX_XLSX_BYTES = 5 * 1024 * 1024;     // xlsx 文件上限 5 MB
const MAX_PDF_BYTES = 10 * 1024 * 1024;     // pdf 文件上限 10 MB
const MAX_DOCX_BYTES = 5 * 1024 * 1024;    // docx 文件上限 5 MB（与端上 FILE_MAX.docx 一致）
const MAX_CHARS = 20000;                    // 交给模型的文字上限
const MAX_UNZIP_BYTES = 50 * 1024 * 1024;   // xlsx 解压后总大小上限（防压缩炸弹）
const MAX_SHEETS = 20, MAX_ROWS = 2000;     // 每本最多读 20 张表、每张最多读 2000 行
const MAX_PDF_PAGES = 200;                  // pdf 最多解析 200 页
const MAX_STREAM = 20 * 1024 * 1024;        // pdf 单个流解压后上限

const mb = n => (n / 1024 / 1024).toFixed(2) + ' MB';
const limMb = n => (n / 1024 / 1024) + ' MB';
function tooBig(size, limit) { return '文件 ' + mb(size) + '，超过上限 ' + limMb(limit); }
function kindOf(name) {
  const m = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
  const x = m ? m[1].toLowerCase() : '';
  return x === 'xlsx' ? 'xlsx' : (x === 'pdf' ? 'pdf' : (x === 'docx' ? 'docx' : ''));
}
// 截断：超出 max 字就砍，并在末尾标「已截断」（标记本身不计入上限，便于核对）
function clipText(text, max) {
  const t = String(text === undefined || text === null ? '' : text), cap = max || MAX_CHARS;
  if (t.length <= cap) return { text: t, truncated: false, total: t.length };
  return { text: t.slice(0, cap) + '\n【已截断：共 ' + t.length + ' 字，只读了前 ' + cap + ' 字】', truncated: true, total: t.length };
}
function finish(kind, pages, parts, max) {
  // parts: [{ page, text }]，按页顺序；整体超限就截断，读到哪一页记哪一页
  let acc = '', total = 0, truncated = false; const readPages = [];
  const cap = max || MAX_CHARS;
  for (let i = 0; i < parts.length; i++) {
    const seg = '【第 ' + parts[i].page + ' 页】\n' + parts[i].text;
    total += seg.length + (acc ? 1 : 0);
    if (truncated) continue;
    const next = acc ? acc + '\n' + seg : seg;
    if (next.length > cap) { acc = next.slice(0, cap); truncated = true; readPages.push(parts[i].page); continue; }
    acc = next; readPages.push(parts[i].page);
  }
  if (truncated) acc += '\n【已截断：共 ' + total + ' 字，只读了前 ' + cap + ' 字】';
  return { ok: true, kind: kind, pages: pages, readPages: readPages, text: acc, chars: Math.min(total, cap), truncated: truncated, total: total };
}

// ───────── xlsx ─────────
// 读 zip 中央目录，累加解压后大小；超限一律不交给 xlsx 库去解（压缩炸弹）
function unzipSize(buf) {
  let sum = 0, n = 0;
  for (let i = Math.max(0, buf.length - 22); i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      n = buf.readUInt16LE(i + 10); let p = buf.readUInt32LE(i + 16);
      for (let k = 0; k < n && p + 46 <= buf.length && buf.readUInt32LE(p) === 0x02014b50; k++) {
        sum += buf.readUInt32LE(p + 24);
        p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
      }
      return sum;
    }
  }
  return -1;
}
// Object.prototype 快照与还原：返回 true 表示解析期间原型被动过（已还原）
function protoSnap() {
  return Reflect.ownKeys(Object.prototype).map(k => [k, Object.getOwnPropertyDescriptor(Object.prototype, k)]);
}
function protoRestore(snap) {
  let dirty = false; const seen = new Set();
  snap.forEach(pair => {
    const k = pair[0], d = pair[1]; seen.add(k);
    const n = Object.getOwnPropertyDescriptor(Object.prototype, k);
    if (!n || n.value !== d.value || n.get !== d.get || n.set !== d.set) { dirty = true; try { Object.defineProperty(Object.prototype, k, d); } catch (e) { /* 不可改的跳过 */ } }
  });
  Reflect.ownKeys(Object.prototype).forEach(k => { if (!seen.has(k)) { dirty = true; try { delete Object.prototype[k]; } catch (e) { /* 不可删的跳过 */ } } });
  return dirty;
}
function xlsxToText(buf, opts) {
  opts = opts || {};
  const max = opts.maxBytes || MAX_XLSX_BYTES;
  if (!Buffer.isBuffer(buf)) return { ok: false, err: '没收到文件内容' };
  if (buf.length > max) return { ok: false, err: tooBig(buf.length, max) };
  if (buf.length < 4 || buf.readUInt32LE(0) !== 0x04034b50) return { ok: false, err: '不是有效的 xlsx 文件（只收 .xlsx，旧版 .xls 请另存为 .xlsx）' };
  const us = unzipSize(buf);
  if (us < 0) return { ok: false, err: 'xlsx 文件结构损坏，读不出来' };
  if (us > MAX_UNZIP_BYTES) return { ok: false, err: '表格展开后 ' + mb(us) + '，超过上限 ' + limMb(MAX_UNZIP_BYTES) };
  let XLSX;
  try { XLSX = opts.xlsx || require('xlsx'); } catch (e) { return { ok: false, err: '表格读取组件不可用，请联系管理员' }; }
  // 原型污染防护：xlsx 0.18.5 有 CVE-2023-30533（解析恶意文件会写 Object.prototype）。
  // 解析前记下 Object.prototype 的全部自有属性，解析后比对：多出的键删掉、被改的恢复，并按失败返回。
  // 上线换用 0.19.3+（SheetJS 官方 CDN 版）后可去掉这层防护，见 docs/上线-20261010/上线说明.md。
  const snap = protoSnap();
  let wb, parts = [], names = [], failed = '';
  try {
    try {
      // bookVBA/cellFormula 关：不读宏、不读公式串；sheetRows 限每张表读入行数；其余用不到的一律关
      wb = XLSX.read(buf, { type: 'buffer', bookVBA: false, cellFormula: false, cellHTML: false, cellStyles: false, cellNF: false, bookProps: false, bookDeps: false, bookFiles: false, cellDates: false, sheetStubs: false, sheetRows: MAX_ROWS });
    } catch (e) { failed = 'xlsx 文件读不出来，可能已损坏或有密码'; }
    if (!failed) {
      // 表名只取字符串；表对象只认自有属性（表名叫 __proto__ 之类时不会取到原型）
      names = (wb.SheetNames || []).filter(nm => typeof nm === 'string');
      const sheets = wb.Sheets || {};
      names.slice(0, MAX_SHEETS).forEach((nm, i) => {
        if (!Object.prototype.hasOwnProperty.call(sheets, nm)) return;
        const ws = sheets[nm]; if (!ws) return;
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false, blankrows: false });
        // 单元格值只取字符串和数字，其余（对象、函数等）一律当空
        const cellStr = c => (typeof c === 'string' || typeof c === 'number') ? String(c).replace(/\s+/g, ' ').trim() : '';
        const lines = rows.map(r => (Array.isArray(r) ? r : []).map(cellStr))
          .map(r => { let k = r.length; while (k > 0 && r[k - 1] === '') k--; return r.slice(0, k).join(' | '); })
          .filter(s => s !== '');
        parts.push({ page: i + 1, text: '工作表：' + nm + '\n' + (lines.length ? lines.join('\n') : '（空表）') });
      });
    }
  } catch (e) { failed = failed || 'xlsx 文件读不出来，可能已损坏或有密码'; }
  if (protoRestore(snap)) return { ok: false, err: '文件内容异常，没读' };
  if (failed) return { ok: false, err: failed };
  if (!parts.length) return { ok: false, err: '这个表格里没有可读的内容' };
  const r = finish('xlsx', names.length, parts, opts.maxChars);
  if (names.length > MAX_SHEETS) { r.truncated = true; r.text += '\n【已截断：共 ' + names.length + ' 张表，只读了前 ' + MAX_SHEETS + ' 张】'; }
  return r;
}

// ───────── pdf（不依赖第三方库：zlib 解流、解对象流、认 ToUnicode，按页取文字）─────────
const L1 = b => Buffer.isBuffer(b) ? b.toString('latin1') : String(b);
function inflate(raw) { try { return zlib.inflateSync(raw, { maxOutputLength: MAX_STREAM }); } catch (e) { try { return zlib.inflateSync(raw, { maxOutputLength: MAX_STREAM, finishFlush: zlib.constants.Z_SYNC_FLUSH }); } catch (e2) { return null; } } }
function parsePdf(buf) {
  const s = L1(buf), objs = Object.create(null);
  const re = /(\d+)\s+(\d+)\s+obj\b/g; let m;
  while ((m = re.exec(s))) {
    const id = Number(m[1]), start = re.lastIndex;
    const end = s.indexOf('endobj', start); if (end < 0) break;
    const body = s.slice(start, end);
    let dict = body, data = null;
    const si = body.indexOf('stream');
    if (si >= 0 && /<<[\s\S]*>>\s*stream/.test(body.slice(0, si + 6))) {
      dict = body.slice(0, si);
      let ds = si + 6; if (body[ds] === '\r') ds++; if (body[ds] === '\n') ds++;
      let de = body.lastIndexOf('endstream'); if (de < 0) de = body.length;
      data = Buffer.from(body.slice(ds, de), 'latin1');
    }
    objs[id] = { dict: dict, data: data };
    re.lastIndex = end + 6;
  }
  // 流解码；对象流里的对象并入表
  Object.keys(objs).forEach(k => {
    const o = objs[k]; if (!o.data) return;
    if (/\/FlateDecode/.test(o.dict)) { const d = inflate(o.data); o.data = d; }
    else if (/\/Filter/.test(o.dict)) o.data = null;   // 不认的压缩（图片等）不读
  });
  Object.keys(objs).forEach(k => {
    const o = objs[k];
    if (!o.data || !/\/Type\s*\/ObjStm/.test(o.dict)) return;
    const n = Number((/\/N\s+(\d+)/.exec(o.dict) || [])[1]), first = Number((/\/First\s+(\d+)/.exec(o.dict) || [])[1]);
    if (!n || !first) return;
    const t = L1(o.data), nums = t.slice(0, first).trim().split(/\s+/).map(Number);
    for (let i = 0; i < n; i++) {
      const id = nums[i * 2], off = nums[i * 2 + 1], next = i + 1 < n ? nums[i * 2 + 3] : t.length - first;
      if (id !== undefined && !objs[id]) objs[id] = { dict: t.slice(first + off, first + next), data: null };
    }
  });
  return objs;
}
const refOf = (t, key) => { const m = new RegExp('/' + key + '\\s+(\\d+)\\s+\\d+\\s+R').exec(t || ''); return m ? Number(m[1]) : 0; };
function pageList(objs) {
  const pages = [];
  const seen = Object.create(null);
  const walk = id => {
    const o = objs[id]; if (!o || seen[id] || pages.length >= MAX_PDF_PAGES * 5) return; seen[id] = 1;
    if (/\/Type\s*\/Pages\b/.test(o.dict)) {
      const km = /\/Kids\s*\[([^\]]*)\]/.exec(o.dict);
      if (km) { const r = /(\d+)\s+\d+\s+R/g; let x; while ((x = r.exec(km[1]))) walk(Number(x[1])); }
    } else if (/\/Type\s*\/Page\b/.test(o.dict)) pages.push(id);
  };
  const cat = Object.keys(objs).find(k => /\/Type\s*\/Catalog\b/.test(objs[k].dict));
  const root = cat ? refOf(objs[cat].dict, 'Pages') : 0;
  if (root) walk(root);
  if (!pages.length) Object.keys(objs).map(Number).sort((a, b) => a - b).forEach(k => { if (/\/Type\s*\/Page\b/.test(objs[k].dict)) pages.push(k); });
  return pages;
}
function inherited(objs, id, key) {   // 页字典没有的项（Resources）沿 Parent 往上找
  for (let i = 0; i < 12 && id; i++) { const o = objs[id]; if (!o) return ''; if (new RegExp('/' + key + '\\b').test(o.dict)) return o.dict; id = refOf(o.dict, 'Parent'); }
  return '';
}
function fontMap(objs, pageId) {
  const rd = inherited(objs, pageId, 'Resources'); if (!rd) return {};
  let res = rd; const rr = refOf(rd, 'Resources'); if (rr && objs[rr]) res = objs[rr].dict;
  let fd = '';
  const fm = /\/Font\s*<<([\s\S]*?)>>/.exec(res);
  if (fm) fd = fm[1]; else { const fr = refOf(res, 'Font'); if (fr && objs[fr]) fd = objs[fr].dict; }
  const out = {}, r = /\/([^\s\/<>\[\]()]+)\s+(\d+)\s+\d+\s+R/g; let x;
  while ((x = r.exec(fd))) out[x[1]] = Number(x[2]);
  return out;
}
const hexStr = h => { h = h.replace(/\s+/g, ''); if (h.length % 2) h += '0'; return h; };
function u16(h) { let o = ''; for (let i = 0; i + 4 <= h.length; i += 4) o += String.fromCharCode(parseInt(h.slice(i, i + 4), 16)); return o; }
function parseCMap(text) {
  const map = Object.create(null); let width = 0;
  const cs = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text);
  if (cs) { const f = /<([0-9A-Fa-f]+)>/.exec(cs[1]); if (f) width = f[1].length / 2; }
  let m; const bc = /beginbfchar([\s\S]*?)endbfchar/g;
  while ((m = bc.exec(text))) { const r = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g; let x; while ((x = r.exec(m[1]))) map[parseInt(x[1], 16)] = u16(hexStr(x[2])); }
  const br = /beginbfrange([\s\S]*?)endbfrange/g;
  while ((m = br.exec(text))) {
    const r = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f\s]+>|\[[^\]]*\])/g; let x;
    while ((x = r.exec(m[1]))) {
      const lo = parseInt(x[1], 16), hi = Math.min(parseInt(x[2], 16), lo + 65535);
      if (x[3][0] === '[') { const items = x[3].match(/<([0-9A-Fa-f]+)>/g) || []; items.forEach((it, i) => { map[lo + i] = u16(hexStr(it.slice(1, -1))); }); }
      else { const base = u16(hexStr(x[3].slice(1, -1))); for (let c = lo; c <= hi; c++) { const ch = base.length ? base.slice(0, -1) + String.fromCharCode(base.charCodeAt(base.length - 1) + (c - lo)) : ''; map[c] = ch; } }
    }
  }
  return { map: map, width: width };
}
function fontOf(objs, id, cache) {
  if (cache[id]) return cache[id];
  const o = objs[id] || { dict: '' }; let f = { map: null, width: 1 };
  const tu = refOf(o.dict, 'ToUnicode');
  if (tu && objs[tu] && objs[tu].data) { const cm = parseCMap(L1(objs[tu].data)); f = { map: cm.map, width: cm.width || (/\/Type0/.test(o.dict) ? 2 : 1) }; }
  else if (/\/Type0/.test(o.dict)) f = { map: null, width: 2, none: true };   // 复合字体没有 ToUnicode：认不出，宁可空也不乱码
  cache[id] = f; return f;
}
function decodeStr(bytes, font) {   // bytes: latin1 字符串
  if (!font || !font.map) { if (font && font.none) return ''; return bytes.replace(/[\x00-\x08\x0e-\x1f]/g, ''); }
  let o = '';
  if (font.width === 2) { for (let i = 0; i + 1 < bytes.length; i += 2) { const c = bytes.charCodeAt(i) * 256 + bytes.charCodeAt(i + 1); o += font.map[c] !== undefined ? font.map[c] : ''; } }
  else for (let i = 0; i < bytes.length; i++) { const c = bytes.charCodeAt(i); o += font.map[c] !== undefined ? font.map[c] : String.fromCharCode(c); }
  return o;
}
// 内容流：取出文字，Td/TD/Tm/T*/'/" 当换行，TJ 里大的负间距当空格
function contentText(cs, fonts, objs, cache) {
  let i = 0, out = '', stack = [], font = null;
  const n = cs.length;
  const num = x => Number(x);
  while (i < n) {
    const c = cs[i];
    if (c === '(') {
      // 找配对的右括号（跳过转义），括号内原文交给 ocr.pdfUnescape 解转义
      let d = 1, j = i + 1;
      while (j < n && d > 0) {
        const ch = cs[j];
        if (ch === '\\') { j += 2; continue; }
        if (ch === '(') d++; else if (ch === ')') { d--; if (d === 0) break; }
        j++;
      }
      const s = ocr.pdfUnescape(Buffer.from(cs.slice(i + 1, Math.min(j, n)), 'latin1')).toString('latin1');
      stack.push({ t: 's', v: s }); i = j + 1; continue;
    }
    if (c === '<' && cs[i + 1] === '<') { i += 2; stack.push({ t: 'x' }); continue; }
    if (c === '>' && cs[i + 1] === '>') { i += 2; continue; }
    if (c === '<') {
      const j = cs.indexOf('>', i); if (j < 0) break;
      const h = hexStr(cs.slice(i + 1, j)); let s = ''; for (let k = 0; k + 2 <= h.length; k += 2) s += String.fromCharCode(parseInt(h.slice(k, k + 2), 16));
      stack.push({ t: 's', v: s }); i = j + 1; continue;
    }
    if (c === '[') { stack.push({ t: '[' }); i++; continue; }
    if (c === ']') { const arr = []; while (stack.length && stack[stack.length - 1].t !== '[') arr.unshift(stack.pop()); stack.pop(); stack.push({ t: 'a', v: arr }); i++; continue; }
    if (c === '/') { let j = i + 1; while (j < n && !/[\s\/<>\[\]()]/.test(cs[j])) j++; stack.push({ t: 'n', v: cs.slice(i + 1, j) }); i = j; continue; }
    if (c === '%') { while (i < n && cs[i] !== '\n' && cs[i] !== '\r') i++; continue; }
    if (/\s/.test(c)) { i++; continue; }
    let j = i; while (j < n && !/[\s\/<>\[\]()%]/.test(cs[j])) j++;
    const tok = cs.slice(i, j); i = j > i ? j : i + 1;
    if (/^[-+]?(\d+\.?\d*|\.\d+)$/.test(tok)) { stack.push({ t: 'd', v: num(tok) }); continue; }
    // 运算符
    if (tok === 'Tf') { const nm = stack.filter(x => x.t === 'n').pop(); font = nm && fonts[nm.v] ? fontOf(objs, fonts[nm.v], cache) : null; }
    else if (tok === 'Tj' || tok === "'" || tok === '"') { if (tok !== 'Tj') out += '\n'; const st = stack.filter(x => x.t === 's').pop(); if (st) out += decodeStr(st.v, font); }
    else if (tok === 'TJ') { const a = stack.filter(x => x.t === 'a').pop(); if (a) a.v.forEach(x => { if (x.t === 's') out += decodeStr(x.v, font); else if (x.t === 'd' && x.v < -200) out += ' '; }); }
    else if (tok === 'Td' || tok === 'TD') { const ds = stack.filter(x => x.t === 'd'); const ty = ds.length >= 2 ? ds[ds.length - 1].v : 0; if (ty !== 0) out += '\n'; else out += ' '; }
    else if (tok === 'T*' || tok === 'Tm') out += '\n';
    else if (tok === 'ET') out += '\n';
    stack = [];
  }
  return out.replace(/[ \t]+\n/g, '\n').replace(/\n{2,}/g, '\n').replace(/[ \t]{2,}/g, ' ').trim();
}
function pdfToText(buf, opts) {
  opts = opts || {};
  const max = opts.maxBytes || MAX_PDF_BYTES;
  if (!Buffer.isBuffer(buf)) return { ok: false, err: '没收到文件内容' };
  if (buf.length > max) return { ok: false, err: tooBig(buf.length, max) };
  if (buf.slice(0, 1024).toString('latin1').indexOf('%PDF-') < 0) return { ok: false, err: '不是有效的 PDF 文件' };
  if (/\/Encrypt\b/.test(buf.slice(Math.max(0, buf.length - 4096)).toString('latin1')) || /\/Encrypt\s+\d+\s+\d+\s+R/.test(buf.toString('latin1', 0, Math.min(buf.length, 65536)))) return { ok: false, err: 'PDF 有密码保护，读不了' };
  let objs, pages;
  try { objs = parsePdf(buf); pages = pageList(objs); } catch (e) { return { ok: false, err: 'PDF 文件读不出来，可能已损坏' }; }
  if (!pages.length) return { ok: false, err: 'PDF 里找不到页面，可能已损坏' };
  const cache = {}, parts = []; let seenChars = 0;
  const cap = opts.maxChars || MAX_CHARS;
  for (let p = 0; p < Math.min(pages.length, MAX_PDF_PAGES); p++) {
    const po = objs[pages[p]];
    let cstr = '';
    const cm = /\/Contents\s*(\[[^\]]*\]|\d+\s+\d+\s+R)/.exec(po.dict);
    if (cm) { const ids = []; const r = /(\d+)\s+\d+\s+R/g; let x; while ((x = r.exec(cm[1]))) ids.push(Number(x[1])); ids.forEach(id => { if (objs[id] && objs[id].data) cstr += L1(objs[id].data) + '\n'; }); }
    let t = '';
    try { t = contentText(cstr, fontMap(objs, pages[p]), objs, cache); } catch (e) { t = ''; }
    if (t) { parts.push({ page: p + 1, text: t }); seenChars += t.length; }
    if (seenChars > cap * 3) break;   // 够了，不再往后解析
  }
  if (!parts.length) return { ok: false, err: 'PDF 里没有可读的文字（可能是扫描件），请改用拍照上传' };
  const r = finish('pdf', pages.length, parts, opts.maxChars);
  if (pages.length > MAX_PDF_PAGES) { r.truncated = true; r.text += '\n【已截断：共 ' + pages.length + ' 页，只读了前 ' + MAX_PDF_PAGES + ' 页】'; }
  return r;
}

// ───────── docx（问1137：复用单据上传的 docx.js 读成文字）─────────
function docxToText(buf, opts) {
  opts = opts || {};
  const max = opts.maxBytes || MAX_DOCX_BYTES;
  if (!Buffer.isBuffer(buf)) return { ok: false, err: '没收到文件内容' };
  if (buf.length > max) return { ok: false, err: tooBig(buf.length, max) };
  let d;
  try { d = require('./docx.js').docxText(buf); } catch (e) { return { ok: false, err: /文件太大/.test(String(e && e.message)) ? '文档展开后太大，读不了' : '文档打不开，请确认是 Word（docx）文件' }; }
  if (!d || !d.text) return { ok: false, err: '文档里没读到文字' };
  const total = d.text.length + (d.cut || 0), truncated = !!d.cut;
  const text = truncated ? d.text + '\n【已截断：共 ' + total + ' 字，只读了前 ' + d.text.length + ' 字】' : d.text;
  return { ok: true, kind: 'docx', pages: 0, readPages: [], text: text, chars: d.text.length, truncated: truncated, total: total };
}
function toText(buf, name, opts) {
  const k = kindOf(name);
  if (k === 'xlsx') return xlsxToText(buf, opts);
  if (k === 'pdf') return pdfToText(buf, opts);
  if (k === 'docx') return docxToText(buf, opts);
  return { ok: false, err: '只支持 xlsx、PDF 和 Word 文件' };
}
module.exports = { toText, xlsxToText, pdfToText, docxToText, MAX_DOCX_BYTES, kindOf, clipText, tooBig, MAX_XLSX_BYTES, MAX_PDF_BYTES, MAX_CHARS, MAX_SHEETS, MAX_ROWS, MAX_PDF_PAGES, MAX_UNZIP_BYTES };
