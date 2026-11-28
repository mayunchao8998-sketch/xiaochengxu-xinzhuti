// d7011 问953-B3 审批统计：区间内批准／驳回、平均审批耗时、超时未批、被驳回最多的提交人和原因。
// 反证：撤掉岗位闸、意图岗位表、业务经理只看本人、作废排除、寄存排除、超时阈值、缺时间不当 0，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  gate: ['cloudfunctions/ai/approvalstat.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'admin', 'sales', 'keeper', 'guest'];"],
  intent: ['cloudfunctions/ai/assistant.js', "approvalStats: { roles: ['boss', 'admin', 'sales'] },", "approvalStats: { roles: ['boss', 'admin', 'sales', 'keeper', 'guest'] },"],
  mine: ['cloudfunctions/ai/approvalstat.js', "if (me.role === 'sales') ps =", "if (false) ps ="],
  consign: ['cloudfunctions/ai/approvalstat.js', "!p.stockOwner && ", ""],
  slow: ['cloudfunctions/ai/approvalstat.js', "const over = waiting.filter(x => x.hrs > slow)", "const over = waiting.filter(x => true)"],
  zero: ['cloudfunctions/ai/approvalstat.js', "hrs: c && r >= c ? (r - c) / HOUR : null", "hrs: r >= c ? (r - c) / HOUR : null"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), TG = require('../cloudfunctions/ai/toolguard.js');
