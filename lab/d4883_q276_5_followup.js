// -*- coding: utf-8 -*-
// d4883 · 问276-5：省略主语的追问（「那前天呢」）继承上一问的指标——进模型的问句要带上「到了几车」，不能只剩「那前天呢」。
// 判什么：①有上文时模型看到的最后一条用户问句含上一问的指标词（到了几车）和「前天」；②无上文时仍是原句（不乱接）；③「那李明辉呢」等换人追问不被接成时间句（不误改）。
// 反证：D4883_MUT=nocarry 把 index.js 里的 carry219.rewrite 调用撤成原句 → ①必红。
// 本机桩，不连线上、不调真模型。末行「共 N 项，通过 M，失败 K」。
const LD = require('./load');
const MUT = process.env.D4883_MUT || '';
if (MUT === 'nocarry') {
  const _l = LD.load;
  LD.load = (rel, o) => (/cloudfunctions\/ai\/index\.js$/.test(rel) ? _l(rel, { replace: [{ from: "require('./carry219.js').rewrite(String(e.question || '').trim().slice(0, 1000), e.history)", to: "String(e.question || '').trim().slice(0, 1000)" }] }) : _l(rel, o));
}
const { ai, as, seed, fake } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let seenQ = '';
async function q(text, history) {
  seed(() => {}); as('o-bT');
  fake([{ fn: p => { const us = p.messages.filter(m => m.role === 'user'); seenQ = String(us.length ? us[us.length - 1].content : ''); return { say: '好的。' }; } }], {});
  return await ai.main({ action: 'assistant', question: text, history: history || [] });
}
(async () => {
  const H = [{ role: 'user', content: '这两天到了几车' }, { role: 'assistant', content: '前天到 2 车。' }];
  await q('那前天呢', H);
  ok(/到了几车/.test(seenQ) && /前天/.test(seenQ), '①有上文：模型看到的问句带指标和前天（实得「' + seenQ.slice(0, 40) + '」）');
  await q('那前天呢', []);
  ok(!/到了几车/.test(seenQ), '②无上文：不乱接（实得「' + seenQ.slice(0, 30) + '」）');
  await q('那李明辉呢', [{ role: 'user', content: '这个月谁卖得最多' }, { role: 'assistant', content: '姚旭升。' }]);
  ok(!/前天|昨天/.test(seenQ), '③换人追问不被接成时间句（实得「' + seenQ.slice(0, 30) + '」）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
