// d3221 · 问088 L412 漏斗：提计划→审批通过→出库→结算的单数、吨数、环节差和前 N 个单号线索
// 反证：撤掉任一处（岗位闸、意图岗位表、未来单排除、作废排除、取消单排除、topN 截取），对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/funnel.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest'];"],
  intent: ['cloudfunctions/ai/assistant.js', "funnel:        { roles: ['boss', 'admin', 'sales'] },", "funnel:        { roles: ['boss', 'admin', 'sales', 'keeper', 'guest'] },"],
  future: ['cloudfunctions/ai/funnel.js', "if (String(o.date || '') > today) return;", "if (false) return;"],
  voided: ['cloudfunctions/ai/funnel.js', "o.voided === true || o.stockOwner", "o.stockOwner"],
  cancel: ['cloudfunctions/ai/funnel.js', "p.status !== 'canceled' && ", ""],
  topn: ['cloudfunctions/ai/funnel.js', "codes.slice(0, topN)", "codes.slice(0, 99)"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), TG = require('../cloudfunctions/ai/toolguard.js');
const S = 'Φ25×9m', day = '2026-10-19';
const P = (id, st, w, d, x) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: st, totalWeight: w, planDate: d || '2026-10-10' }, x || {});
const plans = [
  P('p1', 'approved', 10), P('p2', 'approved', 20), P('p3', 'approved', 30), P('p4', 'pending', 5), P('p5', 'rejected', 6),
  P('p6', 'canceled', 99), P('p7', 'approved', 40, '2026-01-01'), P('p8', 'approved', 50, '2026-10-10', { stockOwner: '某寄存方' }), P('p9', 'locked', 4)
];
const O = (id, pid, w, date, x) => Object.assign({ _id: id, mode: 'out', planId: pid, date: date || '2026-10-12', items: [{ spec: S, weight: w }] }, x || {});
const orders = [
  O('o1', 'p1', 10, null, { saleSettleStatus: 'settled' }),
  O('o2', 'p2', 8), O('o2b', 'p2', 3, null, { saleSettleStatus: 'settled' }),
  O('o3', 'p3', 30, '2026-10-25'),                 // 未来单：不算已出
  O('o4', 'p3', 5, null, { voided: true }),         // 作废：不算
  O('o5', null, 7, null, { mode: 'direct' })        // 直发无计划：不进漏斗
];
const env = { orders: async () => orders, plans: async () => plans, prices: async () => [] };
(async () => {
  const run = (me, args) => A.answer(me, 'funnel', args || {}, day, env);
  // 2026-11-03 问499 全量新红：没填单位的领导按新口径库存类意图固定句拒，领导夹具改填公司领导单位，仍测公司领导可看漏斗
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await run(boss, { from: '2026-10-01', to: '2026-10-19' });
  const d = r.data || {}, lv = d.levels || {};
  L.ok(lv.plan && lv.plan.n === 6 && Math.abs(lv.plan.t - 75) < 1e-6, '1 提计划 6 单 75 吨（取消、区间外、寄存都不算）：' + JSON.stringify(lv.plan));
  L.ok(lv.approved && lv.approved.n === 3 && Math.abs(lv.approved.t - 60) < 1e-6, '2 审批通过 3 单 60 吨');
  L.ok(lv.shipped && lv.shipped.n === 2 && Math.abs(lv.shipped.t - 21) < 1e-6, '3 出库 2 单 21 吨（未来单、作废单、直发不算）：' + JSON.stringify(lv.shipped));
  L.ok(lv.settled && lv.settled.n === 1 && Math.abs(lv.settled.t - 10) < 1e-6, '4 结算 1 单 10 吨');
  L.ok(d.gaps.unapproved.n === 3 && d.gaps.unshipped.n === 1 && d.gaps.unsettled.n === 1, '5 三段差的单数 3／1／1');
  L.ok(/提了未批 3 单/.test(r.text) && /已批未出 1 单/.test(r.text) && /JH-p3/.test(r.text) && /含已驳回 1 单/.test(r.text), '6 线索：提了未批 3 单（含已驳回）、已批未出 1 单带单号 JH-p3');
  L.ok(!/应收/.test(r.text) && !/原因|因为|导致/.test(r.text), '7 不下结论、不出现「应收」');
  const r1 = await run(boss, { from: '2026-10-01', to: '2026-10-19', topN: 1 });
  const gl = (r1.table || []).filter(x => x['环节'] === '提了未批')[0] || {};
  const clue = gl['线索单号'] || '';
  L.ok(/ 等$/.test(clue) && clue.split('、').length === 1, '8 topN=1 只留 1 个单号并标「等」：' + clue);
  // 2026-11-03 问499 全量新红：贸易分公司领导无 bookAll 只看自营账（审核已裁），本项测「同公司领导可看」，夹具加 bookAll:true
  const rt = await run({ role: 'boss', orgUnit: '贸易分公司', bookAll: true }, { from: '2026-10-01', to: '2026-10-19' });
  L.ok(rt.data && rt.data.levels.plan.n === 6, '9 贸易分公司领导同公司领导可看');
  const rd = await run({ role: 'boss', orgUnit: '某分公司' }, {});
  L.ok(rd.refused === true, '10 非全口径分公司领导拒');
  for (const [role, nm] of [['guest', '客户'], ['keeper', '库管']]) {
    const x = await run({ role, name: 't', company: '某公司' }, { from: '2026-10-01' });
    L.ok(!x.data && !(x.table && x.table.length), '11 ' + nm + ' 调一次：拒（' + String(x.text || '').slice(0, 24) + '）');
  }
  { const x = await run({ role: 'sales', name: 't', company: '某公司', _openid: 'oX' }, { from: '2026-10-01' }); L.ok(!!(x.data && x.data.levels) && Object.keys(x.data.levels).every(k => x.data.levels[k].n === 0), '11b 业务经理（问737 只数本人名下）：别人名下的计划、出库一条不出（' + String(x.text || '').slice(0, 24) + '）'); }
  L.ok(/funnel:\s+\{ roles: \['boss', 'admin', 'sales'\] \}/.test(L.src('cloudfunctions/ai/assistant.js')), '12 意图岗位表只列 boss、admin、sales（问737 业务经理开，双层）');
  const cat = A.TOOLS && A.TOOLS.getFunnel;
  { const KW = require('../cloudfunctions/ai/toolsel.js').KW; L.ok(cat && !/别名[:：]/.test(cat.description) && ['漏斗', '已批未出'].every(q => KW.getFunnel.test(q)) && cat.parameters.properties.topN, '13 工具表登记，别名走路由关键词（问088 L155：说明里不堆别名），带 topN'); }
  L.ok(TG.canonName('plan_funnel') === 'getFunnel' && TG.checkNums && TG.checkNums({ topN: 'abc' }, cat.parameters.properties).bad.join() === 'topN', '14 toolguard 别名；topN 乱写被数字守卫拦');
  L.done(__filename, { gate: 1, intent: 1, future: 1, voided: 1, cancel: 1, topn: 1 });
})();
