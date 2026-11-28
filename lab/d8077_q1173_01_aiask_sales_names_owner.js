// -*- coding: utf-8 -*-
// 问1173-01 d8077：问AI 帮提计划的业务经理名单带 owner（所选货源：自营传 ''、集采／本部传单位名；客户账号不带，服务端按所属账本收窄）。
// 行为：把 loadSalesNames 从页面源码抠出来真跑，记录 qSalesNames 的入参；反证：改回无参／去掉客户判断必红。
'use strict';
const fs = require('fs'), path = require('path');
const OU = require('../cloudfunctions/ai/orgunits.js'), [CS, HQ] = OU.CONSIGN_UNITS;
const src = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.js'), 'utf8');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('FAIL ' + m); } };
const run = (text, role, book) => {
  const m = /  loadSalesNames\(\) \{[\s\S]*?\n  \},\n/.exec(text); if (!m) throw new Error('没找到 loadSalesNames');
  const calls = [];
  const call = (a, p) => { calls.push([a, p]); return Promise.resolve(['甲', '乙']); };
  const rq = id => id.indexOf('curbook') >= 0 ? { get: () => book } : require(path.join(__dirname, '../miniprogram/pages/aiask', id));
  const f = new Function('call', 'getRole', 'require', 'return {' + m[0].replace(/,\n$/, '') + '}')(call, () => role, rq);
  const page = { data: {}, setData(o) { Object.assign(this.data, o); } };
  f.loadSalesNames.call(page); return calls[0];
};
let c = run(src, 'sales', 'self'); ok(c && c[0] === 'qSalesNames' && c[1] && c[1].owner === '', '自营应传 owner=\'\'：' + JSON.stringify(c));
c = run(src, 'boss', CS); ok(c[1] && c[1].owner === CS, '集采应传单位名：' + JSON.stringify(c));
c = run(src, 'boss', HQ); ok(c[1] && c[1].owner === HQ, '本部应传单位名：' + JSON.stringify(c));
c = run(src, 'guest', CS); ok(c[1] === undefined, '客户不该带 owner：' + JSON.stringify(c));
const mut = (label, f, min) => { const m = f(src); if (m === src) throw new Error('变异没命中：' + label); let red = 0; try { const a = run(m, 'sales', 'self'), b = run(m, 'boss', CS), g = run(m, 'guest', CS); red = (a[1] && a[1].owner === '' ? 0 : 1) + (b[1] && b[1].owner === CS ? 0 : 1) + (g[1] === undefined ? 0 : 1); } catch (e) { red = 9; } n++; if (red < min) { bad++; console.log('FAIL 反证 ' + label + ' 红数 ' + red + ' < ' + min); } };
mut('改回无参', s => s.replace("call('qSalesNames', getRole() !== 'guest' ? { owner: bk === 'self' || !bk ? '' : bk } : undefined)", "call('qSalesNames')"), 2);
mut('客户也带 owner', s => s.replace("getRole() !== 'guest' ? { owner:", "true ? { owner:"), 1);
mut('自营不传空串', s => s.replace("bk === 'self' || !bk ? '' : bk", "bk"), 1);
console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad);
process.exit(bad ? 1 : 0);
