// -*- coding: utf-8 -*-
// d4918 问353（并入问349）：运维全部功能全部角色可用——用户 10-31 原话「没有运维不能使用的功能」。
// ① 运维工具表是 公司领导、业务经理、库管、物采 工具表的超集；② 每个意图运维问都不被拒；③ 额度档不低于公司领导；
// ④ 领导问钱答后自检运维一并走；⑤ 别的岗位照旧被拦（只许更严）。反证：撤掉任一处对应断言变红。
const L = require('./lib_d313x');
const MUTS = {
  tabSales: ['cloudfunctions/ai/assistant.js', "mySales:    { roles: ['sales', 'admin'] },", "mySales:    { roles: ['sales'] },"],
  tabKeep: ['cloudfunctions/ai/assistant.js', "binderStatus:{ roles: ['keeper', 'boss', 'admin'] },", "binderStatus:{ roles: ['keeper', 'boss'] },"],
  tabPur: ['cloudfunctions/ai/assistant.js', "fnLossJudge: { roles: ['boss', 'admin', 'purchase', 'sales'] },", "fnLossJudge: { roles: ['boss', 'purchase', 'sales'] },"],
  tabCredit: ['cloudfunctions/ai/assistant.js', "credit:     { roles: ['boss', 'admin', 'sales'] },", "credit:     { roles: ['boss', 'sales'] },"],
  quota: ['cloudfunctions/ai/index.js', "  admin:    HIGH_LIMIT,", "  admin:    MID_LIMIT,"],
  selfchk: ['cloudfunctions/ai/index.js', "if ((me.role === 'boss' || me.role === 'admin') && require('./guide.js').wants(me, q)", "if ((me.role === 'boss') && require('./guide.js').wants(me, q)"],
  tier: ['cloudfunctions/ai/index.js', "if (!me || me.role === 'admin') return me && me.role;", "if (!me) return me && me.role;"]
};
L.mutate(MUTS);
require('./load');
const A = require('../cloudfunctions/ai/assistant.js');
(async () => {
  const adm = { role: 'admin', name: '运维' };
  const nm = me => A.toolsFor(me.role, me).map(t => t.name);
  const an = nm(adm);
  const views = { 公司领导: { role: 'boss', name: '领', orgUnit: '公司领导' }, 业务经理: { role: 'sales', name: '业' }, 库管: { role: 'keeper', name: '库' }, 物采: { role: 'purchase', name: '采' } };
  for (const k of Object.keys(views)) {
    const miss = nm(views[k]).filter(n => an.indexOf(n) < 0);
    L.ok(miss.length === 0, '1 ' + k + '有的 AI 工具运维都有（缺：' + miss.join('、') + '）');
  }
  const env = { orders: async () => [], plans: async () => [], plansStrict: async () => [], prices: async () => [] };
  let refused = [];
  for (const it of Object.keys(A.INTENTS)) {
    const r = await A.answer(adm, it, {}, '2026-10-19', env);
    if (!r || r.refused === true) refused.push(it);
  }
  L.ok(refused.length === 0, '2 全部 ' + Object.keys(A.INTENTS).length + ' 个意图运维问都不被拒（被拒：' + refused.join('、') + '）');
  const ix = L.src('cloudfunctions/ai/index.js');
  L.ok(/admin:\s+HIGH_LIMIT,/.test(ix), '3 额度表运维与公司领导同档（HIGH_LIMIT）');
  L.ok(/function tierOf\(me, cfg\) \{\s*\n\s*if \(!me \|\| me\.role === 'admin'\) return me && me\.role;/.test(ix), '3b 额度分档运维固定走 admin 档');
  L.ok(ix.indexOf("(me.role === 'boss' || me.role === 'admin') && require('./guide.js').wants(me, q)") >= 0, '4 领导问钱答后自检运维一并走');
  const as = L.src('cloudfunctions/ai/assistant.js');
  const bare = ['sales', 'keeper', 'purchase', 'guest'];
  for (const it of ['credit', 'funnel', 'histTrend', 'fnCash']) {
    for (const role of bare) {
      const q = await A.answer({ role, name: '某' }, it, it === 'fnCash' ? { amountWan: 50 } : {}, '2026-10-19', env);
      // 问736／问737：业务经理放开（只读、只算自己的单）；其余三岗仍拒
      if (role === 'sales') L.ok(q && q.refused !== true, '5 sales 问 ' + it + ' 放开（问737）');
      else L.ok(q && q.refused === true, '5 ' + role + ' 问 ' + it + ' 仍被拒');
    }
  }
  const rows = [{ _id: 'a', mode: 'out', orgUnit: '集采分公司' }, { _id: 'b', mode: 'out', orgUnit: '公司领导' }, { _id: 'c', mode: 'in', orgUnit: '本部' }];
  const own = await A.ownOrdersOf({ orders: async () => rows }, adm);
  L.ok(own.length === 3, '7 运维跨单位取单据：三个单位的单据全在（' + own.length + '）');
  const own2 = await A.ownOrdersOf({ orders: async () => rows }, { role: 'boss', name: '分', orgUnit: '集采分公司' });
  L.ok(own2.length === 1, '7b 单位领导仍只看本单位（' + own2.length + '）');
  L.ok(/credit:\s+\{ roles: \['boss', 'admin', 'sales'\] \}/.test(as) && !/credit:\s+\{ roles: \[[^\]]*(purchase|keeper|guest)/.test(as), '6 额度意图名单：两类领导＋运维＋业务经理（问736），物采、库管、客户不在');
  L.done(__filename, MUTS);
})();
