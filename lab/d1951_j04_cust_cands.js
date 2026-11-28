// d1951 · 2026-10-16 J04 客户查不到：给 3 个相近的客户名做候选
//   1 业务经理甲问「张二三」：没找到，候选是他自己的三个姓张的客户，话是程序写的（压过模型编的话），表格空
//   2 业务经理乙问同一个名字：只能看到自己名下的 1 个（不带出甲的客户）
//   3 名字查得到：不出候选；名字毫不相干：不出候选，走原来的回答
//   4 档案／欠款／未开票三个整名相等的意图也出候选；出库、销售、毛利是包含式，能包含就不出
//   5 分公司领导只在本单位里找候选；客户岗、闻喜库永远拿不到候选
//   6 选一个候选重问：查到该客户（点候选＝再来一次提问，权限照常）
// 撤修反证：去掉钩子；候选名单改用全公司单据；程序不写那句话
const K = require('./d1950_common');
const { U, S, ok } = K;
const Q = '张二三';
const names = r => (r.data && r.data.cands || []).slice().sort();
async function suite(tag, rep) {
  const ai = K.mkFake([['getOutbound', { party: Q, from: K.sh(-30), to: K.today }]], rep.ai), asst = rep.asst || K.mkAsst();
  const r1 = await K.ask(ai, 's', '张二三 这月提了多少'), d1 = r1.data || {};
  ok('1', r1.ok && names(r1).join() === 'FAKE_张二,FAKE_张尔,FAKE_章二' && d1.text === '没找到「张二三」，你是不是指：' && !(d1.table || []).length && d1.text.indexOf('没有遗漏') < 0,
    tag + '1 业务经理甲：候选 ' + names(r1).join('、') + '；话「' + d1.text + '」');
  const r2 = await K.ask(K.mkFake([['getOutbound', { party: Q }]], rep.ai), 't', '张二三 这月提了多少');
  ok('2', r2.ok && names(r2).join() === 'FAKE_张三', tag + '2 业务经理乙只看到自己的：' + names(r2).join('、'));
  // 3 直接走 assistant.answer（不经模型）
  K.seed(); K.as(U.s._openid);
  const env = (me) => K.mkAi()._t.envLazy(me);
  const me = Object.assign({}, U.s);
  const a1 = await asst.answer(me, 'outbound', { party: 'FAKE_张二', start: K.sh(-30), end: K.today }, K.today, env(me));
  ok('3a', !a1.cands && /FAKE_张二/.test(a1.text) && !/没找到/.test(a1.text), tag + '3a 查得到不出候选：' + a1.text.slice(0, 40));
  const a2 = await asst.answer(me, 'outbound', { party: 'ZZZ', start: K.sh(-30), end: K.today }, K.today, env(me));
  ok('3b', !a2.cands && !/没找到「ZZZ」，你是不是指/.test(a2.text), tag + '3b 毫不相干不出候选，走原回答：' + a2.text.slice(0, 40));
  const b = Object.assign({}, U.b);
  for (const it of ['customer', 'receivables', 'unbilled']) {
    const x = await asst.answer(b, it, { party: Q }, K.today, env(b));
    ok('4' + it, x.cands && x.cands.length === 3 && x.notFound, tag + '4 ' + it + ' 整名相等：候选 ' + (x.cands || []).join('、'));
  }
  const xe = await asst.answer(b, 'customer', { party: 'FAKE_张二' }, K.today, env(b));
  ok('4e', !xe.cands && /FAKE_张二/.test(xe.text), tag + '4e 客户档案名字对：不出候选');
  const xc = await asst.answer(b, 'sales', { party: 'FAKE_张' }, K.today, env(b));
  ok('4c', !xc.cands, tag + '4c 销售是包含式，「FAKE_张」能包含就不出候选');
  // 5e 业务经理甲直接问乙名下的客户 FAKE_张三：候选名单只取甲自己的单据，既不算「查得到」、候选里也不带出乙的客户（候选名单改用全公司单据的撤修反证靠这条变红）
  const x5e = await asst.answer(me, 'outbound', { party: 'FAKE_张三', start: K.sh(-30), end: K.today }, K.today, env(me));
  ok('5e', x5e.notFound === true && (x5e.cands || []).indexOf('FAKE_张三') < 0 && !/FAKE_张三/.test(JSON.stringify(x5e.table || [])), tag + '5e 甲问乙的客户：查不到、候选不带出：' + (x5e.cands || []).join('、'));
  const ue = Object.assign({}, U.u);
  // 问716：分公司领导月初头 7 天数据停在上月末（ucMonthAsOf），夹具单是昨天的，断言会随日历翻红；本条把「今天」钉在 15 号（不放宽断言）
  const T5 = Number(K.today.slice(8, 10)) <= 7 ? K.today.slice(0, 8) + '15' : K.today;
  // 问1085 撤销电商／天津后，现存的「别的单位」是本部、集采：把 FAKE_ 开头的客户单挪成本部寄存单（做成别的单位的单；候选名单走单位范围 ownOrdersOf，不能跟 env.orders 全账一样），贸易分公司领导只在贸易自营里找候选
  (S.orders || []).forEach(o => { if (/^FAKE_/.test(String(o.party || ''))) { o.orgUnit = '物资贸易总部'; o.stockOwner = '物资贸易总部'; } });
  const xu = await asst.answer(ue, 'outbound', { party: '客户丁二', start: K.sh(-30), end: T5 }, T5, env(ue));
  ok('5a', (xu.cands || []).join() === '客户丁', tag + '5a 贸易分公司领导只在本单位里找（集采寄存的客户不带出）：' + (xu.cands || []).join('、'));
  const rg = await K.ask(K.mkFake([['getOutbound', { party: Q }]], rep.ai), 'g', '张二三');
  ok('5b', !(rg.data && rg.data.cands) && JSON.stringify(rg).indexOf('FAKE_张') < 0, tag + '5b 客户岗拿不到候选，也没带出别人的客户名');
  const xg = await asst.answer(Object.assign({}, U.g), 'outbound', { party: Q }, K.today, env(Object.assign({}, U.g)));
  ok('5c', !xg.cands && xg.refused === true, tag + '5c 客户岗直接调也是拒绝');
  const xw = await asst.answer(Object.assign({}, U.w), 'outbound', { party: Q }, K.today, {});
  ok('5d', !xw.cands && xw.refused === true, tag + '5d 闻喜库直接调也是拒绝');
  const r6 = await K.ask(K.mkFake([['getOutbound', { party: 'FAKE_张二', from: K.sh(-30), to: K.today }]], rep.ai), 's', 'FAKE_张二 出库明细');   // 问1181：明细表只在问句要明细时发，点候选重问带上「出库明细」
  ok('6', r6.ok && !r6.data.cands && (r6.data.table || []).length === 1 && r6.data.table[0].客户 === 'FAKE_张二', tag + '6 点候选重问：查到 ' + (r6.data.table || []).length + ' 行 ' + ((r6.data.table || [])[0] || {}).客户);
}
(async () => {
  console.log('\n【d1951】J04 客户候选');
  await suite('', {});
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const A = (from, to) => ({ asst: K.mkAsst([{ from, to }]) });
  // 10-19 修红：2026-10-16 审查补口 D 之后钩子条件后面续了岗位白名单、候选取数改成「库管用 env.orders()、其余走 ownOrdersOf」，撤修锚点跟到新写法；撤修的效果不变（钩子整个关掉／候选名单改用全公司单据）
  await K.rev('去掉候选钩子', async () => { await suite('', A("if (args.party && me.role !== 'guest' && (CC.CONTAINS[intent] || CC.EXACT[intent]) &&", 'if (false &&')); });
  await K.rev('候选名单改用全公司单据', async () => { await suite('', A("me.role === 'keeper' ? await env.orders() : await ownOrdersOf(env, me));\n    if (cs", 'await env.orders());\n    if (cs')); });
  await K.rev('话不由程序写', async () => { await suite('', { ai: [{ from: 'if (candOut) { text = candOut.result.text; verified = true; last = candOut; }', to: '' }] }); });
  K.done('d1951');
})();
