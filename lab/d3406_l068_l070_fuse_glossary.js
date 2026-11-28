// -*- coding: utf-8 -*-
// d3406 · 问088 L068 排名融合去重、L070 术语表归一。
const L = require('./lib_d313x');
L.mutate({
  no_dedupe: ['cloudfunctions/ai/ragsrc.js', "sc[id] = (sc[id] || 0) + 1 / (k0 + r + 1);", "sc[id + '#' + Math.random()] = 1 / (k0 + r + 1);"],
  glossary_off: ['cloudfunctions/ai/ragsrc.js', "t = t.replace(new RegExp('(?<![A-Z0-9])(?:' + alt + ')(?![A-Z0-9])', 'g'), ' ' + nfkc(k) + ' ');", ''],
  no_guard: ['cloudfunctions/ai/ragsrc.js', "'(?<![A-Z0-9])(?:'", "'(?:'"]
});
const R = require('../cloudfunctions/ai/ragsrc.js');
const f = R.fuse([['a', 'b', 'c'], ['b', 'a', 'd']]);
L.ok(f.length === 4 && new Set(f).size === 4, '1 两通道都命中的条目只出现一次');
L.ok(f[0] === 'a' || f[0] === 'b', '2 两路都靠前的排在最前');
L.ok(R.fuse([[], []]).length === 0, '3 都没有＝空');
L.ok(R.exactTokens('厂内 400E 价差').indexOf('HRB400E') >= 0 && R.exactTokens('HRB400E').indexOf('HRB400E') >= 0, '4 「厂内 400E」与「HRB400E」归一到同一个词');
L.ok(R.norm('HRB400E').trim() === 'HRB400E', '5 别名不吃进完整规格（不得变成 HRBHRB400E）');
L.ok(R.exactTokens('价差 103').indexOf('价差103') >= 0 && R.exactTokens('价差是103').indexOf('价差103') >= 0, '6 价差 103 各种写法归一');
L.ok(R.exactTokens('晋B12345 与 SJTH-202610-001').length >= 2, '7 车牌、单号走精确词通道');
L.done(__filename, { no_dedupe: 1, glossary_off: 1, no_guard: 1 });
