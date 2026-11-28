// 2026-10-23 问088 L346：「归到客户」的候选名单由服务端给——只给本人看得到的客户（照现有客户隔离口径）
// 客户＝只有自己公司；内部岗＝读 data.scopedOrders(me)（业务经理自己名下、分公司领导本单位、公司领导全部）里出现过的购货单位
const CN = require('./custname.js');
async function names(me, loadOrders) {
  if (!me) return [];
  if (me.role === 'guest') {
    const key = String(me._coKey || me.companyKey || '');
    const n = String(me.company || '').trim();
    return key.charAt(0) === '#' || !n ? [] : [n.slice(0, 20)];
  }
  const out = [];
  ((await loadOrders(me)) || []).forEach(function (o) {
    if (!o || o.voided || (o.mode !== 'out' && o.mode !== 'direct')) return;
    const n = String(CN.custOf(o) || '').trim();
    if (!n || n === CN.NO_CO || n.indexOf('｜') >= 0 || n.indexOf('|') >= 0 || out.indexOf(n) >= 0) return;
    out.push(n);
  });
  return out.sort().slice(0, 40).map(function (n) { return n.slice(0, 20); });
}
module.exports = { names };
