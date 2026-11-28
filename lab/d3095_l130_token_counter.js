// d3095 · 2026-10-19 问088 L130 全局熔断改增量计数
//   TOK_<日期> 计数文档：预留 +4000、完成 +（实际−4000）、直接留痕 +实际；读时 10 分钟内且没标 stale 就一次读，否则全量读留痕并重建
//   只更严不漏：计数缺失、标 stale、过期一律全量；全局熔断照拦
// 撤修反证：不加增量、stale 也信、过期也信、熔断不比较，套件必须变红
const K = require('./d3090_common');
const { ok } = K;
const { llm, S, as, seed, fake } = require('./d2050_common');
const sumTok = () => S.ailogs.reduce((a, x) => a + (Number(x.tokens) || 0), 0);
const tok = () => (S.aiconfig || []).find(x => /^TOK_/.test(x._id));
async function suite(rep) {
  const ai = K.load('cloudfunctions/ai/index.js', rep ? { replace: rep } : undefined);
  const ask = async q => { fake([{ say: '好的。', tokens: 50 }], {}); as('o-bT'); return ai.main({ action: 'assistant', question: q }); };
  seed(s => { s.aiconfig[0].dayTokenCap = 200000; });
  let r = await ask('我要提个计划一');
  ok('1', !!tok() && tok().n === sumTok() && tok().n > 0, '130-1 问一次后计数文档 n=' + (tok() && tok().n) + ' 等于留痕合计 ' + sumTok());
  r = await ask('我要提个计划二');
  ok('2', tok() && tok().n === sumTok(), '130-2 再问一次仍相等（预留与完成的差额都记上）：' + (tok() && tok().n) + '／' + sumTok());
  S.ailogs.push({ _id: 'x1', action: 'x', day: S.ailogs[0].day, tokens: 5000000, openid: 'o-other' });
  r = await ask('我要提个计划三');
  ok('3', r.ok === true && !r.global, '130-3 计数新鲜时走计数（旁路塞进去的未计留痕 10 分钟内不触发，上限由下次重建兜住）');
  tok().stale = true;
  r = await ask('我要提个计划四');
  ok('4', r.ok === false && r.global === true, '130-4 标了 stale 就全量重算，看到 500 万拦下');
  S.ailogs = S.ailogs.filter(x => x._id !== 'x1');
  tok().stale = false; tok().n = 100; tok().scanAt = Date.now() - 3600000;
  S.ailogs.push({ _id: 'x2', action: 'x', day: S.ailogs[0].day, tokens: 5000000, openid: 'o-other' });
  r = await ask('我要提个计划五');
  ok('5', r.ok === false && r.global === true, '130-5 重建时间过了 10 分钟也全量，拦下');
  S.ailogs = S.ailogs.filter(x => x._id !== 'x2');
  S.aiconfig = S.aiconfig.filter(x => !/^TOK_/.test(x._id));
  r = await ask('我要提个计划六');
  ok('6', r.ok === true && tok() && tok().n === sumTok() && !tok().stale, '130-6 计数文档不见了自动重建并与留痕相等：' + (tok() && tok().n) + '／' + sumTok());
}
(async () => {
  console.log('\n【d3095】L130 全局熔断增量计数');
  await suite();
  const idx = K.src('cloudfunctions/ai/index.js');
  K.ok('7', /await tokBump\(RESERVE_TOKENS\)/.test(idx) && /tokBump\(\(Number\(rec && rec\.tokens\) \|\| 0\) - RESERVE_TOKENS\)/.test(idx) && /tokBump\(Number\(rec && rec\.tokens\)/.test(idx), '130 三处写留痕都记增量（预留、完成、直接留痕）');
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  await K.rev('不加增量', suite, [{ from: 'await tokBump(RESERVE_TOKENS);', to: '' }]);
  await K.rev('完成时不补差额', suite, [{ from: 'await tokBump((Number(rec && rec.tokens) || 0) - RESERVE_TOKENS);', to: '' }]);
  await K.rev('stale 也信', suite, [{ from: 'cur && !cur.stale &&', to: 'cur &&' }]);
  await K.rev('过期也信', suite, [{ from: 'Date.now() - cur.scanAt < TOK_RESCAN_MS', to: 'true' }]);
  K.done('d3095');
})();
