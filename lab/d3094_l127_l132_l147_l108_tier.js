// d3094 · 2026-10-19 问088 L127 问题三档投入／L108 步数按档／L132 内部四域调度／L147 并发子查询指令四样
//   档：direct（快路径命中，步数 0、预估 0）｜light（步数 4）｜deep（对比研判多单据，步数 6）；域：闲聊、单据、经营、查数
//   对外行为不变：decide() 返回结构不动（d2702 基线）；主问答调用 maxSteps 由档定
// 撤修反证：快路径不算 direct、深问也给轻档、域不分、子查询缺项也放行，套件必须变红
const K = require('./d3090_common');
const { ok } = K;
async function suite(rep) {
  const R = K.load('cloudfunctions/ai/route.js', rep ? { replace: rep } : undefined);
  ok('1', R.tierOf('全部库存', { id: 'f-stock' }) === 'direct' && R.TIERS.direct.estTokens === 0 && R.stepsFor('x', { id: 'f' }) === 0, '127-1 快路径命中＝direct，不调模型、预估 0');
  ok('2', R.tierOf('建龙今天挂牌价是多少') === 'light' && R.stepsFor('建龙今天挂牌价是多少') === 4, '127-2 单点查数＝light，步数 4');
  ok('3', R.tierOf('对比一下 Φ16 和 Φ20 哪个更划算') === 'deep' && R.stepsFor('为什么这个月毛利差了') === 6, '127-3 对比、原因类＝deep，步数 6');
  ok('4', R.tierOf('库存和价格还有计划都说说') === 'deep', '127-4 同时落在三类以上＝deep');
  ok('5', R.TIERS.light.estTokens < R.TIERS.deep.estTokens, '127-5 预估随档增加（' + R.TIERS.light.estTokens + ' < ' + R.TIERS.deep.estTokens + '）');
  ok('6', R.domainOf('你好') === '闲聊' && R.domainOf('我的提货计划到哪了') === '单据' && R.domainOf('这个月毛利多少') === '经营' && R.domainOf('现在库存') === '查数', '132-1 四域：闲聊、单据、经营、查数');
  const sc = R.schedule('对比一下毛利', null);
  ok('7', sc.domain === '经营' && sc.tier === 'deep' && sc.steps === 6, '132-2 调度合一：' + JSON.stringify(sc));
  ok('8', R.decide({ role: 'boss' }, '现在库存', {}).cats.join() === '库存' && Object.keys(R.decide({ role: 'boss' }, '现在库存', {})).join() === 'cats,fast,wants,keeperTopic,think', '132-3 decide 返回结构不变');
  const full = { goal: '查 Φ16 在库', format: '一行 JSON', tools: ['getStock'], limit: '只读、最多 3 次调用' };
  const b = R.subBrief(full);
  ok('9', b && ['目标：', '输出格式：', '可用工具：', '边界：'].every(k => b.indexOf(k) > 0), '147-1 指令四样齐全');
  ok('10', R.subBrief({ goal: 'a', format: 'b', tools: ['t'] }) === null && R.subBrief({ goal: 'a', format: 'b', tools: [], limit: 'c' }) === null && R.subBrief() === null, '147-2 缺任何一样不发');
}
(async () => {
  console.log('\n【d3094】L127 三档／L108 步数／L132 四域／L147 子查询指令');
  await suite();
  const idx = K.src('cloudfunctions/ai/index.js');
  K.ok('11', idx.indexOf("maxSteps: require('./route.js').stepsFor(q)") > 0 && idx.indexOf('maxSteps: 6, temperature: 0.5') < 0, '108 主问答 maxSteps 接上档位（源码核对）');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('快路径不算 direct', suite, [{ from: "if (fast) return 'direct';", to: '' }]);
  await K.rev('深问也给轻档', suite, [{ from: "if (SLOW.test(s) || MULTI_DOC.test(s) || cats(s).length >= 3) return 'deep';", to: '' }]);
  await K.rev('域不分', suite, [{ from: "if (c.indexOf('计划') >= 0) return '单据';", to: '' }]);
  await K.rev('子查询缺项也放行', suite, [{ from: "if (need.some(", to: "if (false && need.some(" }]);
  K.done('d3094');
})();
