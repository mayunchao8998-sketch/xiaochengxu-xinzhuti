'use strict';
// 问205-46 L082：拍照时间（服务器时钟）、单据日期、拍摄位置（纯函数）
//   拍照时间只认服务器收到识别请求的那一刻，前端传的时间一概不要；位置只收用户允许后随请求传的坐标，校验范围后存成文字，
//   不做反向地理编码（要地图密钥，不碰）；坐标不合法或没传＝不记，前端显示「未记录」
const DATE_FIELDS = ['date', 'shipDate', 'sheetDate', 'billDate', 'invoiceDate'];
const YMD = /^20\d{2}-\d{2}-\d{2}$/;
function shotAt(now) { const n = Number(now); return n > 0 && isFinite(n) ? Math.floor(n) : 0; }
// 单据日期：识别结果里第一个形如 YYYY-MM-DD 的日期字段；没有或日历上不存在＝空串
function docDateOf(result) {
  const r = result || {};
  for (let i = 0; i < DATE_FIELDS.length; i++) {
    const v = r[DATE_FIELDS[i]];
    if (typeof v === 'string' && YMD.test(v)) {
      const t = Date.parse(v + 'T00:00:00Z');
      if (isFinite(t) && new Date(t).toISOString().slice(0, 10) === v) return v;
    }
  }
  return '';
}
// loc { lat, lng } → '北纬 37.8706 东经 112.5489'；范围不对、不是数、缺一项＝空串
function placeOf(loc) {
  if (!loc || typeof loc !== 'object') return '';
  const la = Number(loc.lat), ln = Number(loc.lng);
  if (typeof loc.lat === 'boolean' || typeof loc.lng === 'boolean' || loc.lat === null || loc.lng === null || loc.lat === '' || loc.lng === '') return '';
  if (!isFinite(la) || !isFinite(ln) || Math.abs(la) > 90 || Math.abs(ln) > 180) return '';
  return (la >= 0 ? '北纬 ' : '南纬 ') + Math.abs(la).toFixed(4) + (ln >= 0 ? ' 东经 ' : ' 西经 ') + Math.abs(ln).toFixed(4);
}
module.exports = { shotAt, docDateOf, placeOf, DATE_FIELDS };
