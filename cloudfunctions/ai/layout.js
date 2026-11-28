// -*- coding: utf-8 -*-
// 问227 第 5 步：作答版式「先结论再依据」程序核。模型答里第一行是依据（根据／依据／据／按照…查到）、后面才有以「结论／总结／所以／因此／一句话」开头的一行时，
// 把结论行挪到最前，其余顺序不动；只挪行不改字、不动数字。没有这种结构就原样返回。
'use strict';
const BASIS = /^\s*(?:依据|根据|据|按照|按)[^\n]{0,}/;
const CONCL = /^\s*(?:结论|总结|总的来说|一句话|所以|因此)[：:，,]?/;
function conclusionFirst(text) {
  const t = String(text || '');
  const lines = t.split('\n');
  if (lines.length < 2) return { text: t, moved: false };
  const first = lines.findIndex(l => l.trim());
  if (first < 0 || !BASIS.test(lines[first]) || CONCL.test(lines[first])) return { text: t, moved: false };
  const ci = lines.findIndex((l, i) => i > first && CONCL.test(l));
  if (ci < 0) return { text: t, moved: false };
  const c = lines.splice(ci, 1)[0];
  lines.splice(first, 0, c);
  return { text: lines.join('\n'), moved: true };
}
// 问197 纠偏：只检不改——第一行是依据、结论行在后面，算违反「先结论再依据」，交回混元重写一次，程序不挪行
const violates = text => conclusionFirst(text).moved;
// 问394：混合问句（既问看得了的吨数、又问看不了的金额）里，首句只是拒答、带吨数的结论句在后面，算违反「先结论再依据」——交回混元重写，程序不再挪句
const REFUSE = /看不了|无权|没权限|不能看|不提供|不报/;
const TON = /\d[\d,]*(?:\.\d+)?\s*吨/;
function refuseFirst(text) {
  const ss = String(text || '').split(/(?<=[。；\n])/).map(x => x.trim()).filter(Boolean);
  if (ss.length < 2 || !REFUSE.test(ss[0]) || /\d/.test(ss[0])) return false;
  return ss.some((x, i) => i > 0 && TON.test(x) && !REFUSE.test(x) && !/下一步|^出处/.test(x));
}
// 问1004-136 第五轮：首句只是一个判断词（够／不够／可以／能…，去标点 ≤6 字、无数字），带数的内容在后面，算违反「首句是带数结论」——交回混元重写一次，程序不改句
function bareFirst(text) {
  const ss = String(text || '').split(/(?<=[。；\n])/).map(x => x.trim()).filter(Boolean);
  if (ss.length < 2) return '';
  const h = ss[0], core = h.replace(/[，,。；;：:！!？?\s]/g, '');
  if (!core || core.length > 6 || /\d/.test(h) || REFUSE.test(h) || /下一步|^出处|口径/.test(h)) return '';
  return ss.some((x, i) => i > 0 && /\d/.test(x) && !/下一步|^出处/.test(x)) ? h : '';
}
module.exports = { violates, refuseFirst, bareFirst };
