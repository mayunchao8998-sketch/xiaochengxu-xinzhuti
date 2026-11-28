// -*- coding: utf-8 -*-
// d6070 · 问667 治慢（只给用得上的上下文）：
//   1 route.helpFree：数据类首问（库存／价格／计划…）且不是问怎么用 → 真；问怎么用、在哪点、封账暂估规矩、有历史、非数据类 → 假
//   2 agentSystem：helpFree 时守则不含「小程序说明」且短 300 字以上（各岗位）；不传时与原来一致（含说明）
//   3 选工具目录：未展开的 getMySales 目录行写明「提计划不用它」，draftPlan 目录行写明「提计划、拟计划、下计划（含替客户提）」（G12 根因：目录行没有边界，模型只看到「客户」二字）
//   4 「帮甲家客户提个计划」draftPlan 展开、getMySales 留在目录且目录行带边界
// 撤修反证：m1 helpFree 恒假 → 1、2 红；m2 agentSystem 不看 helpFree → 2 红；m3 目录行改回旧字 → 3、4 红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./load'), Q = require('./q628_fixture'), { ok } = Q;
const R_F = 'cloudfunctions/ai/route.js', A_F = 'cloudfunctions/ai/assistant.js', S_F = 'cloudfunctions/ai/toolsel.js';
const FREE = ['螺纹现在库存多少', 'Φ18 今天挂牌价', '甲家客户现在欠多少款', '帮甲家客户提个计划，明天 Φ18 30 吨'];
const KEEP = ['怎么提计划', '提计划在哪里点', '已封账的单还能改吗', '暂估价是什么规矩', '帮我写个汇报材料', '螺纹行情怎么看'];
function suite(mods) {
  mods = mods || {};
  const R = L.load(R_F, mods[R_F]), A = L.load(A_F, mods[A_F]), S = L.load(S_F, mods[S_F]);
  FREE.forEach(q => ok(R.helpFree(q, []) === true, '数据类首问不送说明：「' + q + '」'));
  KEEP.forEach(q => ok(R.helpFree(q, []) === false, '该送说明：「' + q + '」'));
  ok(R.helpFree('螺纹现在库存多少', [{ role: 'user', content: '你好' }]) === false, '有历史照旧送说明');
  ['sales', 'boss', 'keeper', 'admin'].forEach(r => {
    const me = { role: r, orgUnit: '' };
    const full = A.agentSystem(me, { dataOnly: true }), lite = A.agentSystem(me, { dataOnly: true, helpFree: true });
    ok(full.indexOf('小程序说明：') >= 0, r + ' 不传 helpFree 仍含说明');
    ok(lite.indexOf('小程序说明：') < 0 && full.length - lite.length >= 300, r + ' helpFree 不含说明、短 ' + (full.length - lite.length) + ' 字');
  });
  const tl = A.toolsFor('sales'), v = S.create('sales', tl, '帮甲家客户提个计划，明天 Φ18 30 吨', []);
  const names = v.view().map(t => t.name), idx = v.view().index || '';
  ok(names.indexOf('draftPlan') >= 0, 'draftPlan 展开');
  ok(names.indexOf('getMySales') < 0 && /getMySales：[^\n]*提计划不用它/.test(idx), 'getMySales 在目录且行内写明提计划不用它');
  ok(S.CATALOG.draftPlan.indexOf('含替客户提') >= 0, 'draftPlan 目录行带「含替客户提」');
}
Q.seed();
suite();
(async () => {
  console.log('\n══ 撤修反证 ══');
  await Q.proof('m1 helpFree 恒假', () => suite({ [R_F]: { replace: [{ from: 'return dataOnly(q, history) && !HOWTO', to: 'return false && !HOWTO' }] } }));
  await Q.proof('m2 agentSystem 不看 helpFree', () => suite({ [A_F]: { replace: [{ from: '(opts && opts.helpFree ? ', to: '(false ? ' }] } }));
  await Q.proof('m3 目录行改回旧字', () => suite({ [S_F]: { replace: [{ from: '我名下已有的销售和客户排行（提计划不用它）', to: '我名下销售和客户排行' }, { from: '提计划、拟计划、下计划（含替客户提），整理成申请草稿', to: '整理提货申请草稿' }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6070 有 ' + bad + ' 处不对' : '\n✅ d6070 全过');
  process.exit(bad ? 1 : 0);
})();
