// 隔离审查员临时故障注入：按集合 + 条件让 count / get 抛（只在本进程桩里）
const { stub, S } = require('./_h');
const Q = Object.getPrototypeOf(stub.database().collection('users'));
const oCount = Q.count, oGet = Q.get;
const F = { rules: [] };   // { op:'count'|'get', col, when(w), nth, left }
function hit(op, q) {
  for (const r of F.rules) {
    if (r.op !== op || r.col !== q.name) continue;
    if (r.when && !r.when(q.w || {})) continue;
    if ((r.skip || 0) > 0) { r.skip--; continue; }
    if (r.once) F.rules = F.rules.filter(x => x !== r);
    r.fired = (r.fired || 0) + 1;
    const e = new Error('database request timeout (iso fault)'); e.errCode = -501001; throw e;
  }
}
Q.count = async function () { hit('count', this); return oCount.apply(this, arguments); };
Q.get = async function () { hit('get', this); return oGet.apply(this, arguments); };
const has = (w, k) => JSON.stringify(Object.keys(w)).indexOf(k) >= 0 || (w && Object.values(w).some(v => v && typeof v === 'object' && JSON.stringify(Object.keys(v)).indexOf(k) >= 0));
module.exports = { F, has };
