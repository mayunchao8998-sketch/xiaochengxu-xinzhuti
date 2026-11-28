// -*- coding: utf-8 -*-
// d3410 · 问088 L061 编号引文核对、L059 分块摘要数要回得到原文、L067 程序补定位。
const L = require('./lib_d313x');
L.mutate({
  quote_loose: ['cloudfunctions/ai/ragsrc.js', 'ok: sq(q).length > 0 && s.indexOf(sq(q)) >= 0', 'ok: true'],
  refs_loose: ['cloudfunctions/ai/ragsrc.js', 'return { refs: refs, bad: bad, naked: naked, ok: !bad.length && !naked };', 'return { refs: refs, bad: bad, naked: naked, ok: true };'],
  nb_off: ['cloudfunctions/ai/ragsrc.js', 'return numsOf(summary).filter(n => !have.has(n));', 'return [];'],
  map_default_on: ['cloudfunctions/ai/ragsrc.js', "process.env.AI_RAG_MAP !== '1' ||", 'false ||']
});
const R = require('../cloudfunctions/ai/ragsrc.js');
const src = '第一条 货款 1,234.5 元\n第二条 数量 12.480 吨';
const qv = R.quoteVerify(['货款 1,234.5 元', '数量 99 吨'], src);
L.ok(qv[0].ok && !qv[1].ok && qv[1].n === 2, '1 引文逐字在原文里才算，编的标红');
L.ok(R.refsCheck('货款见[1]。数量见[2]', 2).ok && !R.refsCheck('见[3]', 2).ok && !R.refsCheck('共 12 吨', 2).ok, '2 编号必须存在，带数的句子必须带编号');
L.ok(R.numbersBack('合计 1234.5 与 77', src).join() === '77', '3 摘要里原文没有的数被标出来（去千分位、归一小数）');
L.ok(R.chunkLines('aaaa\nbbbb\ncccc', 9).length === 2 && R.chunkLines('', 5).length === 0, '4 分块按行边界');
const lc = R.locateAll('共 12.48 吨，另 77 吨', [{ text: '数量 12.480 吨', ptr: R.pointer('doc', 'F', 1) }]);
L.ok(lc.located.length === 1 && lc.located[0].ptrs[0].i === 1 && lc.missing.join() === '77', '5 程序给每个数找出处行；找不到的单列，不让写稿的人编');
(async () => {
  delete process.env.AI_RAG_MAP;
  let n = 0;
  L.ok((await R.mapReduce({ text: 'a\n'.repeat(5000), ask: async () => { n++; return 'x'; } })) === null && n === 0, '6 默认关：不调模型');
  process.env.AI_RAG_MAP = '1';
  const r = await R.mapReduce({ text: ('行 12.480\n').repeat(1000), size: 3000, ask: async p => p.user.length > 0 ? '摘要 12.48 与 55' : '' });
  L.ok(r && r.calls >= 3 && r.notBack.join() === '55', '7 开了：调用次数＝块数＋1，摘要里的假数被标出');
  delete process.env.AI_RAG_MAP;
  L.done(__filename, { quote_loose: 1, refs_loose: 1, nb_off: 1, map_default_on: 1 });
})();
