// -*- coding: utf-8 -*-
// 问1016（只有运维能替别人办、运维什么都能办）AI 侧：AI 唯一能「替别人」的口子是 draftPlan 带客户名（代客户录草稿）。
// 非运维内部岗位带客户名一律拦；运维不拦（含三家账各一份）；本人名义草稿（不带客户名）、客户自己照旧。
const C = require('./d7150_q1004_common.js');
const { ok, finish } = C;
(async () => {
  C.reset();
  const rows = [{ spec: 'Φ25×9000', weight: 5 }];
  const roles = C.S.users.filter(u => ['sales', 'boss', 'keeper', 'purchase'].indexOf(u.role) >= 0 && u._openid);
  ok(roles.length >= 4, '桩里有 业务经理／领导／库管／物采 各岗位（' + roles.length + ' 个）');
  for (const u of roles) {
    const r = await C.toolCall(u._openid, 'draftPlan', { rows, customerName: '客户甲' });
    ok(r && (r.refused === true) && !(r.draft), u.role + '(' + u._openid + ') 替客户起草被拦');
  }
  const sales = roles.find(u => u.role === 'sales');
  const own = await C.toolCall(sales._openid, 'draftPlan', { rows });
  ok(own && !own.refused && /填好/.test(String(own.text)), '业务经理以本人名义起草（不带客户名）不拦');
  const ad = C.S.users.filter(u => u.role === 'admin' && u._openid);
  ok(ad.length >= 1, '桩里有运维');
  for (const a of ad) {
    const r = await C.toolCall(a._openid, 'draftPlan', { rows, customerName: '客户甲' });
    ok(r && !r.refused && /填好/.test(String(r.text)), '运维替客户起草不拦（正向）');
    for (const unit of [C.J, C.H]) {
      const r2 = await C.toolCall(a._openid, 'draftPlan', { rows, customerName: '客户甲', unit });
      ok(r2 && !r2.refused, '运维带单位 ' + unit.slice(0, 2) + ' 替客户起草也不拦');
    }
  }
  const g = C.S.users.find(u => u.role === 'guest' && u._openid);
  if (g) { const r = await C.toolCall(g._openid, 'draftPlan', { rows }); ok(r && !r.refused, '客户自己起草照旧'); }
  finish('d7162');
})();
