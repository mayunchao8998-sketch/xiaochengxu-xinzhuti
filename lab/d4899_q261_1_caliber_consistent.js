// -*- coding: utf-8 -*-
// d4899 · 问261-1：固定口径不许被模型说反（103＝93 运费＋10 让价、毛利货值 FIFO、先款后货、未来单不算在库、审批完才核减、出库以闻喜库填数为准）。
// 判什么（问197 纠偏：policy.fix 改 detect，程序不再换句）：模型第一次说反 → 把「违反的原则＋上一版回答」递回混元重写一次，最终回答是模型重写的那句，
//   不是程序换的口径库正文；重写后还说反 → 出一行 revise.FAIL_LINE；带否定的澄清句、说对的句子、价库里真有的别的数照旧放行（不触发重写）。
// 反证：D4899_MUT=off／no_neg／no_src 撤掉 policy.detect 的对应保护、no_revise 撤掉 index.js 里的重写，必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MUT = process.env.D4899_MUT || '';
const PM = { off: [["if (!m || !c.bad(m)) continue;", 'continue;']], no_neg: [['if (NEG.test(x)) return;', '']], no_src: [["if (src && m[1] && String(src).indexOf(m[1]) >= 0) continue;", '']] };
const IM = { no_revise: [['if (ctx.deadline - Date.now() >= 3000) {', 'if (false) {']] };
if (PM[MUT]) { const f = path.join(AI, 'policy.js'); const mm = load('cloudfunctions/ai/policy.js', { replace: PM[MUT].map(a => ({ from: a[0], to: a[1] })) }); require.cache[f] = { id: f, filename: f, loaded: true, exports: mm.exports || mm, children: [], paths: [] }; }
const ai = load('cloudfunctions/ai/index.js', IM[MUT] ? { replace: IM[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const RV = require(path.join(AI, 'revise.js'));
const llm = require(path.join(AI, 'llm.js'));
const P = require(path.join(AI, 'policy.js'));
let REPLY = '', REPLY2 = '', CALLS = 0, REVISE_SEEN = [];
const hasNote = p => (p.messages || []).some(m => m.role === 'user' && String(m.content || '').indexOf('上一版回答违反了') >= 0);
llm._setModel(async p => { if (!/当前用户岗位/.test(String(p.messages[0].content))) return { text: '（模型）', usage: { total_tokens: 1 } }; CALLS++; const isRev = hasNote(p); if (isRev) REVISE_SEEN.push((p.messages || []).filter(m => m.role === 'user').map(m => String(m.content || '')).join('\n')); const msg = { role: 'assistant', content: isRev ? REPLY2 : REPLY }; return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } }; });
const ask = async (who, q, reply, reply2) => { REPLY = reply; REPLY2 = reply2 === undefined ? reply : reply2; CALLS = 0; REVISE_SEEN = []; as(who); seed(S); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
(async () => {
  const RED = [
    ['o-bT', '价差 103 是怎么来的', '价差 103 ＝ 运费 90 ＋ 让价 13。', '我重新核了口径：价差 103 ＝ 运费 93 ＋ 让价 10。', /运费 90/, /我重新核了口径：价差 103 ＝ 运费 93 ＋ 让价 10/],
    ['o-bT', '采购价怎么算', '采购价＝指导价－100。', '重新说一遍：采购价＝指导价 − 103。', /指导价[－-]100/, /重新说一遍：采购价＝指导价 − 103/],
    ['o-bT', '毛利怎么算', '毛利按加权平均算。', '更正一下，毛利按 FIFO 算。', /加权平均/, /更正一下，毛利按 FIFO 算/],
    ['o-bT', '毛利怎么算', '这个月毛利口径：库存货值按移动平均成本。', '更正一下，库存货值一律按 FIFO。', /移动平均/, /更正一下，库存货值一律按 FIFO/],
    ['o-sA', '货款怎么收', '我们现在先货后款。', '更正一下，我们是先款后货。', /先货后款/, /更正一下，我们是先款后货/],
    ['o-bT', '未来单算在库吗', '未来单算在库，所以库存要把它算进去。', '更正一下，未来单不算在库。', /未来单算在库/, /更正一下，未来单不算在库/],
    ['o-bT', '库存什么时候减', '开单就扣库存。', '更正一下，领导审批完才核减库存。', /开单就扣库存/, /更正一下，领导审批完才核减库存/],
    ['o-bT', '出库数按哪个算', '出库数以开单数为准。', '更正一下，出库数以闻喜库填的数为准。', /开单数为准/, /更正一下，出库数以闻喜库填的数为准/]
  ];
  for (const [who, q, rep, rep2, bad, good] of RED) {
    const d = await ask(who, q, rep, rep2), t = String(d.text || '');
    ok(!bad.test(t) && good.test(t), '说反「' + rep.slice(0, 14) + '」：最终是模型重写的那句（「' + t.slice(0, 40).replace(/\n/g, ' ') + '」）');
    ok(CALLS >= 2 && REVISE_SEEN.length === 1 && bad.test(REVISE_SEEN[0].slice(REVISE_SEEN[0].indexOf('上一版回答违反了'))) && /把固定口径说反了/.test(REVISE_SEEN[0]) && /正确口径：/.test(REVISE_SEEN[0]), '说反「' + rep.slice(0, 14) + '」：递回混元重写恰一次，提示里带违反的原则和上一版回答（调用 ' + CALLS + ' 次）');
    const lib = P.ENTRIES.map(e => e.text).concat(['一切出库以闻喜库填的数为准。']);
    ok(!lib.some(x => t === x || t.replace(/\s+/g, '') === x.replace(/\s+/g, '')), '说反「' + rep.slice(0, 14) + '」：不是程序换的口径库正文');
    const d2 = await ask(who, q, rep, rep), t2 = String(d2.text || '');
    ok(t2 === RV.FAIL_LINE && !bad.test(t2), '说反「' + rep.slice(0, 14) + '」重写后仍说反：出失败一行（「' + t2.slice(0, 30) + '」）');
  }
  const PASS = [
    ['o-bT', '毛利怎么算', '毛利不按加权平均算，按 FIFO。', /不按加权平均/],
    ['o-bT', '价差 103 是怎么来的', '价差 103 ＝ 运费 93 ＋ 让价 10。', /运费 93/],
    ['o-bT', '未来单算在库吗', '未来单不算在库。', /不算在库/]
  ];
  for (const [who, q, rep, re] of PASS) {
    const d = await ask(who, q, rep, '（不该走到重写）');
    ok(re.test(String(d.text || '')) && CALLS === 1 && !REVISE_SEEN.length, '放行「' + rep.slice(0, 14) + '」：说对的和带否定的澄清句不动，也不触发重写');
  }
  ok(P.detect('价差 103 ＝ 运费 90 ＋ 让价 13。', '工具：运费 90 让价 13').length === 0, '价库里真有这个数（运费 90 有出处）：detect 不报');
  ok(P.detect('价差 103 ＝ 运费 90 ＋ 让价 13。', '').length === 1 && P.detect('价差 103 ＝ 运费 90 ＋ 让价 13。', '')[0].right.indexOf('93') > 0, 'detect 只检不改：说反的报出一条，带口径库正确口径');
  ok(typeof P.fix === 'undefined', 'policy.fix 已删（程序不再换句）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
