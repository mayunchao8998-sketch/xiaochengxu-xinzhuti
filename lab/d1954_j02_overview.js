// d1954 · 2026-10-16 J02 客户全貌／计划到哪了：一句话一次查完，只给名字不给编号，范围沿用人隔离
//   1 业务经理甲问某客户全貌：一次工具调用，话里有本月提货、欠款、在途计划、业务经理名；表 5 行
//   2 业务经理乙问甲的客户：拒绝；分公司领导只看本单位；客户岗、闻喜库拒绝
//   3 计划到哪了：甲只看到自己的 12+2 张（不含作废），乙只看到自己的；超 10 行说「共 X 行」；整份输出没有 id、方案号、openid
//   4 名字有好几个：给候选，不乱选；没有成交记录说一声
// 撤修反证：范围放开成全公司；客户岗、闻喜库的禁看表去掉；输出带上方案号
const K = require('./d1950_common');
const { U, ok } = K;
const lbl = x => JSON.stringify(x);
const LEAK = /FA-|"_id"|o-s|o-t|o-g|TH-|openid/;
async function suite(tag, rep) {
  const asst = rep.asst || K.mkAsst(), ov = K.load ? null : null;
  const env = me => K.mkAi()._t.envLazy(me);
  const run = async (who, intent, args) => { K.seed(); K.as(U[who]._openid); const me = Object.assign({}, U[who]); return asst.answer(me, intent, args, K.today, env(me)); };
  const r1 = await K.ask(K.mkFake([['getCustOverview', { party: 'FAKE_欠款客户' }]], rep.ai), 's', '欠款客户 怎么样');
  const d1 = r1.data || {};
  const t1 = await run('s', 'custOverview', { party: 'FAKE_欠款客户' });
  ok('1a', /本月提 2/.test(t1.text) && /未回款 1 单/.test(t1.text) && /在途计划 1 张/.test(t1.text) && /业务经理：业务甲/.test(t1.text) && t1.table.length === 5 && !LEAK.test(lbl(t1)),
    tag + '1a 业务经理甲：' + String(t1.text).slice(0, 70));
  ok('1b', r1.ok && (d1.table || []).length === 5 && d1.table[3].内容 === '1 张' && !LEAK.test(lbl(d1)), tag + '1b 全链一次调用得 5 行表：' + lbl((d1.table || [])[3]));
  const x2 = await run('t', 'custOverview', { party: 'FAKE_欠款客户' });
  ok('2a', !/业务甲|欠款 1|本月提/.test(JSON.stringify(x2)) && !(x2.table || []).length, tag + '2a 乙问甲的客户，什么都不给（只可能得到自己名下的候选）：' + x2.text);
  // 问1085 撤销电商后，现存的「别的单位」领导是集采分公司（只看集采寄存账）：自营客户 FAKE_欠款客户 一点都不给；贸易分公司领导按两账原本就看贸易自营，不再当越界对照
  K.seed(); K.as('o-u');
  const jc = Object.assign({}, U.u, { _id: 'jc', _openid: 'o-jc', name: '集采领导', orgUnit: '集采分公司' });
  const x3 = await asst.answer(jc, 'custOverview', { party: 'FAKE_欠款客户' }, K.today, env(jc));
  ok('2b', !/业务甲/.test(JSON.stringify(x3)) && !/本月提/.test(x3.text), tag + '2b 集采领导看不到自营账的客户：' + x3.text);
  const x4 = await run('g', 'custOverview', { party: 'FAKE_欠款客户' });
  const x5 = await run('w', 'planProgress', {});
  ok('2c', x4.refused === true && x5.refused === true, tag + '2c 客户岗、闻喜库拒绝');
  const p1 = await run('s', 'planProgress', {});
  ok('3a', /在途计划 14 张/.test(p1.text) && p1.table.length === 10 && p1.more && p1.more.total === 14 && !LEAK.test(lbl(p1)) && !/作废/.test(lbl(p1)), tag + '3a 甲：' + p1.text);
  const p2 = await run('t', 'planProgress', {});
  ok('3b', /在途计划 1 张/.test(p2.text) && p2.table.length === 1 && p2.table[0].客户 === 'FAKE_张三', tag + '3b 乙只看到自己的：' + p2.text);
  const p3 = await run('s', 'planProgress', { party: 'FAKE_张二' });
  ok('3c', p3.table.length === 1 && p3.table[0].到哪了 === '等领导审批', tag + '3c 按客户：' + lbl(p3.table[0]));
  const rf = await K.ask(K.mkFake([['getPlanProgress', {}]], rep.ai), 's', '计划到哪了');
  ok('3d', !/加规格或仓库可看全/.test(rf.data.text) && !LEAK.test(lbl(rf.data)), tag + '3d 全链：' + String(rf.data.text).slice(-30));
  const a1 = await run('b', 'custOverview', { party: 'FAKE_张' });
  ok('4a', (a1.cands || []).length === 3 && !a1.table.length, tag + '4a 几个客户：候选 ' + (a1.cands || []).join('、'));
  const a2 = await run('b', 'custOverview', { party: 'QQQ' });
  ok('4b', /还没有成交记录/.test(a2.text), tag + '4b ' + a2.text);
}
(async () => {
  console.log('\n【d1954】J02 客户全貌／计划到哪了');
  await suite('', {});
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const A = (from, to) => ({ asst: K.mkAsst([{ from, to }]) });
  // 问1085 后贸易分公司领导按两账看全部自营单，env.orders 与 env.ownOrders 对领导已无差别（只差入库单，工具本来就滤掉），只放 OV 那一处不再变红；
  // 撤修锚点改成「ownOrdersOf 本身放成全公司单据，业务经理的 own 也放成全真」，效果仍是单据范围放开成全公司
  await K.rev('单据范围放开成全公司', async () => { await suite('', { asst: K.mkAsst([{ from: 'async function ownOrdersOf(env, me) {\n  if (env && typeof env.ownOrders === \'function\') return env.ownOrders();', to: 'async function ownOrdersOf(env, me) {\n  if (env) return env.orders();' }, { from: 'OV[intent](me, args, today, env, { t3, w2, own, ownOrdersOf,', to: 'OV[intent](me, args, today, env, { t3, w2, own: () => true, ownOrdersOf,' }]) }); });
  await K.rev('客户岗、闻喜库的禁看表去掉', async () => { await suite('', A("custOverview: '客户全貌', planProgress: '计划进度',", "")); });
  K.done('d1954');
})();
