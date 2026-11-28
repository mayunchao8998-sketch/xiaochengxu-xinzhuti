// d3222 · 问088 L417 出货异动：近 4 周对前一个等长周期，按规格比；±30% 且绝对变化 ≥20 吨才列；追溯前 3 个客户／项目；程序拼一条备货提示
// 反证：撤掉任一处（岗位闸、意图岗位表、30% 门槛、20 吨门槛、作废排除、前 3 截取），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/shipshift.js', "const ROLES = ['boss', 'admin', 'purchase', 'sales'];", "const ROLES = ['boss', 'admin', 'purchase', 'sales', 'keeper', 'guest'];"],
  intent: ['cloudfunctions/ai/assistant.js', "shipShift:     { roles: ['boss', 'admin', 'purchase', 'sales'] },", "shipShift:     { roles: ['boss', 'admin', 'purchase', 'sales', 'keeper', 'guest'] },"],
  pct: ['cloudfunctions/ai/shipshift.js', "const PCT = 0.3,", "const PCT = 0,"],
  abs: ['cloudfunctions/ai/shipshift.js', "MIN_ABS = 20,", "MIN_ABS = 0,"],
  voided: ['cloudfunctions/ai/insight.js', "o.voided !== true && !o.stockOwner && (o.mode", "!o.stockOwner && (o.mode"],
  top3: ['cloudfunctions/ai/shipshift.js', ".slice(0, 3);", ".slice(0, 9);"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), TG = require('../cloudfunctions/ai/toolguard.js');
