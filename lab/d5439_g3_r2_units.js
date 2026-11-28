// -*- coding: utf-8 -*-
// 问395 第二轮 G3：数格单位写进标签（binder 张；climit 头部沿用 P27：标题写一次万元，不改），数值旁不再有行内单位（静态针脚）
// 用法：node lab/d5439_g3_r2_units.js   跑全部针脚，再逐条反证（改回→必须红）
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const FILES = { bw: 'miniprogram/pages/binder/index.wxml', bs: 'miniprogram/pages/binder/index.wxss',  };
const rd = function () { const o = {}; Object.keys(FILES).forEach(function (k) { o[k] = fs.readFileSync(path.join(R, FILES[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2] + ';'; return all; };
const PINS = [
  ['binder 数格：张写进标签，数值旁无行内单位', function (f) { return /class="hz"/.test(f.bw) || !/总数（张）/.test(f.bw) || !/已齐（张）/.test(f.bw) || !/缺照（张）/.test(f.bw) || !/提货单（张）/.test(f.bw) || !/已传盖章（张）/.test(f.bw) ? '单位未进标签' : ''; }],
  ['binder：不再留 .hz 行内单位样式', function (f) { return /\.hz\{/.test(f.bs) ? '残留 .hz' : ''; }],
];
const BUGS = [
  [0, function (f) { f.bw = f.bw.replace('已齐（张）', '已齐'); }],
  [0, function (f) { f.bw = f.bw.replace('提货单（张）', '提货单<text class="hz">张</text>'); }],
  [1, function (f) { f.bs += '\n.hz{ font-size:24rpx; }'; }],
];
const run = function (f) { const red = []; PINS.forEach(function (p, i) { const r = p[1](f); if (r) red.push(i + ' ' + p[0] + '：' + r); }); return red; };
let bad = 0;
const red0 = run(rd());
if (red0.length) { red0.forEach(function (x) { console.log('红 ' + x); }); bad++; }
BUGS.forEach(function (b, i) { const f = rd(); const before = JSON.stringify(f); b[1](f); if (JSON.stringify(f) === before) { console.log('反证 ' + i + ' 没改动到（锚点失效）'); bad++; return; } const r = run(f).filter(function (x) { return x.indexOf(b[0] + ' ') === 0; }); if (!r.length) { console.log('反证 ' + i + ' 未让针 ' + b[0] + ' 变红'); bad++; } });
if (bad) { console.log('d5439_g3_r2_units 红：' + bad + ' 处'); process.exit(1); }
console.log('d5439_g3_r2_units 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
