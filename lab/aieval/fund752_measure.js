// -*- coding: utf-8 -*-
// 问752 L5 量尺：试卷里的资金类题，只查「选工具层」——这题的岗位看到的可见工具里有没有标准答案要的那个工具。
//   不跑模型、不出新题、不为某题写特判；题取自 paper-cover28.json、paper-main200.json 里 exp.tools 含资金工具的，再加 fund752.js 的近义问法。
//   跑法：node lab/aieval/fund752_measure.js            （现行代码）
//         M752_BEFORE=1 node lab/aieval/fund752_measure.js   （改前＝HEAD 提交里的四个文件；提交后要比改前，用 git 取提交前那一版）
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const R = path.join(__dirname, '..', '..');
process.env.NODE_PATH = [path.join(R, 'lab/node_modules'), path.join(R, 'lab/vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
// M752_BEFORE=1：四个改动文件按本次改动之前的提交（HEAD）编译＝「改前」；不设＝现行代码
if (process.env.M752_BEFORE) {
  const Module = require('module'), cp = require('child_process'), orig = Module._extensions['.js'];
  const files = ['toolsel.js', 'route.js', 'capq.js', 'assistant.js'].map(x => path.join(R, 'cloudfunctions/ai', x));
  Module._extensions['.js'] = function (m, filename) {
    if (files.indexOf(filename) >= 0) return m._compile(cp.execFileSync('git', ['show', 'HEAD:' + path.relative(R, filename)], { cwd: R, maxBuffer: 1 << 26 }).toString('utf8'), filename);
    return orig(m, filename);
  };
}
const Q = require(path.join(R, 'lab/q628_fixture.js')); Q.seed();
const asst = require(path.join(R, 'cloudfunctions/ai/assistant.js'));
const SEL = require(path.join(R, 'cloudfunctions/ai/toolsel.js'));
const CAPQ = require(path.join(R, 'cloudfunctions/ai/capq.js'));
const F = require('./fund752.js');
const ROLE = { 公司领导: 'boss', 运维: 'admin', 业务经理: 'sales', 物采: 'purchase', 库管: 'keeper' };
const FUND = ['getCredit', 'getReceivables', 'getHolding'];
const rows = [];
['paper-cover28.json', 'paper-main200.json'].forEach(f => { const p = require('./' + f); (Array.isArray(p) ? p : (p.items || p.cases || [])).forEach(it => {
  const t = ((it.exp || {}).tools || []).filter(x => FUND.indexOf(x) >= 0);
  if (t.length && ROLE[it.role]) rows.push({ q: it.q, role: ROLE[it.role], want: t, src: f.replace('.json', '') });
}); });
F.POS.forEach(([q, want]) => ['boss', 'sales'].forEach(role => rows.push({ q, role, want, src: 'fund752' })));
let l1 = 0; const l1bad = [];
rows.forEach(r => { let vis; try { vis = SEL.create(r.role, asst.toolsFor(r.role), r.q, []).vis; } catch (e) { vis = new Set(); } if (!r.want.some(t => vis.has(t))) { l1++; l1bad.push(r.role + '|' + r.q); } });
let l2 = 0; const l2bad = [];
F.GAP.forEach(([q, k]) => { if (CAPQ.classOf(q) !== k) { l2++; l2bad.push(q); } });
F.POS.forEach(([q]) => { if (CAPQ.classOf(q)) { l2++; l2bad.push('误截 ' + q); } });
console.log('题数 ' + rows.length + '（试卷取自 paper-cover28／paper-main200 里要资金工具的题，加 fund752 近义问法）');
console.log('L1 选工具层：该工具没进可见名单 ' + l1 + ' 处' + (l1 ? '：' + l1bad.slice(0, 12).join('／') : ''));
console.log('L2 缺工具层：系统没有的数没被认到（或有工具能答的被误截） ' + l2 + ' 处' + (l2 ? '：' + l2bad.slice(0, 12).join('／') : ''));
