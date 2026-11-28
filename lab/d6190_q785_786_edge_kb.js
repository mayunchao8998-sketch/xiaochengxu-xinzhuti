// -*- coding: utf-8 -*-
// 问785 空白首屏不常亮边缘光；问786 键盘起时三入口和吉祥物让位
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6190_q785_786_edge_kb.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const bad = (c, m) => ok(!c, '反证 ' + m);   // 反证：被破坏的版本必须判红
const A = 'pages/aiask/';
const js = rd(A + 'index.js'), wxml = rd(A + 'index.wxml'), wxss = rd(A + 'index.wxss');

const edgeOn = x => /\.wb::after/.test(x);
ok(!edgeOn(wxss), '785：wxss 无 .wb::after 静态背景光');
bad(!edgeOn(wxss + '\n.page.v8.wb::after{ position:fixed; }'), '785：塞回「进页即亮」必须判红');
ok(/class="edge[^"]*"[^>]*wx:if="\{\{[^"]*(thinking|typing)/.test(wxml.replace(/\n/g, ' ')) || /wx:if="\{\{on && \(thinking \|\| typing\)\}\}"/.test(wxml), '785：.edge 仍只在 thinking／typing 出');
// 问942：三入口（wents）整体删除，只剩吉祥物随键盘让位
const hideOk = x => /<view class="horb" wx:if="\{\{!kbH\}\}"/.test(x) && !/wents|wEnts/.test(x);
ok(hideOk(wxml), '786：吉祥物带 !kbH 条件，三入口已删（问942）');
bad(hideOk(wxml.replace(/wx:if="\{\{!kbH\}\}"/, '').replace(/ && !kbH/, '') + ' wEnts'), '786：去掉隐藏条件必须判红');
ok(/<textarea[^>]*bindkeyboardheightchange="onKbH"/.test(wxml) && !/wx:if="\{\{!kbH\}\}"[^>]*>\s*<textarea/.test(wxml), '786：输入框不随 kbH 重建');

console.log(fail ? '❌ d6190 ' + fail + ' 条失败' : '✅ d6190 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
