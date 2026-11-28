// -*- coding: utf-8 -*-
// 问395 第二轮 G3：385-07 说明灰字删除、settle 单价 2 位小数千分位（静态针脚）
// 用法：node lab/d5436_g3_r2_grey_settle.js   跑全部针脚，再逐条反证（改回→必须红）
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const FILES = { inv: 'miniprogram/pages/invoice/index.wxml', sh: 'miniprogram/pages/add-tool/sheets/invoice-sheet/index.wxml', pr: 'miniprogram/pages/prices/index.wxml', bi: 'miniprogram/pages/binder/index.wxml', ld: 'miniprogram/pages/ledgerdraft/index.wxml', sej: 'miniprogram/pages/settle/index.js' };
const rd = function () { const o = {}; Object.keys(FILES).forEach(function (k) { o[k] = fs.readFileSync(path.join(R, FILES[k]), 'utf8'); }); return o; };
const rule = function (t, sel) { const re = new RegExp('(^|[}/\\n])\\s*' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}', 'g'); let m, all = ''; while ((m = re.exec(t))) all += m[2] + ';'; return all; };
const PINS = [
  ['385-07 发票页：不一致说明灰字和「处理后方可核销」已删', function (f) { return /发票号不一致|处理后方可核销/.test(f.inv + f.sh) ? '说明灰字还在' : ''; }],
  ['385-07 prices：「还缺当日指导价」小标题灰字已删', function (f) { return /还缺当日指导价/.test(f.pr) ? '还在' : ''; }],
  ['385-07 binder：「还没传齐／都齐了」状态说明已删', function (f) { return /还没传齐|都齐了|还没传盖章提货单/.test(f.bi) ? '还在' : ''; }],
  ['385-07 ledgerdraft：「系统生成，未经核对」标签已删，AI 整理标识仍在', function (f) { return !/系统生成，未经核对/.test(f.ld) && /<ai-tag text="AI 整理"/.test(f.ld) ? '' : '标签未删或 AI 标识丢了'; }],
  ['settle 单价：2 位小数加千分位，不取整', function (f) { const s = f.sej; return /toFixed\(2\)\.replace\(\/\\B\(\?=\(\\d\{3\}\)\+\(\?!\\d\)\)\/g, ','\)/.test(s) && !/Math\.round\(Number\(x\.row\.priceTax|Math\.round\(Number\(r\.quote/.test(s) ? '' : '单价不是 2 位千分位'; }]
];
const BUGS = [
  [0, function (f) { f.inv = f.inv.replace('<view class="cfoot"', '<view class="cfoot"') + '<text>发票号不一致</text>'; }],
  [1, function (f) { f.pr += '<view class="glabel">这些发货日有到货、还缺当日指导价</view>'; }],
  [2, function (f) { f.bi += '<text>都齐了，可以装订</text>'; }],
  [3, function (f) { f.ld = f.ld.replace('<ai-tag text="AI 整理"', '<text class="ctag">系统生成，未经核对</text><ai-tag text="AI 整理"'); }],
  [3, function (f) { f.ld = f.ld.replace('<ai-tag text="AI 整理"', '<ai-tag text="x"'); }],
  [4, function (f) { f.sej = f.sej.replace(/Number\(x\.row\.priceTax \|\| 0\)\.toFixed\(2\)/, 'Math.round(Number(x.row.priceTax || 0))'); }]
];
const run = function (f) { const red = []; PINS.forEach(function (p, i) { const r = p[1](f); if (r) red.push(i + ' ' + p[0] + '：' + r); }); return red; };
let bad = 0;
const red0 = run(rd());
if (red0.length) { red0.forEach(function (x) { console.log('红 ' + x); }); bad++; }
BUGS.forEach(function (b, i) { const f = rd(); const before = JSON.stringify(f); b[1](f); if (JSON.stringify(f) === before) { console.log('反证 ' + i + ' 没改动到（锚点失效）'); bad++; return; } const r = run(f).filter(function (x) { return x.indexOf(b[0] + ' ') === 0; }); if (!r.length) { console.log('反证 ' + i + ' 未让针 ' + b[0] + ' 变红'); bad++; } });
if (bad) { console.log('d5436_g3_r2_grey_settle 红：' + bad + ' 处'); process.exit(1); }
console.log('d5436_g3_r2_grey_settle 绿 ' + PINS.length + ' 针，' + BUGS.length + ' 条反证均变红');
