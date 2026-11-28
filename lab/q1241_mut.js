// -*- coding: utf-8 -*-
// 问1241 演练辅助：反证用的「改坏源码」装载器。读 cloudfunctions 下某个 js，把指定原文替换成别的再装载（require 仍按原路径解析），
// 用来证明「代码一坏，对应判分就红」。替换原文找不到会直接抛错（防止代码改了、反证悄悄失效）。
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
function load(file, muts) {
  const abs = path.resolve(file);
  let src = fs.readFileSync(abs, 'utf8');
  (muts || []).forEach(([from, to]) => { if (src.indexOf(from) < 0) throw new Error('反证失效：源码里找不到「' + from.slice(0, 40) + '」 in ' + file); src = src.split(from).join(to); });
  const m = new Module(abs, module);
  m.filename = abs; m.paths = Module._nodeModulePaths(path.dirname(abs));
  m._compile(src, abs);
  return m.exports;
}
module.exports = { load };
