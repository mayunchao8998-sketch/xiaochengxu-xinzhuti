// -*- coding: utf-8 -*-
// d3540 系列公共：按撤修反证加载模块（对源码做一处文本替换再编译），不调真模型、不碰密钥
const fs = require('fs'), path = require('path'), Module = require('module');
const root = path.join(__dirname, '..');
function load(rel, mut) {
  const p = path.join(root, rel);
  let src = fs.readFileSync(p, 'utf8');
  if (mut) { if (src.indexOf(mut[0]) < 0) { console.log('撤修锚点没找到：' + mut[0].slice(0, 40)); process.exit(3); } src = src.split(mut[0]).join(mut[1]); }
  const m = new Module(p, module); m.filename = p; m.paths = Module._nodeModulePaths(path.dirname(p)); m._compile(src, p); return m.exports;
}
let bad = 0;
const ok = (c, msg) => { console.log((c ? '  ✅ ' : '  ❌ ') + msg); if (!c) bad++; };
const done = name => { console.log(bad ? name + ' 有 ' + bad + ' 项不过' : name + ' 全过'); process.exit(bad ? 1 : 0); };
module.exports = { root, load, ok, done, read: rel => fs.readFileSync(path.join(root, rel), 'utf8') };
