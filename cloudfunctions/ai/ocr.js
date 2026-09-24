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
async function readText(fileID, buf) {
  const data = buf || await b64(fileID);
  try {
    const r = await client().GeneralBasicOCR({ ImageBase64: data.toString('base64') });
    return ((r && r.TextDetections) || []).map(d => {
      const p = (d.Polygon || []);
      const xs = p.map(q => q.X), ys = p.map(q => q.Y);
      return { text: String(d.DetectedText || ''), x: Math.min(...xs, 0) || 0, y: Math.min(...ys, 0) || 0,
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

module.exports = { readText, readPlates, toLines, b64, _setClient };
