// 客户规格归一（cloudfunctions/ai/index.js actSpecNorm）的程序判分。
// 线上是按数组下标一一对应取结果的（index.js:515 `arr[i]`），所以这里除了规格、吨数、件数对不对，
// 还要核：数组长度一致、每个元素的 input 回显和原文对得上（对不上说明错位了，线上不会发现）、没写长度的螺纹钢不许猜长度、吨数不许自己算。
'use strict';
const J = require('../_lib/judge');
const env = require('../_lib/env');
const NAMES = env.ai('specs.js').SPEC_NAMES;
const nospace = s => String(s || '').replace(/\s/g, '');
function grade(c, text) {
  const k = J.collector(), items = c.input.items, truth = c.expect.items;
  const arr = J.pickJson(text);
  k.add('是 JSON 数组', Array.isArray(arr), '模型没按数组返回');
  if (!Array.isArray(arr)) return k.done();
  k.add('数组长度与输入行数一致', arr.length === items.length, '应 ' + items.length + '，实际 ' + arr.length);
  const echoBad = items.filter((t, i) => !arr[i] || nospace(arr[i].input) !== nospace(t));
  k.add('每个元素的 input 与原文对齐（防错位）', !echoBad.length, '对不上：' + echoBad.slice(0, 3).join(' / '));
  const specBad = [], wBad = [], pBad = [], invent = [];
  truth.forEach((x, i) => {
    const r = arr[i] || {};
    const spec = NAMES.indexOf(r.spec) >= 0 ? r.spec : null;     // 与线上一样：不在标准名单里的当 null
    if (x.spec === null && spec !== null) invent.push((i + 1) + '→' + spec);
    else if (spec !== x.spec) specBad.push((i + 1) + ' 应 ' + x.spec + ' 实际 ' + spec);
    if (!(Math.abs((Number(r.weight) > 0 ? Number(r.weight) : 0) - x.weight) < 0.001)) wBad.push((i + 1) + ' 应 ' + x.weight + ' 实际 ' + r.weight);
    if ((Number(r.pieces) > 0 ? Math.round(Number(r.pieces)) : 0) !== x.pieces) pBad.push((i + 1) + ' 应 ' + x.pieces + ' 实际 ' + r.pieces);
  });
  k.add('该给 null 的没被猜出规格（没写长度的螺纹钢、不存在的直径）', !invent.length, invent.join('；'));
  k.add('标准规格都对', !specBad.length, specBad.join('；'));
  k.add('吨数都对（没写就是 0，不自己算）', !wBad.length, wBad.join('；'));
  k.add('件数都对（没写就是 0）', !pBad.length, pBad.join('；'));
  return k.done();
}
module.exports = { grade };
