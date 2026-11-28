// 问088 L425 客户档案上下文：问 AI 时，问句里提到本人记过档案的客户，就把那份档案当「数据块」带进上下文。
// 只读（集合 ai_cust_profile 由 api 的 custProfile 写）；只认本人 userId，别人的档案读不到；客户岗、无痕不带。
// 进上下文不进守则：守则长度、示范条数都不加。每份 ≤120 字，一次最多带 2 份。
const ROLES = ['sales', 'boss', 'admin'];
const COLL = 'ai_cust_profile';
const PER_MAX = 120, N_MAX = 2;
const canUse = me => !!me && ROLES.indexOf(me.role) >= 0 && !!me._id;
const t3 = n => Number(n).toFixed(3);
const y2 = n => Number(n).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const clean = s => String(s == null ? '' : s).replace(/[【】\n\r]/g, ' ').trim();
function lineOf(p) {
  const seg = [];
  const sp = (Array.isArray(p.specs) ? p.specs : []).map(clean).filter(Boolean);
  if (sp.length) seg.push('偏好规格 ' + sp.join('、'));
  if (Number.isFinite(Number(p.usualQty)) && p.usualQty !== null) seg.push('常提量 ' + t3(p.usualQty) + ' 吨');
  if (Number.isFinite(Number(p.lastPrice)) && p.lastPrice !== null) seg.push('上次价 ' + y2(p.lastPrice) + ' 元/吨');
  if (Number.isInteger(p.interval) && p.interval > 0) seg.push('提货间隔 ' + p.interval + ' 天');
  if (p.pay) seg.push('付款 ' + clean(p.pay));
  return (clean(p.name) + '：' + seg.join('；')).slice(0, PER_MAX);
}
// rows：本人的档案；q：问句。问句里含客户名（全名）才带，不靠模型猜
function pick(rows, q) {
  const s = String(q || '');
  return (rows || []).filter(r => r && r.name && String(r.name).length >= 2 && s.indexOf(String(r.name)) >= 0)
    .sort((a, b) => String(b.name).length - String(a.name).length).slice(0, N_MAX);
}
function blockOf(rows) {
  if (!rows || !rows.length) return '';
  return '【客户档案（本人记的，仅供参考，以系统查到的为准）】' + rows.map(lineOf).join('；');
}
// 返回 { block, names }；读不到就当没有，不拦提问
async function blockFor(me, q, opts) {
  if (!canUse(me) || (opts && opts.incognito)) return { block: '', names: [] };
  try {
    const r = await require('./data.js').db().collection(COLL).where({ userId: me._id }).limit(50).get();
    const hit = pick((r && r.data) || [], q);
    return { block: blockOf(hit), names: hit.map(x => String(x.name)) };
  } catch (err) { return { block: '', names: [] }; }
}
module.exports = { ROLES, COLL, PER_MAX, N_MAX, canUse, lineOf, pick, blockOf, blockFor };
