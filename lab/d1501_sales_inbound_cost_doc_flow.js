// d1501 · 2026-10-10 G1：业务经理拿入库采购价——单据详情（qOrderDoc）、流水（qFlow）
//   b1 业务经理 qOrderDoc 取入库单 i1：拿到 3122；取别的业务经理名下出库单 o2：仍拒
//   b2 业务经理 qFlow 当月：有入库流水行（RK-G1，带 3122）、自己的出库行（3456）；没有乙的 TH-G2／4567
//   b3 反证：库管 qOrderDoc／qFlow 无 3122；客户、闻喜库调 qOrderDoc／qFlow 拒；物采流水只有入库（3122 照有）
// 用法：node lab/d1501_sales_inbound_cost_doc_flow.js     撤修：D1500_REVERT=1
const C = require('./d1500_common'); const { seed, raw, has, ok } = C;
(async () => {
  seed(); let r = await raw('s', 'qOrderDoc', { id: 'i1' });
  ok('b1', r.ok && has(r, 3122), '业务经理 qOrderDoc 取入库单有 3122');
  seed(); r = await raw('s', 'qOrderDoc', { id: 'o2' });
  ok('b1', !r.ok && !has(r, 4567), '业务经理 qOrderDoc 取别人名下出库单仍拒、无 4567（反证）');
  seed(); r = await raw('s', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  ok('b2', r.ok && has(r, 'RK-G1') && has(r, 3122), '业务经理 qFlow 有入库流水行和 3122');
  ok('b2', has(r, 3456) && !has(r, 4567) && !has(r, 'TH-G2'), '业务经理 qFlow 自己的出库行有 3456，无乙的 TH-G2／4567');
  seed(); r = await raw('s', 'qFlow', { start: C.sh(-30), end: C.today, cur: null });
  ok('b2', r.ok && has(r, 3122) && !has(r, 4567), '业务经理 qFlow 游标翻页口同样有 3122、无 4567');
  seed(); r = await raw('s', 'qFlow', { ids: ['i1', 'o1', 'o2'] });
  ok('b2', r.ok && has(r, 3122) && has(r, 3456) && !has(r, 4567), '业务经理 qFlow 按编号集合取：入库有 3122，别人的 o2 不回');
  seed(); r = await raw('k', 'qOrderDoc', { id: 'i1' });
  ok('b3', r.ok && !has(r, 3122), '库管 qOrderDoc 无 3122（反证）');
  seed(); r = await raw('k', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  ok('b3', r.ok && has(r, 'RK-G1') && !has(r, 3122), '库管 qFlow 有入库行、无 3122（反证）');
  for (const w of ['g', 'w']) { seed(); r = await raw(w, 'qFlow', { start: C.sh(-30), end: C.today, page: 0 }); const r2 = await raw(w, 'qOrderDoc', { id: 'i1' });
    ok('b3', !r.ok && !r2.ok && !has(r, 3122) && !has(r2, 3122), (w === 'g' ? '客户' : '闻喜库') + '调 qFlow／qOrderDoc 被拒、无 3122（反证）'); }
  seed(); r = await raw('p', 'qFlow', { start: C.sh(-30), end: C.today, page: 0 });
  ok('b3', r.ok && has(r, 3122) && !has(r, 3456), '物采 qFlow 照旧只有入库（有 3122，无出库售价）');
  C.done('d1501');
})();
