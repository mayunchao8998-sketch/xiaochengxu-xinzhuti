// d1504 · 2026-10-10 G1：反证总表——库管、客户、闻喜库在全部出口仍拿不到入库采购价（d1200／d1400 口径不回退）
//   z1 库管：qOrders、qBoot、qStock、qOrderDoc、qFlow、qLedger、导流水、导台账、导收发存、导入库单——响应里无 3122、无 costPrice
//   z2 客户：同上各读口拒或空，且无 3122
//   z3 闻喜库：同上
//   z4 同一账号改岗位后按新岗位判（业务经理改成库管，立即拿不到 3122；库管改回业务经理，拿得到）
// 用法：node lab/d1504_sales_inbound_cost_counter.js     撤修：D1500_REVERT=1
const C = require('./d1500_common'); const { seed, raw, sheet, has, ok, S } = C;
const READS = [['qOrders', {}], ['qBoot', {}], ['qStock', {}], ['qOrderDoc', { id: 'i1' }], ['qFlow', { start: C.sh(-30), end: C.today, page: 0 }], ['qFlow', { ids: ['i1'] }], ['qLedger', { start: C.sh(-30), end: C.today }]];
const EXPS = ['flow', 'ledger', 'sfc', 'inbill', 'arrival'];
(async () => {
  for (const [w, nm] of [['k', '库管'], ['g', '客户'], ['w', '闻喜库']]) {
    const id = w === 'k' ? 'z1' : w === 'g' ? 'z2' : 'z3';
    let leak = [];
    for (const [a, d] of READS) { seed(); const r = await raw(w, a, d); if (has(r, 3122) || has(r, '"costPrice"')) leak.push(a); }
    for (const t of EXPS) { seed(); const r = await sheet(w, { type: t, start: C.sh(-30), end: C.today }); if (r.txt.indexOf('3122') >= 0) leak.push('导' + t); }
    ok(id, !leak.length, nm + '各读口、各导出无 3122／costPrice' + (leak.length ? '，漏：' + leak.join('、') : ''));
  }
  seed(); let r = await raw('s', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  const had = has(r, 3122);
  S.users.find(u => u._id === 's').role = 'keeper'; r = await raw('s', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  const cut = !has(r, 3122);
  S.users.find(u => u._id === 's').role = 'sales'; r = await raw('s', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  ok('z4', had && cut && has(r, 3122), '同一账号业务经理→库管→业务经理，3122 跟岗位走（' + [had, cut, has(r, 3122)].join('/') + '）');
  C.done('d1504');
})();
