// -*- coding: utf-8 -*-
// d7224 · 问1004-18：周报「等审批超时」只数自营计划，集采、本部待审计划不进（api／ai 两份副本一致）
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✗ ' + m); } };
for (const d of ['api', 'ai']) {
  const file = path.join(__dirname, '..', 'cloudfunctions', d, 'weeklyreport.js');
  const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__liveStuck = liveStuck;\n';
  const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
  m._compile(src, file);
  const live = m.exports.__liveStuck;
  const old = new Date(Date.now() - 100 * 3600e3).toISOString();
  const plans = [{ _id: 'pS', status: 'pending', createTime: old }, { _id: 'pJ', status: 'pending', createTime: old, stockOwner: '集采分公司' }, { _id: 'pH', status: 'pending', createTime: old, stockOwner: '物资贸易总部' }];
  const R = { outs: [], direct: [], layers: [], issues: [] };
  let out; try { out = live({ inScope: null, approvalHours: 24, asOfMs: Date.now() }, [], plans, R, { current: ['2026-10-01', '2026-10-31'] }, true); } catch (e) { out = null; console.log('  载入或调用报错 ' + d + '：' + e.message); }
  const a = out && out.find(x => x.code === 'APPROVAL_DELAYED');
  ok(a && a.count === 1, d + ' 副本只数自营 1 张（实 ' + (a ? a.count : '无') + '）');
  ok(a && JSON.stringify(a.ref).indexOf('pJ') < 0 && JSON.stringify(a.ref).indexOf('pH') < 0, d + ' 副本不带集采、本部计划号');
}
console.log(fail ? '❌ d7224 有 ' + fail + ' 处不对（共 ' + (pass + fail) + ' 项）' : '✅ d7224 全部通过（' + pass + ' 项）'); process.exit(fail ? 1 : 0);
