// -*- coding: utf-8 -*-
// 问395 第二轮 G3：逐帧渲染重核发现的缺陷（fixes 时间与规格粘连、saleinvoice 价税合计缩进）（静态针脚）
// 用法：node lab/d5438_g3_r2_render.js   跑全部针脚，再逐条反证（改回→必须红）
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const FILES = { sw: 'miniprogram/pages/saleinvoice/index.wxss' };
const rd = function () { const o = {}; Object.keys(FILES).forEach(function (k) { o[k] = fs.readFileSync(path.join(R, FILES[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2] + ';'; return all; };
const PINS = [
  ['saleinvoice：价税合计大数与上方标签左对齐（.tbig.ocf 用负左边距抵消内边距）', function (f) { return /\.tbig\.ocf\{[^}]*margin-left:\s*-24rpx/.test(f.sw) ? '' : '价税合计缩进未抵消'; }]
];
const BUGS = [
  [0, function (f) { f.sw = f.sw.replace('.tbig.ocf{padding:0 24rpx;margin-left:-24rpx;', '.tbig.ocf{padding:0 24rpx;'); }]
];
const run = function (f) { const red = []; PINS.forEach(function (p, i) { const r = p[1](f); if (r) red.push(i + ' ' + p[0] + '：' + r); }); return red; };
let bad = 0;
const red0 = run(rd());
if (red0.length) { red0.forEach(function (x) { console.log('红 ' + x); }); bad++; }
BUGS.forEach(function (b, i) { const f = rd(); const before = JSON.stringify(f); b[1](f); if (JSON.stringify(f) === before) { console.log('反证 ' + i + ' 没改动到（锚点失效）'); bad++; return; } const r = run(f).filter(function (x) { return x.indexOf(b[0] + ' ') === 0; }); if (!r.length) { console.log('反证 ' + i + ' 未让针 ' + b[0] + ' 变红'); bad++; } });
if (bad) { console.log('d5438_g3_r2_render 红：' + bad + ' 处'); process.exit(1); }
console.log('d5438_g3_r2_render 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
