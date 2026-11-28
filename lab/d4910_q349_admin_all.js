// -*- coding: utf-8 -*-
// d4910 问349：运维一切权限全开（用户 10-31 令）——凡公司领导能用的 AI 工具，运维都有；三个只给领导的洞察工具（漏斗、历史趋势、出货异动）与离线回顾对运维放开。
// 不放宽：别的岗位照旧（业务经理、库管、客户仍被拦）。反证：撤掉任一处，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  funnel: ['cloudfunctions/ai/funnel.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'sales'];"],
  hist: ['cloudfunctions/ai/histtrend.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'sales'];"],
  ship: ['cloudfunctions/ai/shipshift.js', "const ROLES = ['boss', 'admin', 'purchase', 'sales'];", "const ROLES = ['boss', 'purchase', 'sales'];"],
  recap: ['cloudfunctions/ai/recap.js', "const ROLES = ['boss', 'admin', 'sales'];", "const ROLES = ['boss', 'sales'];"],
  tabF: ['cloudfunctions/ai/assistant.js', "funnel:        { roles: ['boss', 'admin', 'sales'] },", "funnel:        { roles: ['boss', 'sales'] },"],
  tabH: ['cloudfunctions/ai/assistant.js', "histTrend:     { roles: ['boss', 'admin', 'sales'] },", "histTrend:     { roles: ['boss', 'sales'] },"],
  tabS: ['cloudfunctions/ai/assistant.js', "shipShift:     { roles: ['boss', 'admin', 'purchase', 'sales'] },", "shipShift:     { roles: ['boss', 'purchase', 'sales'] },"],
  tabM: ['cloudfunctions/ai/assistant.js', "mySales:    { roles: ['sales', 'admin'] },", "mySales:    { roles: ['sales'] },"],
  msAdm: ['cloudfunctions/ai/assistant.js', "if (me.role === 'admin') {\n      const sq = await require('./staffq.js').apply(me, args || {}", "if (false) {\n      const sq = await require('./staffq.js').apply(me, args || {}"]
});
require('./load');
const A = require('../cloudfunctions/ai/assistant.js'), RC = require('../cloudfunctions/ai/recap.js');
(async () => {
  const boss = { role: 'boss', name: '领', orgUnit: '公司领导' }, adm = { role: 'admin', name: '运维' };
  const nm = me => A.toolsFor(me.role, me).map(t => t.name);
  const miss = nm(boss).filter(n => nm(adm).indexOf(n) < 0);
  L.ok(miss.length === 0, '1 公司领导有的 AI 工具运维都有（缺：' + miss.join('、') + '）');
  for (const n of ['getFunnel', 'getShipTrend', 'getShipShift']) L.ok(nm(adm).indexOf(n) >= 0, '2 运维工具表有 ' + n);
  const env = { orders: async () => [], plans: async () => [], plansStrict: async () => [], prices: async () => [] };
  for (const [it, tab] of [['funnel', 'tabF'], ['histTrend', 'tabH'], ['shipShift', 'tabS']]) {
    const r = await A.answer(adm, it, {}, '2026-10-19', env);
    L.ok(r && r.refused !== true, '3 运维问 ' + it + ' 不被拒：' + String((r && r.text) || '').slice(0, 30));
    // 问737（11-07）：业务经理开这三个工具（只数本人名下）；库管、游客仍拒
    const qs = await A.answer({ role: 'sales', name: '某' }, it, {}, '2026-10-19', env);
    L.ok(qs && qs.refused !== true, '4 sales 问 ' + it + ' 不被拒（问737 开，只算本人名下）');
    for (const role of ['keeper', 'guest']) {
      const q = await A.answer({ role, name: '某' }, it, {}, '2026-10-19', env);
      L.ok(q && q.refused === true, '4 ' + role + ' 问 ' + it + ' 仍被拒');
    }
  }
  const rc = RC.build(adm, [{ status: 'pending' }], new Date('2026-10-17T00:00:00Z'), 2, new Date('2026-10-19T08:00:00Z'), null);
  L.ok(rc !== null, '5 运维隔日进 AI 页有离线回顾');
  L.ok(RC.build({ role: 'keeper', name: '库' }, [], new Date('2026-10-17T00:00:00Z'), 2, new Date('2026-10-19T08:00:00Z'), null) === null, '6 库管仍没有离线回顾');
  // 问349-补：运维问 mySales——带人名＝该业务经理名下，不带＝全公司；业务经理仍只自己
  {
    const T = '2026-10-19', mk = (id, name) => ({ _id: 'u-' + id, _openid: 'o-' + id, name, role: 'sales', status: 'active' });
    const U1 = mk('a', '甲经理'), U2 = mk('b', '乙经理');
    const od = (id, who, w) => ({ _id: id, code: id, mode: 'out', date: T, salesOpenid: who, customerName: '客' + id, items: [{ spec: 'Φ16×12000', weight: w, salePrice: 3900, saleAmount: w * 3900, costPrice: 3000, costAmount: w * 3000 }] });
    const env2 = { orders: async () => [od('o1', 'o-a', 10), od('o2', 'o-b', 20)], plans: async () => [], plansStrict: async () => [], prices: async () => [], staff: async () => [{ name: '甲经理', role: 'sales', ids: ['o-a'] }, { name: '乙经理', role: 'sales', ids: ['o-b'] }], asOf: () => '' };
    const ra = await A.answer(adm, 'mySales', {}, T, env2), rb = await A.answer(adm, 'mySales', { sales: '乙经理' }, T, env2), rn = await A.answer(adm, 'mySales', { sales: '丙经理' }, T, env2);
    L.ok(ra && !ra.refused && /30\.000/.test(String(ra.text)), '7 运维问 mySales 不带人名＝全公司 30 吨：' + String(ra && ra.text).slice(0, 40));
    L.ok(rb && !rb.refused && /20\.000/.test(String(rb.text)) && !/30\.000/.test(String(rb.text)), '8 运维问 mySales 带乙经理＝20 吨：' + String(rb && rb.text).slice(0, 40));
    L.ok(rn && /没找到/.test(String(rn.text)), '9 运维问不存在的人 → 没找到，不回全公司');
    const rs = await A.answer(Object.assign({}, U1), 'mySales', { sales: '乙经理' }, T, env2);
    L.ok(rs && /10\.000/.test(String(rs.text)) && !/20\.000|30\.000/.test(String(rs.text)), '10 业务经理带别人名字仍只看自己（不看乙的）：' + String(rs && rs.text).slice(0, 40));
    L.ok(A.toolsFor('admin', adm).map(t => t.name).indexOf('getMySales') >= 0, '11 运维工具表有 getMySales');
    L.ok(A.toolsFor('keeper', { role: 'keeper' }).map(t => t.name).indexOf('getMySales') < 0, '12 库管仍没有 getMySales');
  }
  L.done(__filename, { funnel: 1, hist: 1, ship: 1, recap: 1, tabF: 1, tabH: 1, tabS: 1, tabM: 1, msAdm: 1 });
})();
