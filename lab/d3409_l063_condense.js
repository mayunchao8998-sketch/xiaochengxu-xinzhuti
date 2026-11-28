// -*- coding: utf-8 -*-
// d3409 · 问088 L063 先抽原行再答：AI_RAG_ROWS=1 才开（多一次模型调用），程序核对抽的行真在文件里，失败退回整份原文。
const L = require('./lib_d313x');
L.mutate({
  no_verify: ['cloudfunctions/ai/ragsrc.js', "sq(src.text).indexOf(t) >= 0 && !seen.has(n)", '!seen.has(n)'],
  page_drop: ['cloudfunctions/ai/ragsrc.js', 'keepN.has(x.n) || PAGE_MARK.test(x.text)', 'keepN.has(x.n)'],
  default_on: ['cloudfunctions/ai/ragsrc.js', "process.env.AI_RAG_ROWS !== '1' ||", 'false ||'],
  idx_hook: ['cloudfunctions/ai/index.js', ".condense({", ".noop({"]
});
const R = require('../cloudfunctions/ai/ragsrc.js');
const rows = []; for (let i = 1; i <= 80; i++) rows.push(i === 1 ? '【第 1 页】' : '第' + i + '行 数量 ' + i + '.000');
const text = rows.join('\n');
(async () => {
  delete process.env.AI_RAG_ROWS;
  let called = 0;
  L.ok((await R.condense({ q: '问', text, ask: async () => { called++; return '{}'; } })) === null && called === 0, '1 默认关：不调模型，返回 null');
  process.env.AI_RAG_ROWS = '1';
  const ask = async () => JSON.stringify({ rows: [{ n: 5, text: '第5行 数量 5.000' }, { n: 6, text: '编造的第6行' }, { n: 999, text: 'x' }] });
  const r = await R.condense({ q: '第5行', text, name: 'a.txt', ask });
  L.ok(r && r.kept.length === 1 && r.kept[0].n === 5, '2 编造的行、越界的行被程序丢掉，只留原文里确有的行');
  L.ok(r.text.indexOf('5｜第5行 数量 5.000') >= 0 && r.text.indexOf('【第 1 页】') >= 0 && r.text.indexOf('编造') < 0, '3 页码标记行一律保留，编造行不进');
  L.ok((await R.condense({ q: '问', text, ask: async () => { throw new Error('x'); } })) === null && (await R.condense({ q: '问', text, ask: async () => '{"rows":[]}' })) === null, '4 抽取失败或抽空＝null，调用方用整份原文');
  L.ok((await R.condense({ q: '问', text: rows.slice(0, 10).join('\n'), ask })) === null, '5 资料不够长不抽');
  delete process.env.AI_RAG_ROWS;
  L.ok(/ragsrc\.js'\)\.condense\(\{/.test(L.src('cloudfunctions/ai/index.js')), '6 index.js 挂着 condense 入口');
  L.done(__filename, { no_verify: 1, page_drop: 1, default_on: 1, idx_hook: 1 });
})();
