// -*- coding: utf-8 -*-
// d4089 问205-33 撤修反证：同一段断言，修后绿／撤修红／修前红（BASE 5a9d183d）
const { execSync } = require('child_process');
const { ok, rd, done, ROOT } = require('./_f1x');
const BASE = '5a9d183d', F = 'miniprogram/pages/aiask/index.wxss';
const cur = rd(F);
const base = execSync('git show ' + BASE + ':' + F, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28 });
const i = cur.indexOf('问205-33 · 问168-2');
const blkOf = t => { const k = t.indexOf('问205-33 · 问168-2'); return k < 0 ? '' : t.slice(k); };
const preds = {
  '数格不划线': t => /\.grid\.fin \.gc\{[^}]*border-right:none/.test(blkOf(t)),
  '末列右对齐': t => blkOf(t).indexOf('.gc:last-child{ align-items:flex-end; text-align:right; }') >= 0,
  '数格标签单行': t => blkOf(t).indexOf('white-space:nowrap; line-height:32rpx;') >= 0,
  '操作行间距 32': t => blkOf(t).indexOf('.page.v8 .acts{ gap:32rpx; }') >= 0,
  '组距 40': t => blkOf(t).indexOf('.page.v8 .tcg{ margin-top:40rpx; }') >= 0,
  '正文行高 48': t => blkOf(t).indexOf('line-height:48rpx; }') >= 0,
};
ok(i > 0, '修后文本含问205-33 块');
Object.keys(preds).forEach(n => {
  const p = preds[n];
  const undo = i > 0 ? cur.slice(0, i) : cur; // 撤修＝整块撤回
  ok(p(cur), n + '：修后绿');
  ok(!p(undo), n + '：撤修红（反证）');
  ok(!p(base), n + '：修前红（' + BASE + ' 原文）');
});
done('d4089');