const day = '2026-10-19';
const sA = 'Φ25×9m', sB = 'Φ20×9m', sC = 'Φ16×9m', sD = 'Φ22×9m', sE = 'Φ18×9m';
let n = 0;
const out = (spec, w, date, cust, x) => Object.assign({ _id: 'o' + (++n), mode: 'out', wxStatus: 'done', date: date, party: cust, customerName: cust, items: [{ spec: spec, weight: w }] }, x || {});
const CUR = '2026-10-05', PRV = '2026-09-05';
const build = withProj => {
  const pj = v => withProj ? { projectName: v } : {};
  return [
    { _id: 'in1', mode: 'in', date: '2026-08-01', items: [{ spec: sA, weight: 300, price: 3300 }] },
    out(sA, 10, PRV, '甲公司', pj('甲项目')), out(sA, 30, PRV, '乙公司', pj('乙项目')),
    out(sA, 50, CUR, '甲公司', pj('甲项目')), out(sA, 10, CUR, '乙公司', pj('乙项目')), out(sA, 7, CUR, '丙公司', pj('丙项目')), out(sA, 3, CUR, '丁公司', pj('丁项目')),
    out(sB, 100, PRV, '甲公司'), out(sB, 110, CUR, '甲公司'),
    out(sC, 10, PRV, '甲公司'), out(sC, 25, CUR, '甲公司'), out(sC, 100, CUR, '甲公司', { voided: true }),
    out(sD, 200, PRV, '甲公司'), out(sD, 100, CUR, '甲公司'),
    out(sE, 100, PRV, '甲公司'), out(sE, 125, CUR, '甲公司')
  ];
};
const mk = withProj => { const orders = build(withProj); return { orders: async () => orders, plans: async () => [], prices: async () => [] }; };
(async () => {
  const run = (me, args, env) => A.answer(me, 'shipShift', args || {}, day, env || mk(true));
  // 2026-11-03 问499 全量新红：没填单位的领导按新口径空范围，领导夹具改填公司领导单位，仍测公司领导可看出货异动
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await run(boss);
  const fl = ((r.data && r.data.flagged) || []).map(x => x.spec);
  L.ok(fl.length === 2, '1 只列 2 个规格：Φ25（+30 吨、+75%）和 Φ22（-100 吨、-50%）；±10%、绝对 15 吨、+25% 的都不列（' + fl.join(',') + '）');
  L.ok(!(r.text || '').includes('Φ16') , '2 作废单不算：Φ16 若算上作废的 100 吨会被列，实际不列');
  const rows = r.table || [];
  const cu = rows.filter(x => x['项'] === '客户' && /25/.test(x['规格']));
  L.ok(cu.length === 3 && cu.map(x => x['名称']).join() === '甲公司,乙公司,丙公司', '3 Φ25 客户前 3：甲 +40、乙 -20、丙 +7（丁 +3 落选）：' + cu.map(x => x['名称']).join());
  const pj = rows.filter(x => x['项'] === '项目' && /25/.test(x['规格']));
  L.ok(pj.length === 3 && pj[0]['名称'] === '甲项目', '4 有项目字段：项目前 3');
  const r2 = await run(boss, {}, mk(false));
  L.ok(!(r2.table || []).some(x => x['项'] === '项目') && !/项目前/.test(r2.text), '5 单据没有项目字段：不出项目维度');
  L.ok(/在库 190\.000 吨/.test(r.text) && /日均出库 2\.500 吨/.test(r.text) && /约够 76\.0 天/.test(r.text), '6 备货提示由程序拼：在库 190.000 吨、日均 2.500 吨、约够 76.0 天');
  L.ok(/外因请补充/.test(r.text) && !/天气|政策/.test(r.text), '7 外因只写「外因请补充」，不编天气政策');
  const row25 = rows.filter(x => x['项'] === '规格合计' && /25/.test(x['规格']))[0] || {};
  L.ok(row25['变化（吨）'] === '+30.000' && row25['变化（%）'] === '75.0%', '8 吨三位、百分比一位：' + row25['变化（吨）'] + '／' + row25['变化（%）']);
  const rp = await run({ role: 'purchase', name: '采' });
  L.ok(rp.data && rp.data.flagged.length === 2, '9 物采可看');
  // 2026-11-03 问499 全量新红：贸易分公司领导无 bookAll 只看自营账（审核已裁），本项测「可看」，夹具加 bookAll:true
  const rt = await run({ role: 'boss', orgUnit: '贸易分公司', bookAll: true });
  L.ok(rt.data && rt.data.flagged.length === 2, '10 贸易分公司领导可看');
  const rd = await run({ role: 'boss', orgUnit: '某分公司' });
  L.ok(rd.refused === true, '11 非全口径分公司领导拒');
  for (const [role, nm] of [['guest', '客户'], ['keeper', '库管']]) {
    const x = await run({ role, name: 't', company: '某公司' });
    L.ok(!x.data && !(x.table && x.table.length), '12 ' + nm + ' 调一次：拒（' + String(x.text || '').slice(0, 24) + '）');
  }
  { const x = await run({ role: 'sales', name: 't', company: '某公司', _openid: 'oX' }); L.ok(!(x.table && x.table.length) && !((x.data && x.data.flagged) || []).length, '12b 业务经理（问737 只比本人名下单据）：别人名下的单一条不出（' + String(x.text || '').slice(0, 24) + '）'); }
  L.ok(/shipShift:\s+\{ roles: \['boss', 'admin', 'purchase', 'sales'\] \}/.test(L.src('cloudfunctions/ai/assistant.js')), '13 意图岗位表只列 boss、admin、purchase、sales（问737 业务经理开，双层）');
  const cat = A.TOOLS && A.TOOLS.getShipShift;
  { const KW = require('../cloudfunctions/ai/toolsel.js').KW; L.ok(cat && !/别名[:：]/.test(cat.description) && KW.getShipShift.test('出货异动') && cat.parameters.properties.weeks, '14 工具表登记，别名走路由关键词（问088 L155：说明里不堆别名），带 weeks'); }
  L.ok(TG.canonName('stock_shift') === 'getShipShift' && TG.checkNums({ weeks: 'abc' }, cat.parameters.properties).bad.join() === 'weeks', '15 toolguard 别名；weeks 乱写被数字守卫拦');
  L.done(__filename, { gate: 1, intent: 1, pct: 1, abs: 1, voided: 1, top3: 1 });
})();
