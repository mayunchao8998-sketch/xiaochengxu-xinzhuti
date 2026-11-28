// -*- coding: utf-8 -*-
// 问793② 离开问AI页再回来会话不丢；只有新对话钮才新建
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6193_q785_793_keep.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const bad = (c, m) => ok(!c, '反证 ' + m);   // 反证：被破坏的版本必须判红
const A = 'pages/aiask/';
const js = rd(A + 'index.js'), wxml = rd(A + 'index.wxml'), wxss = rd(A + 'index.wxss');

const K = require('../miniprogram/pages/aiask/x793_keep.js');
const store = {}; global.wx = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; } };
const mk = (msgs, extra) => Object.assign({ data: { msgs, incog: false }, _sid: 's1' }, extra);
// 场景 1：离开再进
const pg = mk([{ id: 'a', who: 'me', text: '问' }, { id: 'b', who: 'ai', text: '答' }]);
K.save(pg);
ok(K.load && K.load() && K.load().msgs && K.load().msgs.length === 2, '793②-1：离开存下、再进能读回两条');
K.clear(); ok(!K.load() || !(K.load().msgs || []).length, '793②-1 反证：清除后读不回（新对话钮才清）');
// 场景 2：回答中离开 → 回来时带 pend
const pg2 = mk([{ id: 'a', who: 'me', text: '问' }]); K.save(pg2);
const l2 = K.load(); ok(l2 && l2.pend === true, '793②-3：回答中离开记 pend，回来续接');
const pg3 = mk([{ id: 'a', who: 'me', text: '问' }, { id: 'b', who: 'ai', text: '答' }]); K.save(pg3);
ok(K.load().pend === false, '793②-3 反证：已答完不记 pend');
// 无痕不存
K.clear(); K.save(mk([{ id: 'a', who: 'me', text: 'x' }], { data: { msgs: [{ id: 'a', who: 'me', text: 'x' }], incog: true } }));
ok(!K.load() || !(K.load().msgs || []).length, '793②：无痕不落本机');
// 接线
const wired = x => /onHide\(\) \{[^}]*KEEP\.save\(this\)/.test(x) && /onUnload\(\) \{[^}]*KEEP\.save\(this\)/.test(x) && /this\.keepRestore\(options\)/.test(x);
ok(wired(js), '793②：onHide／onUnload 存、onLoad 恢复');
bad(wired(js.replace('this.keepRestore(options);', '')), '793②：去掉恢复必须判红');
const clr = (js.match(/newChat\([^)]*\) \{[\s\S]*?\n  \},/) || [''])[0];
ok(/KEEP\.clear\(\)/.test(clr), '793②：新对话钮清存档（唯一新建入口）');
bad(/KEEP\.clear\(\)/.test(clr.replace('KEEP.clear();', '')), '793②：去掉清存档必须判红');

console.log(fail ? '❌ d6193 ' + fail + ' 条失败' : '✅ d6193 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
