'use strict';
// -*- coding: utf-8 -*-
// d7374／d7375 共用（不单独跑）：真 jszip 加载。load.js 把 jszip 换成空桩，凡走 zip 的结论都不作数；
//   这里取真包：环境变量 JSZIP_DIR（装有 jszip 的 node_modules 目录）、lab/node_modules、cloudfunctions/export/node_modules。找不到就红，不许跳过。
//   找到后把目录并进 NODE_PATH，让云函数里 require('jszip') 也落到真包（而不是空桩）。
const path = require('path'), Module = require('module');
function realJSZip() {
  const roots = [path.join(__dirname, 'node_modules'), path.join(__dirname, '..', 'cloudfunctions', 'export', 'node_modules')];
  if (process.env.JSZIP_DIR) roots.unshift(process.env.JSZIP_DIR);
  for (const r of roots) {
    try {
      const z = require(path.join(r, 'jszip'));
      if (z && typeof z.loadAsync === 'function') {
        process.env.NODE_PATH = r + (process.env.NODE_PATH ? path.delimiter + process.env.NODE_PATH : ''); Module._initPaths();
        return z;
      }
    } catch (e) { /* 下一个 */ }
  }
  return null;
}
module.exports = { realJSZip };
