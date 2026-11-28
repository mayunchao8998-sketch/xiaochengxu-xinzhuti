// -*- coding: utf-8 -*-
// 问395 第二轮 G3：作图核2 导入数格不拆数、作图核6 深色钮字色、385-14 页边（静态针脚）
// 用法：node lab/d5435_g3_r2_layout.js   跑全部针脚，再逐条反证（改回→必须红）
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const FILES = { im: 'miniprogram/pages/import/index.wxss', imx: 'miniprogram/pages/import/index.wxml', inv: 'miniprogram/pages/invoice/index.wxss', si: 'miniprogram/pages/saleinvoice/index.wxss', se: 'miniprogram/pages/settle/index.wxss', pr: 'miniprogram/pages/prices/index.wxss', ld: 'miniprogram/pages/ledgerdraft/index.wxss' };
const rd = function () { const o = {}; Object.keys(FILES).forEach(function (k) { o[k] = fs.readFileSync(path.join(R, FILES[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2] + ';'; return all; };
const PINS = [
  ['作图核2 import 数格：一个数不拆行，放不下整格折到下一行', function (f) { const v = rule(f.im, '.sv'), r = rule(f.im, '.srow'), i = rule(f.im, '.si'); return /white-space:\s*nowrap/.test(v) && !/break-all/.test(v) && /flex-wrap:\s*wrap/.test(r) && /flex:\s*1 0 auto/.test(i) && /min-width:\s*0/.test(i) ? '' : '.sv 会拆数或 .srow 不折行'; }],
  ['作图核2 import 数格：字号缩到 --fs-4（40rpx）', function (f) { return /font-size:\s*var\(--fs-4\)/.test(rule(f.im, '.sv')) ? '' : '.sv 仍是 fs-num'; }],
  // 问419 清红二1102 项4：v13 完成页主钮由定稿黑横扫改青瓷染色玻璃（同 8bf01582），本针同向重钉：底＝青瓷 G、字＝cel-ink、不得含黑或 --ondark；降级帧 #D6E6E0 青瓷实底；基础 .dbtn（非 v13 的暖橄榄绿实底）字色仍钉 --ondark
  ['作图核6 import 完成页：主钮青瓷染色玻璃、字 cel-ink（含降级 #D6E6E0），不再黑', function (f) { const a = rule(f.im, '.dbtn'), b = rule(f.im, '.v13.v13 .dbtn:not(.ghost),.lite.v13.v13 .dbtn:not(.ghost)'), c = rule(f.im, '.lite.v13.v13 .dbtn:not(.ghost)'); return /color:\s*var\(--ondark\)/.test(a) && /color:\s*var\(--cel-ink\)/.test(b) && /rgba\(176,214,203,\.7\),rgba\(214,230,224,\.85\)/.test(b) && !/#21201C|#3A3935|--ondark|--sand-12/.test(b) && /background:\s*#D6E6E0/.test(c) && !/#21201C|#3A3935|--ondark/.test(c) ? '' : '完成页主钮不是青瓷玻璃／字不是 cel-ink／降级不是 #D6E6E0'; }],
  ['385-14 页边：G3 页小标题 .glabel 不再多缩 8rpx（与页边 32rpx 对齐）', function (f) { const bad = []; [['inv', f.inv], ['si', f.si], ['se', f.se], ['pr', f.pr]].forEach(function (a) { if (/padding:\s*0 8rpx 16rpx/.test(rule(a[1], '.glabel'))) bad.push(a[0]); }); return bad.length ? bad.join('、') + ' 的 .glabel 仍内缩 8rpx' : ''; }],
  ['385-14 页边：ledgerdraft 页头 .hd 不再多缩 8rpx', function (f) { return /padding:\s*24rpx 0\s*;/.test(rule(f.ld, '.hd')) ? '' : '.hd 仍内缩'; }]
];
// 反证锚点必须命中现行原文（压缩后的紧凑写法）、replace 前后文本必不同；未命中即抛错，由下方判红（防样式压缩后反证悄悄失效）
const rp = function (f, k, from, to) { if (f[k].indexOf(from) < 0) throw new Error('锚点未命中：' + from); const b = f[k]; f[k] = b.replace(from, to); if (f[k] === b) throw new Error('replace 前后文本相同：' + from); };
const D1 = 'rgba(214,230,224,.85)); color:var(--cel-ink); }';
const BUGS = [
  [0, function (f) { rp(f, 'im', 'color: var(--ink);white-space:nowrap;font-variant-numeric:tabular-nums;}', 'color: var(--ink);word-break:break-all;font-variant-numeric:tabular-nums;}'); }],
  [0, function (f) { rp(f, 'im', 'flex-wrap: wrap;row-gap:16rpx;', ''); }],
  [1, function (f) { rp(f, 'im', '.sv{font-size:var(--fs-4);', '.sv{font-size:var(--fs-num);'); }],
  [2, function (f) { rp(f, 'im', '.v13.v13 .dbtn:not(.ghost),.lite.v13.v13 .dbtn:not(.ghost){ background:linear-gradient(180deg,rgba(255,255,255,.45),rgba(255,255,255,0) 55%),linear-gradient(160deg,rgba(176,214,203,.7),rgba(214,230,224,.85)); color:var(--cel-ink); }', '.v13.v13 .dbtn:not(.ghost),.lite.v13.v13 .dbtn:not(.ghost){ background:linear-gradient(180deg,#3A3935,#21201C); color:var(--ondark); }'); }],   // 撤修：主钮改回定稿黑
  [2, function (f) { rp(f, 'im', D1, 'rgba(214,230,224,.85)); color:var(--ondark); }'); }],   // 青瓷底配白字
  [2, function (f) { rp(f, 'im', '.lite.v13.v13 .dbtn:not(.ghost){ background:#D6E6E0; box-shadow:none; }', '.lite.v13.v13 .dbtn:not(.ghost){ background:#21201C; box-shadow:none; }'); }],   // 降级帧改回黑实底
  [2, function (f) { rp(f, 'im', '.dbtn{margin-top:24rpx;line-height:96rpx;text-align:center;font-size:var(--fs-3);color:var(--ondark);}', '.dbtn{margin-top:24rpx;line-height:96rpx;text-align:center;font-size:var(--fs-3);}'); }],   // 基础 .dbtn 字色钉 --ondark：去掉即红
  [3, function (f) { rp(f, 'inv', '.glabel{font-size:var(--fs-1);color:var(--gray2);padding:0 0 16rpx;', '.glabel{font-size:var(--fs-1);color:var(--gray2);padding:0 8rpx 16rpx;'); }],
  [3, function (f) { rp(f, 'si', 'color:var(--sand-11);padding:0 0 16rpx;margin-top:32rpx;', 'color:var(--sand-11);padding:0 8rpx 16rpx;margin-top:32rpx;'); }],
  [4, function (f) { rp(f, 'ld', '.hd{ display:flex; align-items:center; padding:24rpx 0; }', '.hd{ display:flex; align-items:center; padding:24rpx 8rpx; }'); }]
];
const run = function (f) { const red = []; PINS.forEach(function (p, i) { const r = p[1](f); if (r) red.push(i + ' ' + p[0] + '：' + r); }); return red; };
let bad = 0;
const red0 = run(rd());
if (red0.length) { red0.forEach(function (x) { console.log('红 ' + x); }); bad++; }
BUGS.forEach(function (b, i) { const f = rd(); const before = JSON.stringify(f); try { b[1](f); } catch (e) { console.log('反证 ' + i + ' ' + e.message); bad++; return; } if (JSON.stringify(f) === before) { console.log('反证 ' + i + ' 没改动到（锚点失效）'); bad++; return; } const r = run(f).filter(function (x) { return x.indexOf(b[0] + ' ') === 0; }); if (!r.length) { console.log('反证 ' + i + ' 未让针 ' + b[0] + ' 变红'); bad++; } });
if (bad) { console.log('d5435_g3_r2_layout 红：' + bad + ' 处'); process.exit(1); }
console.log('d5435_g3_r2_layout 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
