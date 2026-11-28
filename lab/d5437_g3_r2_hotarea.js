// -*- coding: utf-8 -*-
// 问395 第二轮 G3：热区 88rpx、无绑定可点样式更名、装饰箭头（静态针脚）
// 用法：node lab/d5437_g3_r2_hotarea.js   跑全部针脚，再逐条反证（改回→必须红）
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const FILES = { app: 'miniprogram/app.wxss', pg: 'miniprogram/pages/add-tool/pg-plan/index.wxss', pl: 'miniprogram/pages/plan/index.wxss' };
const rd = function () { const o = {}; Object.keys(FILES).forEach(function (k) { o[k] = fs.readFileSync(path.join(R, FILES[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2] + ';'; return all; };
const PINS = [
  ['热区：v7 输入框四处自身高 88rpx（用负边距保版面）', function (f) { const sels = ['.page.v7 .field.fplate.fp-half .v.input', '.page.v7 .field.fplate .v.input', '.page.v7 .item .f-wt .v.input', '.page.v7 .prmk .v.input']; const bad = sels.filter(function (s) { return !/(^|;)\s*height:\s*88rpx/.test(rule(f.app, s)); }); return bad.length ? bad.join('、') : ''; }],
  ['热区：plan 页（G4 改）与 add-tool/pg-plan 生成物都带 pfixw／cbin／numin 88rpx，且两份一致', function (f) { const ok = function (t) { return /input\.pfixw\{\s*height:\s*88rpx/.test(t) && /\n\.cbin\{[^}]*\n\s*height:\s*88rpx/.test(t) && /\n\.numin\{\s*width:100%;\s*height:\s*88rpx/.test(t); }; return ok(f.pl) && ok(f.pg) ? '' : 'plan 或 pg-plan 缺 88rpx（改了 plan 须重跑 pgmod）'; }]
];
const BUGS = [
  [0, function (f) { f.app = f.app.replace('.page.v7 .item .f-wt .v.input{height:88rpx', '.page.v7 .item .f-wt .v.input{height:48rpx'); }],
  [0, function (f) { f.app = f.app.replace('.page.v7 .prmk .v.input{height:88rpx', '.page.v7 .prmk .v.input{height:84rpx'); }],
  [1, function (f) { f.pg = f.pg.replace('.numin{ width:100%; height:88rpx;', '.numin{ width:100%; height:48rpx;'); }],
  [1, function (f) { f.pl = f.pl.replace('input.pfixw{ height:88rpx;', 'input.pfixw{ height:48rpx;'); }]
];
const run = function (f) { const red = []; PINS.forEach(function (p, i) { const r = p[1](f); if (r) red.push(i + ' ' + p[0] + '：' + r); }); return red; };
let bad = 0;
const red0 = run(rd());
if (red0.length) { red0.forEach(function (x) { console.log('红 ' + x); }); bad++; }
BUGS.forEach(function (b, i) { const f = rd(); const before = JSON.stringify(f); b[1](f); if (JSON.stringify(f) === before) { console.log('反证 ' + i + ' 没改动到（锚点失效）'); bad++; return; } const r = run(f).filter(function (x) { return x.indexOf(b[0] + ' ') === 0; }); if (!r.length) { console.log('反证 ' + i + ' 未让针 ' + b[0] + ' 变红'); bad++; } });
if (bad) { console.log('d5437_g3_r2_hotarea 红：' + bad + ' 处'); process.exit(1); }
console.log('d5437_g3_r2_hotarea 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
