// -*- coding: utf-8 -*-
// 问555：问AI 输入框弹键盘不得整页上顶——textarea 关 adjust-position、接键盘高度，输入条自己抬到键盘上沿；反证：去掉任一环必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram/pages/aiask');
const W = fs.readFileSync(path.join(MP, 'index.wxml'), 'utf8'), J = fs.readFileSync(path.join(MP, 'index.js'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ta = (W.match(/<textarea class="inp"[^>]*>/) || [''])[0];
const chk = (w, j) => /adjust-position="\{\{false\}\}"/.test((w.match(/<textarea class="inp"[^>]*>/) || [''])[0]) && /bindkeyboardheightchange="onKbH"/.test(w) && /class="foot" style="\{\{kbH \?/.test(w) && /onKbH\(e\)/.test(j) && /kbH: 0/.test(j);
ok(chk(W, J), '输入框关 adjust-position、接 onKbH、foot 随 kbH 抬起');
ok(!chk(W.replace('adjust-position="{{false}}"', ''), J), '反证：不关 adjust-position（整页上顶）必红');
ok(!chk(W, J.replace('onKbH(e)', 'onKbX(e)')), '反证：不接键盘高度必红');
ok(!chk(W.replace(/class="foot" style="\{\{kbH \?[^"]*"/, 'class="foot"'), J), '反证：输入条不抬必红');
const m = J.match(/onKbH\(e\)[^\n]*/)[0]; ok(/measureFoot\(\)/.test(m), '键盘高度变化后重测对话区让位');
console.log(bad ? '\n❌ d5925 红' : '\n✅ d5925 全过'); process.exit(bad ? 1 : 0);
