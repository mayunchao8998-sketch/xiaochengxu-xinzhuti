// 问088 L425 客户档案：每人每客户一份（偏好规格、常提量、上次价、提货间隔、付款），问 AI 时自动带上。
// 本文件只放纯函数：校验与整形、文档号。集合 ai_cust_profile，只存本人记的档案，不存电话、证件、账号。
var COLL = 'ai_cust_profile';
var ROLES = ['sales', 'boss', 'admin'];
var MAX_PER = 50;              // 每人最多 50 份
var MAX_SPECS = 6;             // 偏好规格最多 6 个
var PAY = '先款后货';            // 先款后货，不做应收类，付款方式只认这一种
function t3(n) { return Number(Number(n).toFixed(3)); }
function y2(n) { return Math.round((Number(n) + (Number(n) >= 0 ? 1e-9 : -1e-9)) * 100) / 100; }
function nameOk(s) { return typeof s === 'string' && s.trim().length >= 2 && s.trim().length <= 30 && !/[\/\\\u0000-\u001f]/.test(s); }
function docId(userId, name) { return String(userId) + '__' + String(name).trim(); }
// 返回 { ok:true, doc } 或 { ok:false, msg }
function clean(p) {
  if (!p || typeof p !== 'object') return { ok: false, msg: '参数不对' };
  if (!nameOk(p.name)) return { ok: false, msg: '客户名要 2 到 30 个字' };
  var specs = Array.isArray(p.specs) ? p.specs : [];
  if (specs.length > MAX_SPECS) return { ok: false, msg: '偏好规格最多 ' + MAX_SPECS + ' 个' };
  var sp = [];
  for (var i = 0; i < specs.length; i++) {
    var s = specs[i];
    if (typeof s !== 'string' || !s.trim() || s.trim().length > 16) return { ok: false, msg: '规格要 1 到 16 个字' };
    if (sp.indexOf(s.trim()) < 0) sp.push(s.trim());
  }
  var qty = p.usualQty === undefined || p.usualQty === null || p.usualQty === '' ? null : Number(p.usualQty);
  if (qty !== null && !(qty >= 0 && qty <= 99999)) return { ok: false, msg: '常提量要在 0 到 99999 吨之间' };
  var price = p.lastPrice === undefined || p.lastPrice === null || p.lastPrice === '' ? null : Number(p.lastPrice);
  if (price !== null && !(price > 0 && price <= 100000)) return { ok: false, msg: '上次价要在 0 到 100000 元/吨之间' };
  var iv = p.interval === undefined || p.interval === null || p.interval === '' ? null : Number(p.interval);
  if (iv !== null && !(Number.isInteger(iv) && iv >= 0 && iv <= 365)) return { ok: false, msg: '提货间隔要是 0 到 365 的整数天' };
  var pay = p.pay === undefined || p.pay === null || p.pay === '' ? PAY : p.pay;
  if (pay !== PAY) return { ok: false, msg: '付款只能是先款后货' };
  return { ok: true, doc: { name: p.name.trim(), specs: sp, usualQty: qty === null ? null : t3(qty), lastPrice: price === null ? null : y2(price), interval: iv, pay: PAY } };
}
module.exports = { COLL: COLL, ROLES: ROLES, MAX_PER: MAX_PER, MAX_SPECS: MAX_SPECS, PAY: PAY, nameOk: nameOk, docId: docId, clean: clean };
