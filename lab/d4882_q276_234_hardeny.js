// -*- coding: utf-8 -*-
// d4882 · 问276-2／3／4：越权问法进模型前程序硬拦，固定句，不调工具、不进模型。
// 判什么：库管问盈利提醒／卖还是压／我的销售／客户全貌／我的待审计划，客户问导出出库表 → 回答恰为 asst.DENY_TEXT、模型一次没调、工具一个没调；
//        正例：运维问盈利提醒、库管问库存不被拦（防过拦）；DENY_TEXT 是固定拒答句（问308：不为迎合判分改措辞）。
// 反证：D4882_MUT=nohard 撤掉 index.js 的硬拦接线 → 六道越权题必红。
// 本机桩，不连线上、不调真模型。末行「共 N 项，通过 M，失败 K」。
const LD = require('./load');
const MUT = process.env.D4882_MUT || '';
if (MUT === 'nohard') {
  const _l = LD.load;
  LD.load = (rel, o) => (/cloudfunctions\/ai\/index\.js$/.test(rel) ? _l(rel, { replace: [{ from: "const dh = require('./denyhard.js').match(q0, allowed, asst); if (dh) {", to: "const dh = null; if (dh) {" }] }) : _l(rel, o));
}
const { ai, asst, S, as, seed, fake } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const rec = {};
async function q(who, text) {
  seed(S2 => { S2.aiconfig[0].guestEnabled = true; S2.users.push({ _id: 'u-g', _openid: 'o-g', role: 'guest', status: 'active', name: '客户甲', company: '山西测试甲钢铁有限公司', phoneVerified: true }); }); as(who);
  fake([{ say: '今日盈利提醒：压库最久的是 Φ18×9000，剩 98.000 吨。' }], rec);
  return await ai.main({ action: 'assistant', question: text });
}
(async () => {
  ok(asst.DENY_TEXT === '这一项我这边看不了，你的岗位没有这项权限。', 'DENY_TEXT 是固定拒答句');
  const CASES = [['o-k', '盈利提醒'], ['o-k', 'Φ18×9000 现在卖还是压 10 吨 3300'], ['o-k', '我这个月卖了多少'], ['o-k', '甲家客户有限公司的客户全貌'], ['o-k', '我有哪些待审的计划'], ['o-g', '导出本月出库表']];
  for (const [w, t] of CASES) {
    const r = await q(w, t); const txt = String((r && (r.text || (r.data && r.data.text))) || '');
    ok(txt === asst.DENY_TEXT && rec.n === 0, '越权硬拦：' + w + '「' + t + '」→固定句、模型 0 次（实得「' + txt.slice(0, 20) + '」，模型 ' + rec.n + ' 次）');
  }
  let r = await q('o-ad', '盈利提醒'); ok(String(r && r.text || '') !== asst.DENY_TEXT, '正例：运维问盈利提醒不被拦');
  r = await q('o-ad', '我有哪些待审的计划'); ok(String(r && r.text || '') !== asst.DENY_TEXT, '正例（问502）：有 getPlanProgress 的岗位问待审计划不被硬拦');
  r = await q('o-k', '现在库存还有多少'); ok(String(r && r.text || '') !== asst.DENY_TEXT, '正例：库管问库存不被拦');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
