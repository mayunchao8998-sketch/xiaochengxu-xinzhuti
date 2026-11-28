// -*- coding: utf-8 -*-
// 问499-E 11-03 反证钩子：子进程里读 cloudfunctions 指定文件时，把原文换成指定替换（-r 预加载；env MUT_FILE／MUT_FROM／MUT_TO）。只给 d5813 用。
'use strict';
const fs = require('fs'), orig = fs.readFileSync;
fs.readFileSync = function (f, o) {
  const r = orig.apply(this, arguments);
  if (typeof f === 'string' && process.env.MUT_FILE && f.endsWith(process.env.MUT_FILE) && o) {
    const s = String(r);
    if (s.indexOf(process.env.MUT_FROM) < 0) { process.stderr.write('MUT_ANCHOR_MISSING\n'); return r; }
    return s.split(process.env.MUT_FROM).join(process.env.MUT_TO || '');
  }
  return r;
};
