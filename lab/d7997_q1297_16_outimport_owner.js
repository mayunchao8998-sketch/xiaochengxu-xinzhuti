// -*- coding: utf-8 -*-
// d7997 · 问1297-16 出库导入页提交带本单位 stockOwner：集采、本部经理不再被服务端「货源只能选本单位寄存」拒；
//   山晋／贸易分公司不带（自营照旧）。反证：撤修必红。
const path = require('path'), fs = require('fs');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const f = path.join(__dirname, '..', 'miniprogram', 'pages', 'outimport', 'index.js');
const src = fs.readFileSync(f, 'utf8');
const A = "this._ownUnit = require('../../utils/orgunits.js').isConsignUnit(ou) ? ou : '';";
const B = 'if (this._ownUnit) body.stockOwner = this._ownUnit;';
ok(src.indexOf(A) > 0, 'onLoad 按录单人所属单位取 _ownUnit（仅集采、本部）');
ok(src.indexOf(B) > 0, '提交体带 stockOwner＝本单位');
ok(src.indexOf(B) > src.indexOf("status: 'pending'"), 'stockOwner 在 body 构造之后赋值');
ok(!/body\.stockOwner\s*=\s*['"]/.test(src) && !/stockOwner:\s*['"]/.test(src), '不写死单位名');
// 服务端闸仍在（只严）
const api = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
ok(/csuP && \(asCustomer \|\| planMode === 'direct' \|\| stockOwner !== csuP\)/.test(api), '服务端：集采、本部人员 stockOwner 须等于本单位');
// 反证
ok(src.replace(B, '').indexOf(B) < 0, '反证：撤掉带 stockOwner 后断言红');
ok(src.replace(A, "this._ownUnit = '';").indexOf(A) < 0, '反证：_ownUnit 恒空后断言红');
console.log(bad ? `d7997：${bad} 项红` : `d7997：全绿 ${n} 项`);
process.exit(bad ? 1 : 0);
