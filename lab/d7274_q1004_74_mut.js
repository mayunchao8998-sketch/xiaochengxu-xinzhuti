// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7274 · 问1004-74 撤修反证：撤掉客户提计划按所属寄存单位取账，d7304 的集采／本部客户提计划必须变红
//   改源码跑完立即还原（含异常、中断）。基线：d7301 另有 3 条「批后通知收件人」红，属 -73，不在本件。
const cp = require('child_process'), fs = require('fs'), path = require('path');
const SRC = path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), ORIG = fs.readFileSync(SRC, 'utf8');
const restore = () => { try { fs.writeFileSync(SRC, ORIG); } catch (e) {} };
process.on('exit', restore); process.on('SIGINT', () => { restore(); process.exit(130); }); process.on('SIGTERM', () => { restore(); process.exit(143); });
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7304_q1004_wu_branches.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 280000 }); const o = (r.stdout || '') + (r.stderr || ''); const reds = o.split('\n').filter(l => /❌/.test(l)); return { reds }; };
const mut = (from, to) => { if (ORIG.split(from).length !== 2) throw new Error('锚点不唯一：' + from.slice(0, 40)); fs.writeFileSync(SRC, ORIG.replace(from, to)); };
console.log('\n【d7274】-74 撤修反证');
const hit = r => r.reds.filter(l => /客户提/.test(l)).length;
const b = run(); ok(hit(b) === 0, '正跑：d7304 客户提计划全绿（' + hit(b) + ' 条红；余 -76 应收红不在本件）');
mut("if (asCustomer && !stockOwner && !extHost && OU.isConsignUnit(me.orgUnit)) stockOwner = String(me.orgUnit);", "");
const m1 = run(); restore(); ok(hit(m1) >= 1, 'M1 撤掉按所属单位取账 → 客户提计划变红（' + hit(m1) + ' 条）');
console.log('d7274' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
