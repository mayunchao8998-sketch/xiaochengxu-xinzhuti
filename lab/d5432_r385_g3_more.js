// -*- coding: utf-8 -*-
// 问385 G3 补做：385-26 流水符号（负重量不再出「−-18.000」、无数不出符号）、385-28 binder 标签不折行落单字、385-27／28 saleinvoice 行副标题不折行。
// 用法：node lab/d5432_r385_g3_more.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const P = { bw: 'miniprogram/pages/binder/index.wxss', sw: 'miniprogram/pages/saleinvoice/index.wxss' };
const rd = function () { const o = {}; Object.keys(P).forEach(function (k) { o[k] = fs.readFileSync(path.join(R, P[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2]; return all; };
const PINS = [
  ['385-28 binder：.hk 标签不折行、列可收窄', function (f) { const k = rule(f.bw, '.hk'), s = rule(f.bw, '.hs1'); return /white-space:\s*nowrap/.test(k) && /text-overflow:\s*ellipsis/.test(k) && /min-width:\s*0/.test(s); }],
  ['385-27／28 saleinvoice：.isub 不折行、省略号', function (f) { const r = rule(f.sw, '.isub'); return /white-space:\s*nowrap/.test(r) && /text-overflow:\s*ellipsis/.test(r) && /min-width:\s*0/.test(r); }]
];
// 反证锚点必须命中现行原文、replace 前后文本必不同；否则抛错 → 该条反证记为「没红」判失败（防样式压缩后反证悄悄失效）
const rp = function (f, k, from, to) { if (f[k].indexOf(from) < 0) throw new Error('锚点未命中：' + from); const b = f[k]; f[k] = b.replace(from, to); if (f[k] === b) throw new Error('replace 前后文本相同：' + from); };
const BUGS = [
  [0, function (f) { rp(f, 'bw', '.hk{font-size:var(--fs-1);color:var(--gray);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}', '.hk{font-size:var(--fs-1);color:var(--gray);overflow:hidden;}'); }],
  [0, function (f) { rp(f, 'bw', '.hs1{flex:1;min-width:0;', '.hs1{flex:1;'); }],
  [1, function (f) { rp(f, 'sw', 'margin-top:8rpx;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}', 'margin-top:8rpx;}'); }]
];
let bad = 0;
const base = rd();
PINS.forEach(function (p, i) { let ok = false; try { ok = p[1](base); } catch (e) { ok = false; } console.log((ok ? '  ✓ ' : '  ✗ ') + p[0]); if (!ok) bad++; });
BUGS.forEach(function (b, j) { const f = rd(); let red = false; try { b[1](f); red = !PINS[b[0]][1](f); } catch (e) { red = false; console.log('  ! ' + e.message); } console.log((red ? '  ✓ 反证变红 ' : '  ✗ 反证没红 ') + j + '→针' + b[0]); if (!red) bad++; });
console.log(bad ? 'd5432 红 ' + bad : 'd5432 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
process.exit(bad ? 1 : 0);