const day = '2026-11-12';
const T = (s) => new Date(s + '+08:00');
const P = (id, st, w, c, r, x) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: st, totalWeight: w, createTime: c ? T(c) : null, reviewTime: r ? T(r) : null, byName: '甲', _openid: 'u1' }, x || {});
const plans = [
  P('a1', 'approved', 10, '2026-11-02T08:00:00', '2026-11-02T10:00:00'),                       // 2h
  P('a2', 'approved', 20, '2026-11-03T08:00:00', '2026-11-03T14:00:00', { byName: '乙', _openid: 'u2' }),   // 6h
  P('r1', 'rejected', 5, '2026-11-04T08:00:00', '2026-11-04T09:00:00', { reviewNote: '价格不对，重提', reviewBy: '领', byName: '乙', _openid: 'u2' }),
  P('r2', 'rejected', 6, '2026-11-05T08:00:00', '2026-11-05T09:00:00', { reviewNote: '', byName: '乙', _openid: 'u2' }),
  P('r3', 'rejected', 7, '2026-11-06T08:00:00', '2026-11-06T09:00:00', { reviewNote: '数量写错', byName: '甲' }),
  P('old', 'approved', 9, '2026-08-01T08:00:00', '2026-08-01T09:00:00'),                       // 区间外
  P('c1', 'canceled', 9, '2026-11-02T08:00:00', '2026-11-02T09:00:00'),                         // 作废不算
  P('k1', 'approved', 9, '2026-11-02T08:00:00', '2026-11-02T09:00:00', { stockOwner: '寄存方' }), // 寄存不算
  P('n1', 'approved', 8, null, '2026-11-07T09:00:00'),                                          // 没提交时间：计入批准数，不进耗时
  P('w1', 'pending', 4, '2026-11-12T08:00:00', null),                                           // 等 8 小时（now=16:00）
  P('w2', 'pending', 4, '2026-11-10T16:00:00', null, { byName: '乙', _openid: 'u2' })           // 等 48 小时：超时
];
const env = { plans: async () => plans, orders: async () => [], prices: async () => [], nowMs: () => T('2026-11-12T16:00:00').getTime() };
(async () => {
  const run = (me, args) => A.answer(me, 'approvalStats', args || {}, day, env);
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' };
  const r = await run(boss, { from: '2026-11-01', to: '2026-11-12' });
  const d = r.data || {};
  L.ok(d.approved === 3 && d.rejected === 3, '1 批准 3（a1、a2、n1）驳回 3；作废、寄存、区间外不算：' + JSON.stringify([d.approved, d.rejected]));
  const hrs = (2 + 6 + 1 + 1 + 1) / 5;
  L.ok(d.timedCount === 5 && Math.abs(d.avgHours - Number(hrs.toFixed(1))) < 1e-9, '3 平均耗时只算有提交时间的 5 单＝' + hrs.toFixed(1) + ' 小时（没提交时间的 n1 不当 0）：' + d.avgHours);
  L.ok(/最久 6\.0 小时（JH-a2）/.test(r.text), '4 最久一单 a2 6 小时');
  L.ok(d.waiting === 2 && d.overdue.join() === 'JH-w2' && /超过 24 小时的 1 单：JH-w2（48\.0 小时）/.test(r.text), '5 待批 2 单，超 24 小时只有 w2：' + d.overdue.join());
  L.ok(d.rejectedBy[0].k === '乙' && d.rejectedBy[0].n === 2 && d.rejectedBy[1].k === '甲' && d.rejectedBy[1].n === 1, '6 被驳回最多的是乙 2 单、甲 1 单');
  L.ok(/价格不对，重提/.test(r.text) && /未写原因/.test(r.text), '7 最近原因带出，没写的标「未写原因」');
  const r2 = await run(boss, { from: '2026-11-01', to: '2026-11-12', slowHours: 6 });
  L.ok(r2.data.overdue.length === 2, '8b slowHours=6 时 w1（8 小时）和 w2 都超时');
  const none = await run(boss, { from: '2026-01-01', to: '2026-01-05' });
  L.ok(none.data.approved === 0 && none.data.avgHours === null && /算不出审批耗时/.test(none.text) && !/NaN|undefined/.test(none.text + JSON.stringify(none.table)), '9 区间里没单：说算不出，不写 0 小时、无 NaN');
  // 业务经理只看本人
  const s1 = await run({ role: 'sales', name: '甲', _openid: 'u1' }, { from: '2026-11-01', to: '2026-11-12' });
  L.ok(s1.data.approved === 2 && s1.data.rejected === 1 && s1.data.waiting === 1 && !/乙/.test(s1.text + JSON.stringify(s1.table)) && !/JH-a2|JH-r1|JH-w2/.test(s1.text), '10 业务经理甲只见自己的：批准 2（a1、n1）驳回 1，不出现乙和别人的单号：' + s1.text.slice(0, 60));
  const s2 = await run({ role: 'sales', name: '丙', _openid: 'u9' }, { from: '2026-11-01', to: '2026-11-12' });
  L.ok(s2.data.approved === 0 && s2.data.rejected === 0 && s2.data.waiting === 0, '11 没有名下计划的业务经理：全 0，不串别人的');
  for (const [role, nm] of [['guest', '客户'], ['keeper', '库管'], ['purchase', '物采'], ['wenxi', '闻喜库']]) {
    const x = await run({ role, name: 't', company: '某公司' }, { from: '2026-11-01' });
    L.ok(!x.data && !(x.table && x.table.length), '12 ' + nm + ' 调一次：拒（' + String(x.text || '').slice(0, 24) + '）');
  }
  L.ok(/approvalStats: \{ roles: \['boss', 'admin', 'sales'\] \}/.test(L.src('cloudfunctions/ai/assistant.js')), '13 意图岗位表双层');
  const KW = require('../cloudfunctions/ai/toolsel.js').KW, tool = A.TOOLS.getApprovalStats;
  const qs = ['审批平均要多久', '谁的计划被退回最多', '退回几单为什么', '哪些单超时没批', '计划被驳回的原因'];
  L.ok(tool && tool.parameters.properties.slowHours && qs.every(q => KW.getApprovalStats.test(q)), '14 工具描述带参数，选工具词表认得五种问法：' + qs.filter(q => !KW.getApprovalStats.test(q)).join('|'));
  L.ok(!KW.getFunnel.test('审批平均要多久') && KW.getFunnel.test('漏斗卡在哪'), '15 漏斗词表不再抢审批耗时，漏斗问法不受影响');
  L.ok(TG.canonName('plan_approvalstats') === 'getApprovalStats' && TG.checkNums({ slowHours: 'abc' }, tool.parameters.properties).bad.join() === 'slowHours', '16 toolguard 别名；slowHours 乱写被拦');
  L.done(__filename, { gate: 1, intent: 1, mine: 1, consign: 1, slow: 1, zero: 1 });
})();
