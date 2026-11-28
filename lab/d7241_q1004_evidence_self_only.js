// -*- coding: utf-8 -*-
// d7241 · 问1004-28：凭证包只含自营单，集采、本部单的凭证不进 MAIL_TO 那封信（planFor 对集采、本部单一张也不出）
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter); Module._initPaths();
const _load = Module._load; Module._load = function (r, ...a) { if (r === 'jszip') return function () {}; return _load.call(this, r, ...a); };   // 本机没装 jszip，只测 planFor，不用它
const file = path.join(__dirname, '..', 'cloudfunctions/dailyExportMail/evidence.js');
const src = fs.readFileSync(file, 'utf8') + '\n;module.exports.__planFor = planFor;\n';
const m = new Module(file, null); m.filename = file; m.paths = Module._nodeModulePaths(path.dirname(file)).concat([path.join(__dirname, 'node_modules')]);
m._compile(src, file);
const planFor = m.exports.__planFor;
let pass = 0, fail = 0;
const ok = (c, t) => { if (c) pass++; else { fail++; console.log('  ✗ ' + t); } };
const base = { _id: 'o1', code: 'SJTH-260901-001', date: '2026-09-02', ticketNo: 'SJTH-260901-001', truck: '晋A12345', party: '某客户', photos: ['cloud://x/p1.jpg'], warehouseBills: [{ at: new Date('2026-09-02T10:00:00+08:00'), billNo: 'SJTH-260901-001', files: ['cloud://x/w1.jpg'], truck: '晋A12345' }], createTime: new Date('2026-09-02T09:00:00+08:00') };
const n = o => planFor(o, 0).length;
ok(n(base) >= 2, '正对照：自营单有凭证（实 ' + n(base) + '）');
ok(n(Object.assign({}, base, { stockOwner: '' })) >= 2, '正对照：stockOwner 空也算自营');
ok(n(Object.assign({}, base, { stockOwner: '集采分公司' })) === 0, '集采单凭证不进包');
ok(n(Object.assign({}, base, { stockOwner: '物资贸易总部' })) === 0, '本部单凭证不进包');
console.log(fail ? '❌ d7241 有 ' + fail + ' 处不对' : '✅ d7241 全部通过（' + pass + ' 项）'); process.exit(fail ? 1 : 0);
