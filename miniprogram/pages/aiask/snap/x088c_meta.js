// -*- coding: utf-8 -*-
// 2026-10-25 问088补 L082：识别结果带拍照时间（服务器）、单据日期、日期差、拍摄位置；位置只在用户允许时取坐标随识别请求传（req.loc），不允许不传。
// 纯函数＋本机授权记忆（try 包住）。服务端没给 shotAt／docDate 就不出这一块（降级成原样）。
const KEY = 'aisnap_loc_ok';   // 'y'｜'n'；没有＝还没问过
const BJ = 8 * 3600 * 1000;
const p2 = n => (n < 10 ? '0' : '') + n;
const dayNo = ms => Math.floor((ms + BJ) / 86400000);
// 服务端毫秒（北京时间）→ 'MM-DD HH:mm'
function stamp(ms) {
  const d = new Date(Number(ms) + BJ);
  return p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes());
}
function docMs(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) : NaN;
}
// 拍摄时间与单据日期差几天（取绝对值）；缺一个返回 -1
function diffDays(shotAt, docDate) {
  const a = Number(shotAt), b = docMs(docDate);
  if (!(a > 0) || !isFinite(b)) return -1;
  return Math.abs(dayNo(a) - Math.floor(b / 86400000));
}
// 数格：标签在上、数字在下；日期差 >= 3 天标黄
function view(m) {
  const x = m || {}, ok = Number(x.shotAt) > 0, dd = isFinite(docMs(x.docDate));
  if (!ok && !dd) return null;
  const cells = [];
  if (ok) cells.push({ k: '拍照时间（服务器）', v: stamp(x.shotAt) });
  if (dd) cells.push({ k: '单据日期', v: String(x.docDate).slice(5) });
  const df = diffDays(x.shotAt, x.docDate);
  if (df >= 0) cells.push({ k: '日期差（天）', v: String(df), warn: df >= 3 });
  cells.push({ k: '拍摄位置', v: String(x.place || '').trim().slice(0, 40) || '未记录' });
  return { cells: cells, warn: df >= 3 };
}
// 识别结果里取这三个字段（结果本身或它的 ai 下面都认）
function pick(d) {
  const a = d || {}, b = a.ai || {};
  return { shotAt: a.shotAt != null ? a.shotAt : b.shotAt, docDate: a.docDate != null ? a.docDate : b.docDate, place: a.place != null ? a.place : b.place };
}
function memo() { try { const v = wx.getStorageSync(KEY); return v === 'y' || v === 'n' ? v : ''; } catch (e) { return ''; } }
function remember(allow) { try { wx.setStorageSync(KEY, allow ? 'y' : 'n'); } catch (e) {} }
// 问1182：拍照不取定位（没在 app.json 声明隐私接口，审核会退）；一律当没有坐标
function locate() { return Promise.resolve(null); }
module.exports = { KEY, stamp, diffDays, view, pick, memo, remember, locate };
