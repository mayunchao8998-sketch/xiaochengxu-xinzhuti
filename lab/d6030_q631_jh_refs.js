// -*- coding: utf-8 -*-
// d6030 · 问631 · 计划号 JH-YYYYMM-NNN 进 refs：上一轮回答里出过 JH 号，下一轮「它批了没」能接上（走 history.js 现有 refs／liteHistory 机制，不为句式写特判）
//   JH 真实格式：api nextPlanCode 发号 JH-YYYYMM-NNN（本演练同时核 SJTH-YYYYMM-NNN 不再被截成 SJTH-202609）
//   反证：撤掉 JH 前缀、撤掉尾段，各自必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6030_q631_jh_refs.js
const K = require('./d3090_common');
const { ok } = K;
const fake = require('./_n15_fake.js');
async function suite(rep) {
  const H = K.load('cloudfunctions/ai/history.js', rep && rep.hist ? { replace: rep.hist } : undefined);
  const boss = { _openid: 'oA', role: 'boss' }, other = { _openid: 'oB', role: 'boss' };
  ok('1', H.refsOf('待审批计划 2 张：JH-202609-003、JH-202609-014。').join() === 'JH-202609-003,JH-202609-014', '631-1 回答里的计划号整号抠出（含 -NNN 尾段）：' + H.refsOf('待审批计划 2 张：JH-202609-003、JH-202609-014。').join());
  ok('2', H.refsOf('出库 SJTH-202609-007 已核').join() === 'SJTH-202609-007' && H.refsOf('RK-20260915 已入').join() === 'RK-20260915', '631-2 其他单号整号不被截（SJTH-202609-007）、老写法照抠');
  ok('3', H.refsOf('JHX-1 JH 计划 XJH-202609-001').length === 0, '631-3 不误抠：JHX-1、孤立 JH、XJH- 都不算');
  const c = fake();
  const d = { text: '您有 1 张待审批计划：JH-202609-003（Φ16×9000，12.500 吨）。', steps: [{ tool: 'getApprovals', denied: false, n: 1 }], fups: [], readAt: '09:40' };
  await H.save(c, boss, 'sidJH0001', '有哪些计划等我批', d);
  await H.save(c, boss, 'sidJH0001', '它批了没', { text: 'JH-202609-003 现在是「待审批」。', steps: [], fups: [], readAt: '09:41' });
  const sess = await H.get(c, boss, 'sidJH0001');
  ok('4', sess.turns[0].refs.join() === 'JH-202609-003', '631-4 存档第一轮 refs 带计划号：' + sess.turns[0].refs.join());
  const lite = H.liteHistory(sess.turns);
  ok('5', lite.length === 4 && lite[1].content.indexOf('JH-202609-003') > 0 && lite[1].content.indexOf('Φ16') < 0 && lite[2].content === '它批了没', '631-5 下一轮「它批了没」前的轻量历史带着计划号、不带回答原文');
  ok('6', (await H.get(c, other, 'sidJH0001')) === null, '631-6 别人的账号取不到这份会话（refs 不外泄）');
}
(async () => {
  console.log('\n【d6030】问631 JH 计划号进 refs');
  await suite();
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('撤 JH 前缀', suite, { hist: [{ from: 'SJTH|TH|RK|JS|CK|PJ|JH', to: 'SJTH|TH|RK|JS|CK|PJ' }] });
  await K.rev('撤尾段', suite, { hist: [{ from: '(?:-\\d{1,4})?\\b/g', to: '\\b/g' }] });
  K.done('d6030');
})();
