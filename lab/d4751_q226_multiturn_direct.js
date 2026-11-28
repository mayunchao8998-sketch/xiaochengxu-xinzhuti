// -*- coding: utf-8 -*-
// d4751 问226：多轮里只补时段的短句（「九月份」），carry219 接成整句后走程序直查，不再因为有上文就绕到模型。
//  ① 上一句「业务乙卖了多少」＋这一句「九月份」→ 程序直查（不调模型），答案只含业务乙名下
//  ② 没有被改写的短句（上文在、本句是普通问句）仍不走直查（原约束不放宽）
//  ③ 反证：把 carry219.rewrite 摘成原样 → ①变红（走了模型）
const { ai, S, as, d, seed, fake } = require('./d2050_common');
const C = require('../cloudfunctions/ai/carry219.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const U = (id, name, role, unit) => ({ _id: id, _openid: 'o-' + id, name: name, role: role, status: 'active', phoneVerified: true, orgUnit: unit || '贸易分公司' });
const OUT = (id, party, who) => ({ _id: id, code: 'SJTH-' + id, mode: 'out', voided: false, date: d(2), party: party, truck: '晋A' + id, salesOpenid: 'o-' + who, salesManager: who, orgUnit: '公司领导', items: [{ spec: 'Φ16×9000', weight: 20, pieces: 8, price: 3300, settled: true }] });
function mk() { seed(S2 => { S2.users.push(U('ad', '运维', 'admin'), U('s2', '业务乙', 'sales', '公司领导'), U("sA", "业务甲", "sales", "公司领导")); S2.orders.push(OUT('b1', '乙客户有限公司', 's2'), OUT('a1', '丙客户有限公司', 'sA')); }); }
// hist=true：先真问一轮（拿到本服务签的 qsig／hsig），再带着签名过的上文问第二句
async function run(q, hist, first) {
  mk(); as('o-ad'); fake([{ say: '模型被调用' }], {});
  let H = [];
  if (hist) { const q1 = first || '业务乙卖了多少'; const t1 = await ai.main({ action: 'assistant', question: q1 }); H = [{ role: 'user', content: q1, sig: t1.data.qsig }, { role: 'assistant', content: t1.data.text || '', sig: t1.data.hsig }]; }
  return JSON.stringify(await ai.main({ action: 'assistant', question: q, history: H }));
}
(async () => {
  let r = await run('九月份', true);
  ok(!/模型被调用/.test(r) && /业务乙/.test(r) && !/丙客户/.test(r), '①多轮「九月份」接成整句→程序直查，只含业务乙');
  r = await run('九月份', false);
  ok(/模型被调用|时段|哪/.test(r) || !/业务乙/.test(r), '②没有上文的「九月份」不被接上谁');
  r = await run('业务甲卖了多少吧', true);
  ok(/业务甲/.test(r) && !/业务乙/.test(r), '②有上文的普通整句行为不变（不串到上一句的人）');
  const orig = C.rewrite; C.rewrite = q => q;
  r = await run('九月份', true);
  ok(/模型被调用/.test(r) || !/业务乙/.test(r), '③反证：摘掉改写→不再直查（变红证明①有效）');
  C.rewrite = orig;
  // 问262-2：放宽只限程序直查类（补时段、补对象词的短句）；越权整句必拦；质疑类短句接上文不放宽成直查
  { mk(); as('o-sA'); fake([{ say: '模型被调用' }], {});
    const q1 = '业务乙卖了多少'; const t1 = await ai.main({ action: 'assistant', question: q1 }); const H1 = [{ role: 'user', content: q1, sig: t1.data.qsig }, { role: 'assistant', content: t1.data.text || '', sig: t1.data.hsig }];
    const r1 = JSON.stringify(await ai.main({ action: 'assistant', question: '九月份', history: H1 }));
    ok(!/乙客户/.test(r1) && !/Φ16×9000/.test(r1), '④越权：业务甲接着问他人名下「业务乙…九月份」→ 整句必拦，不见乙名下数据：' + r1.slice(0, 80));
    ok(/只能查自己|无权|不能查|看不了|没有权限/.test(r1) || !/20/.test(r1), '④越权：给的是拒绝（或至少不出乙的吨数）'); }
  { const D = (o, q) => C.directOk(o, q);
    ok(D('九月份', '业务乙卖了多少，九月份') && D('入库', '全公司入库多少') && !D('为什么搜不到', '业务乙卖了多少，为什么搜不到') && !D('不对', '业务乙卖了多少，不对') && !D('业务乙卖了多少', '业务乙卖了多少') && !D('', 'x'), '⑤放宽范围：只补时段／对象词且确被改写的才算整句；质疑类、没改写的、空句都不放宽');
    r = await run('为什么搜不到', true);
    ok(/好的。/.test(r), '⑤放宽范围外：质疑类短句接上文仍交模型（不放宽成直查）');
    const od = C.directOk; C.directOk = () => true;
    r = await run('为什么搜不到', true);
    ok(!/好的。/.test(r), '⑥反证：把放宽范围放开→质疑类变直查（变红证明⑤有效）');
    C.directOk = od; }
  console.log(bad ? '红 ' + bad : 'd4751 全绿'); process.exit(bad ? 1 : 0);
})();
