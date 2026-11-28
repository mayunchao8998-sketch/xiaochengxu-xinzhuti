// -*- coding: utf-8 -*-
// d3407 · 问088 L069 召回评测、L071 取多少块扫描：地板 0.85 只升不降；负例必须空。
const L = require('./lib_d313x');
L.mutate({
  cov_fix_off: ['cloudfunctions/ai/ragsrc.js', 'new Set(qt.filter(t => index.df[t]))', 'new Set(qt)'],
  floor_neg: ['lab/aieval/retrieval.js', 'const NEG = [', 'const NEG = [{ q: \'事后能不能改单\', role: \'boss\' },']
});
require('./load');
const E = require('./aieval/retrieval.js'), fs = require('fs');
const r = E.run();
L.ok(r.ok && r.curve[3] >= 0.85, '1 k=3 召回不低于地板 0.85：' + JSON.stringify(r.curve));
L.ok(r.curve[10] >= r.curve[3] && r.curve[5] >= r.curve[2], '2 取得更多块召回不会更低');
L.ok(r.negBad.length === 0, '3 库里没有的问法全返回空');
const fl = JSON.parse(fs.readFileSync(E.FLOOR_FILE, 'utf8'));
L.ok(fl.recall3 >= 0.85, '4 地板文件不得低于 0.85（只升不降）');
L.ok(E.CASES.length >= 9 && E.NEG.length >= 2, '5 题目数不得少于当前');
L.done(__filename, { cov_fix_off: 1, floor_neg: 1 });
