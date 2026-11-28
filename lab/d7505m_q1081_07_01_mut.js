// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7505m · 问1081-07-01 periodEmpty 撤修反证：寄存货重新占预付额度／额度闸放宽／应收吃过头，d7505 必须变红
const fs = require('fs'), path = require('path'), cp = require('child_process');
const R = path.join(__dirname, '../cloudfunctions/');
const files = { ix: R + 'api/index.js' };
const B = {}; Object.keys(files).forEach(k => B[k] = fs.readFileSync(files[k], 'utf8'));
const restore = () => Object.keys(files).forEach(k => fs.writeFileSync(files[k], B[k]));
process.on('exit', restore);
let pass = 0, failN = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ✓ ' + m); } else { failN++; console.log('  ✗ ' + m); } };
const run = () => { const r = cp.spawnSync('node', [path.join(__dirname, 'd7505_q1081_07_01_period_empty_books.js')], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), encoding: 'utf8', timeout: 120000, maxBuffer: 1 << 26 }); return { rc: r.status, out: (r.stdout || '') + (r.stderr || '') }; };
const mut = (k, a, b, label) => { ok(B[k].indexOf(a) >= 0, label + ' 锚点在'); fs.writeFileSync(files[k], B[k].replace(a, b)); const m = run(); restore(); ok(m.rc !== 0 && /不过/.test(m.out), label + ' → d7505 变红（' + (m.out.match(/不过 /g) || []).length + ' 项不过）'); };
console.log('\n【d7505m】问1081-07-01 periodEmpty 撤修反证');
const base = run(); ok(base.rc === 0, '正跑：d7505 全绿');
// 问1184-03 改钉新口径（问1203：book 显式传给 PEMP.activity，不再 .map(ownBk) 改写货主标记）：原 M1／M2 锚点随口径删除
mut('ix', "wkStart, todayBj, null, bkU);", "wkStart, todayBj, null, '');", 'M1 订单不取本账（集采、本部本账有单仍报没有）');
mut('ix', "(wp.data || []).filter(function (p) { return inPlanUnit(me, p); }), wkStart", "[], wkStart", 'M2 计划不取本账（本账只有计划仍报没有）');
console.log('d7505m' + (failN ? ' 未通过：' + failN + ' 项失败，' + pass + ' 项通过' : ' 全部通过：' + pass + ' 项')); process.exitCode = failN ? 1 : 0;
