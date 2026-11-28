'use strict';
// -*- coding: utf-8 -*-
// d5211 · 运维看得到品名规格（问353「运维全部功能可用」；11-01 通查运维放开第 3 项）
//   projectForActor：运维视图带 specName；单位领导、客户仍不给（原有口径一字不松）
//   反证：node lab/d5211_admin_specname.js --bug  把 SPEC_ROLES 里的 admin 去掉，必须红（退出码 1）
const fs = require('fs'), path = require('path'), Module = require('module');
const bug = process.argv.includes('--bug');
const f = path.join(__dirname, '../cloudfunctions/aitrade/view.js');
let src = fs.readFileSync(f, 'utf8');
if (bug) { const a = "'keeper', 'admin'];"; if (src.indexOf(a) < 0) { console.log('❌ 锚点没找到'); process.exit(3); } src = src.replace(a, "'keeper'];"); }
const m = new Module(f, null); m.filename = f; m.paths = Module._nodeModulePaths(path.dirname(f)); m._compile(src, f);
const V = m.exports;
const an = { type: 'CUSTOMER_PLAN_HELP', facts: { specName: 'HRB400E Φ25 12m', trigger: [], missing: [] }, scenarios: [] };
const spec = a => { const r = V.projectForActor(a, an); return r ? r.specName : undefined; };
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + t); };
ok(spec({ role: 'admin', status: 'active' }) === 'HRB400E Φ25 12m', '运维：看得到品名规格');
ok(spec({ role: 'boss', status: 'active', orgUnit: '公司领导' }) === 'HRB400E Φ25 12m', '公司领导：看得到（原口径）');
ok(spec({ role: 'sales', status: 'active' }) === 'HRB400E Φ25 12m', '业务经理：看得到（原口径）');
ok(spec({ role: 'boss', status: 'active', orgUnit: '电商分公司', scopeKey: 'unit:电商分公司' }) !== 'HRB400E Φ25 12m', '单位领导：仍不给（原口径）');
ok(spec({ role: 'guest', status: 'active', companyKey: 'k' }) !== 'HRB400E Φ25 12m', '客户：仍不给（原口径）');
console.log(bad ? '❌ d5211 失败 ' + bad + ' 项' : '✅ d5211 全部通过');
process.exit(bad ? 1 : 0);
