// -*- coding: utf-8 -*-
// 问197 纠偏（11-01 审核）：回答违反原则时，不由程序替模型改句子，而是把「违反的原则＋原答」递回混元重写一次（问313 补充第 1 条）；
// 重写后还违反，就出一行失败，不硬塞程序拼的句子。程序硬拦越权、编数的闸（fabgate、claimcheck、核数）不在这里，照旧。
// 这里只收「检」：口径库说反、先依据后结论、超长、没取到数下盈亏结论、首句没写明口径。
'use strict';
const POLICY = require('./policy.js');
const LAYOUT = require('./layout.js');
const LENCAP = require('./lencap.js');
const NC = require('./nocall.js');

// o：{ src, me, q, outs, looked, cap, extra（程序事后补的字数）, lead（要求回答里写明的口径短语数组，缺一就算违反）}
function violations(text, o) {
  const t = String(text == null ? '' : text), v = [];
  if (!t) return v;
  POLICY.detect(t, o.src, { arBook: o.arBook, book: o.book }).forEach(h => v.push({ kind: 'policy', say: '「' + h.sentence + '」把固定口径说反了。正确口径：' + h.right }));
  if (LAYOUT.violates(t)) v.push({ kind: 'layout', say: '第一行是依据、结论在后面。先写结论，再写依据。' });
  if (LAYOUT.refuseFirst(t)) v.push({ kind: 'layout', say: '第一句只是拒答，带吨数的结论在后面。先写看得了的吨数，再用一句话说明另一项看不了。' });
  const bf = o.program ? '' : LAYOUT.bareFirst(t);
  if (bf) v.push({ kind: 'firstnum', say: '第一句只有「' + bf.replace(/[。；\n]$/, '') + '」，没带数。第一句直接写出结论和对应的数，后面的内容照旧。' });
  const cap = o.program ? 0 : LENCAP.overCap(t, o.me, { looked: o.looked, cap: o.cap });   // 问666：程序拼的骨架答不查字数封顶（重写只会让模型顶掉程序成品句）
  if (cap) {   // 程序事后还会补口径句和「下一步」行（o.extra 字），模型压到上限刚好会被补长再超；告诉模型把这部分预留出来（检的上限不变）
    const PF = require('./postfix.js');
    const keep = PF.hasNextStep(t) ? PF.nextStepFor(o.q, o.me && o.me.role).length + 1 : 0;   // 回答里已带「下一步」行：重写后程序还会再补一行，这部分也要预留
    const want = Math.max(40, cap - Math.max(0, Math.min(Math.max(Number(o.extra) || 0, keep), Math.floor(cap / 2))));
    v.push({ kind: 'lencap', say: '回答 ' + LENCAP.visibleLen(t) + ' 字，超过这个岗位的上限 ' + cap + ' 字。压短到 ' + want + ' 字内（程序还会在后面补口径句和下一步），只留结论和必要的数，不要改数。' });
  }
  if (NC.noData(o.outs)) { const pc = NC.pnlClaims(t); if (pc.length) v.push({ kind: 'pnl', say: '这次没有取到数，不能下赚亏、够不够、该不该卖的结论：' + pc.map(x => '「' + x + '」').join('') + '。改成只说没取到数。' }); }
  (o.lead || []).forEach(p => { if (p && t.indexOf(p) < 0) v.push({ kind: 'lead', say: '第一句要写明口径：「' + p + '」。' }); });
  return v;
}
// 递回混元的说明：违反了哪条原则、原答是什么、只许改这些、数照工具结果
function note(v, text) {
  return '\n\n【上一版回答违反了下面的原则，请只改这些问题重写一次；数字只用工具结果里的，不加不减，其余照旧】\n' +
    v.map((x, i) => (i + 1) + '. ' + x.say).join('\n') + '\n【上一版回答】\n' + String(text || '');
}
// 问657：重写没拿到回复时，哪些违反可以沿用成稿——只有篇幅、版式、首句口径这类软项；口径说反（policy）、没取数下盈亏结论（pnl）一律不可
const SOFT = ['lencap', 'layout', 'lead', 'firstnum'];
const keepable = v => Array.isArray(v) && v.length > 0 && v.every(x => SOFT.indexOf(x.kind) >= 0);
// 沿用成稿时补上口径：缺的首句口径短语以一行「口径：…」补在末尾（内容来自程序，不是模型新写的数）
function keepNote(text, v, lead) {
  const miss = (lead || []).filter(p => p && String(text).indexOf(p) < 0);
  return miss.length && v.some(x => x.kind === 'lead') ? String(text).replace(/\s+$/, '') + '\n口径：' + miss.join('；') : String(text);
}
const FAIL_LINE = '这条回答没有通过校对，我先不报，请换个问法再问一次。';
module.exports = { violations, note, FAIL_LINE, SOFT, keepable, keepNote };
