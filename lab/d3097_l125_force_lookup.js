// d3097 · 2026-10-19 问088 L125：「刚才没调工具就答了，这一问必须先查」的强制重问，只用于明确要数的问题
//   讲概念（是什么意思、怎么算、怎么填）的问句，程序补查一次后不再强制模型再问一轮，省一次模型调用
const K = require('./d3090_common');
const { ok } = K;
const { S, as, seed, fake } = require('./d2050_common');
async function suite(rep) {
  const TG = K.load('cloudfunctions/ai/toolguard.js');
  const ai = K.load('cloudfunctions/ai/index.js', rep ? { replace: rep } : undefined);
  const yes = ['本月出了几车', '天津分公司业务乙最近发了哪几车，车号发我', '库存还剩多少', '甲客户欠款多少', '今天到货情况'];
  const no = ['今天到货是什么意思', '毛利怎么算', '出库单怎么填', '什么是先款后货', '你好'];
  ok('1', yes.every(q => TG.mustLookup(q)), 'L125-1 要数的问句都强制先查（' + yes.length + ' 句）');
  ok('2', no.every(q => !TG.mustLookup(q)), 'L125-2 讲概念、问做法、闲聊的不强制（' + no.length + ' 句）');
  // 强制先查这条路只在「模型自己选工具」的流程里发生：预取默认开（问321）时常问题由程序先取数，模型只成文一次——这是设计，不是退化（问495 Fable 裁），所以 3、4 钉在 AI_PREROUTE=0 上，预取另立 5
  const run = async (q, pre) => { const keep = process.env.AI_PREROUTE; if (pre) delete process.env.AI_PREROUTE; else process.env.AI_PREROUTE = '0'; try { seed(); const rec = {}; fake([{ say: '我不清楚。' }, { say: '我不清楚。' }, { say: '我不清楚。' }], rec); as('o-bT'); const r = await ai.main({ action: 'assistant', question: q, history: [] }); return { n: rec.n, d: (r && r.data) || {}, log: (S.ailogs || []).slice(-1)[0] || {} }; } finally { if (keep === undefined) delete process.env.AI_PREROUTE; else process.env.AI_PREROUTE = keep; } };
  const calls = async q => (await run(q, false)).n;
  ok('3', (await calls('本月出了几车')) === 3, 'L125-3 要数的问句：补查后模型仍不调工具，再强制一次（共 3 次模型调用）');
  ok('4', (await calls('今天到货是什么意思')) === 2, 'L125-4 概念问句：补查重答后不再强制（共 2 次模型调用）');
  const pr = await run('本月出了几车', true);
  ok('5', pr.n === 1 && /:pre$/.test(String(pr.log.routed || '')) && (pr.d.proc && (pr.d.proc.steps || []).some(x => x.model === '程序')) && JSON.stringify(pr.d.cells || []).indexOf('"v":"30.000"') >= 0 && JSON.stringify(pr.d.cells || []).indexOf('发货（吨）') >= 0, 'L125-5 预取默认开：取数由程序完成（routed 以 :pre 结尾、步骤记程序）、模型只成文 1 次、数据出现在最终回答的数格里（发货（吨）30.000；单一客户一车汇总不再出明细表，照现行输出重钉）（实际 ' + pr.n + ' 次，routed=' + pr.log.routed + '）');
}
(async () => {
  console.log('\n【d3097】L125 强制先查只用于明确要数的问题');
  await suite();
  console.log('\n── 撤修反证 ──');
  await K.rev('强制不收窄', suite, [{ from: ' && TG.mustLookup(q)) {   // 问088 L125', to: ') {   // 问088 L125' }]);
  await K.rev('预取关掉', suite, [{ from: "off: process.env.AI_PREROUTE === '0'", to: 'off: true' }]);
  K.done('d3097');
})();
