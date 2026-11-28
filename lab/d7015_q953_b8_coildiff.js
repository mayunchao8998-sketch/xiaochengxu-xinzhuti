// d7015 问953-B8 getCoilDiff 盘螺磅差：按规格＋时段给磅差吨、占累计入库的千分比、是否超 1‰（超的部分待核）；只给两类领导（公司级）和运维。
// 反证：撤掉岗位闸、撤掉规格筛选、撤掉日期窗口、撤掉「超 1‰」判断，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/coildiff.js', "const ROLES = ['boss', 'admin'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest', 'purchase'];"],
  spec: ['cloudfunctions/ai/coildiff.js', "if (want) rows = rows.filter(d => normSpec(d.spec) === want);", ""],
  span: ['cloudfunctions/ai/coildiff.js', "FIFO.coilDiffs(FP.R, sp.a, sp.b,", "FIFO.coilDiffs(FP.R, '', '',"],
  over: ['cloudfunctions/ai/coildiff.js', "over: d.pendMilli > 0 }", "over: true }"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js');
const R = require('../cloudfunctions/ai/coildiff.js');
const inn = (code, date, spec, w, p) => ({ _id: code, code, mode: 'in', date, items: [{ spec, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] });
const out = (code, date, spec, w, p) => ({ _id: code, code, mode: 'out', wxStatus: 'done', date, items: [{ spec, weight: w, salePrice: p, saleAmount: Math.round(w * p * 100) / 100 }] });
const docs = [
  inn('RK-8', '2026-10-01', '盘螺Φ8', 100, 3000), out('O-8', '2026-11-05', '盘螺Φ8', 100.05, 3500),     // 0.50‰，未超
  inn('RK-10', '2026-10-01', '盘螺Φ10', 100, 3000), out('O-10', '2026-11-06', '盘螺Φ10', 100.5, 3500),   // 5.00‰，超
  inn('RK-O', '2026-10-01', '盘螺Φ12', 100, 3000), out('O-O', '2026-10-06', '盘螺Φ12', 100.5, 3500)       // 10 月，不在 11 月窗口
];
const env = { orders: async () => docs, prices: async () => [] };
(async () => {
  const q = (me, a, e) => R.answer(me, a || {}, '2026-11-12', e || env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await q(boss, { start: '2026-11-01', end: '2026-11-30' });
  const d = r.data || {};
  L.ok(d.n === 2 && d.over === 0 && /都按出库单填的数记账/.test(r.text) && !/待核/.test(r.text), '1 11 月两个规格有磅差、问1166 一个都不算超、不出待核：' + r.text);
  const l8 = (d.lines || []).filter(x => /Φ8/.test(x.spec))[0], l10 = (d.lines || []).filter(x => /Φ10/.test(x.spec))[0];
  L.ok(l8 && Math.abs(l8.excess - 0.05) < 1e-9 && l8.permille === 0.5 && l8.over === false, '2 Φ8 磅差 0.05 吨＝0.50‰，未超：' + JSON.stringify(l8));
  L.ok(l10 && Math.abs(l10.excess - 0.5) < 1e-9 && l10.permille === 5 && l10.over === false && l10.pend === 0, '3 Φ10 磅差 0.5 吨＝5.00‰，问1166 不算超、不待核：' + JSON.stringify(l10));
  L.ok(/盘螺Φ10 多出 0\.500 吨/.test(r.text) && /计入毛利/.test(r.text) && !/不计入毛利/.test(r.text) && !/待核/.test(r.text) && !/超 1‰ 的有/.test(r.text), '4 文字点名多出的规格并说按最后一批进价计入毛利、不出待核：' + r.text);
  L.ok(d.tolerance === 1 && !/3‰/.test(r.text) && r.table.every(x => !Object.keys(x).some(k => /3‰/.test(k))), '5a 容差 1‰（问973），回答和数格列名不再有 3‰：' + JSON.stringify(d.tolerance));
  L.ok(r.table.length === 2 && r.table.every(x => x['是否超1‰'] === undefined && !Object.keys(x).some(k => /‰|待核/.test(k)) && x['多出（吨）'] !== undefined), '5 数格不再有是否超 1‰ 一列、不出‰／待核列');
  const s = await q(boss, { start: '2026-11-01', end: '2026-11-30', spec: '盘螺Φ8' });
  L.ok(s.data.n === 1 && s.data.over === 0 && /盘螺Φ8 多出 0\.050 吨/.test(s.text) && !/待核/.test(s.text), '6 按规格只回 Φ8，不超：' + s.text);
  const ws = await q(boss, { start: '2026-10-01', end: '2026-10-31' });
  L.ok(ws.data.n === 1 && /Φ12/.test(ws.data.lines[0].spec), '7 10 月窗口只含 Φ12');
  const none = await q(boss, { start: '2026-11-01', end: '2026-11-30', spec: 'Φ25×9000' });
  L.ok(none.data && none.data.n === 0 && /只有盘螺有这个口径/.test(none.text), '8 非盘螺规格如实说不适用：' + none.text);
  const adm = await q({ role: 'admin', name: '运' }, { start: '2026-11-01', end: '2026-11-30' });
  L.ok(adm.data && adm.data.n === 2, '9 运维可看');
  for (const me of [{ role: 'sales', name: 'x' }, { role: 'keeper', name: 'x' }, { role: 'guest' }, { role: 'purchase', name: 'x' }, { role: 'boss', name: '分', orgUnit: '某分公司' }]) {
    const x = await q(me, { start: '2026-11-01', end: '2026-11-30' });
    L.ok(x.refused === true && !x.data, '10 ' + me.role + (me.orgUnit && me.orgUnit !== '公司领导' ? '（分公司）' : '') + ' 被拒，不见磅差');
  }
  const tool = A.TOOLS.getCoilDiff, KW = require('../cloudfunctions/ai/toolsel.js').KW.getCoilDiff;
  L.ok(!tool && !KW && !['磅差有没有超1‰', '盘螺磅差多少'].some(x => Object.keys(require('../cloudfunctions/ai/toolsel.js').KW).some(k => require('../cloudfunctions/ai/toolsel.js').KW[k].test(x))), '11 问1166-03：磅差工具不进工具列表、选工具词表也不再命中磅差问句');
  L.done(__filename, { gate: 1, spec: 1, span: 1, over: 1 });
})();
