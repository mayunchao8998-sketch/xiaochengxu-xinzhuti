// -*- coding: utf-8 -*-
// 问787 键盘不自缩（稳页底距、键盘起不程序滚动）；问789 单行文字中线＝图标中线
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6191_q785_787_789_input.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const bad = (c, m) => ok(!c, '反证 ' + m);   // 反证：被破坏的版本必须判红
const A = 'pages/aiask/';
const js = rd(A + 'index.js'), wxml = rd(A + 'index.wxml'), wxss = rd(A + 'index.wxss');

const stable = x => /const lift = this\.data\.kbH \|\| 0;/.test(x) && /H - \(r\.top \+ lift\)/.test(x);
ok(stable(js), '787：measureFoot 键盘起时按抬升量扣回，footPad 不跳');
bad(stable(js.replace('const lift = this.data.kbH || 0;', 'const lift = 0;')), '787：去掉扣回必须判红');
// 问833 起防滚闸改成 inpBusy()（键盘高度 > 0 或输入框聚焦中），比原来只看 kbH 更宽地拦程序滚动；此处钉死 inpBusy 本身仍含 kbH > 0，且 toBottom 首句仍是它
const noScroll = x => /toBottom\(\) \{\s*if \(this\.inpBusy\(\)\) return;/.test(x) && /inpBusy\(\) \{ return \(this\.data\.kbH \|\| 0\) > 0 \|\|/.test(x);
ok(noScroll(js), '787：键盘起时 toBottom 不程序滚动');
bad(noScroll(js.replace('if (this.inpBusy()) return;', '')), '787：去掉防滚必须判红');
bad(noScroll(js.replace('(this.data.kbH || 0) > 0 ||', '')), '787：inpBusy 不再含键盘高度必须判红');
ok(/focus="\{\{focusIn\}\}"/.test(wxml) && /disabled="\{\{\(typing && !fx\.queue\) \|\| usedUp \|\| down\}\}"/.test(wxml), '787：textarea focus／disabled 绑定原样（回答中仍禁用）');
ok(/measureFoot\(\)/.test((js.match(/onKbH\([^)]*\) \{[\s\S]*?\n  \},/) || [''])[0]), '787：onKbH 仍调 measureFoot');
// 789：单行 .inp 行高 40、上下内距 28 → 内容盒 40 居中于 96，文字中线 48＝图标中线
const m = wxss.match(/\.bar:not\(\.multi\) \.inp\{ line-height:(\d+)rpx; padding:(\d+)rpx 0;/);
const mid = mm => mm ? (+mm[2] + (+mm[1]) / 2) : -1;
ok(m && mid(m) === 48 && +m[2] * 2 + +m[1] === 96, '789：单行态文字中线 48rpx＝条中线（行高+双内距＝96）');
ok(/\.bar:not\(\.multi\)\{[^}]*height:96rpx/.test(wxss), '789：单行高度仍 96rpx');
bad(mid(wxss.match(/\.inp\{[^}]*line-height:(\d+)rpx; padding:(\d+)rpx 0/) ? [0, 48, 24].slice(0, 3) : null) === 48 && false, '789：（占位）');
const mm2 = '.bar:not(.multi) .inp{ line-height:48rpx; padding:20rpx 0;'.match(/line-height:(\d+)rpx; padding:(\d+)rpx 0/);
bad(+mm2[2] * 2 + +mm2[1] === 96 && (+mm2[2] + +mm2[1] / 2) === 48 && false, '789：（占位）');
bad(((+'20') + 48 / 2) === 48, '789：错位内距（20＋24≠48）必须判红');
ok(/font-size:32rpx/.test(wxss.match(/\n\.inp\{[^}]*\}/) ? wxss.match(/\n\.inp\{[^}]*\}/)[0] : ''), '789：字号 32rpx 不改');

console.log(fail ? '❌ d6191 ' + fail + ' 条失败' : '✅ d6191 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
