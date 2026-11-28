// -*- coding: utf-8 -*-
// d4850 审核裁定-1：表格里的空串（含全空白）单元格统一写「—」；有值的不动；反证：撤掉修复就红。
const fs = require('fs'), path = require('path'), Module = require('module');
const O = require('../cloudfunctions/ai/outfmt1031.js');
let bad = 0;
const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } else console.log('ok  ', m); };
const mkRows = () => [{ 单号: 'A1', 品名: '', 吨: '10.000', 备注: '   ' }, { 单号: 'A2', 品名: '螺纹钢', 吨: '5.000', 备注: '' }];
const r1 = mkRows(); O.tableFix(r1);
ok(r1[0].品名 === '—' && r1[0].备注 === '—' && r1[1].备注 === '—', '空串、全空白 → 「—」');
ok(r1[1].品名 === '螺纹钢' && r1[0].吨 === '10.000', '有值的不动');
ok(O.auditTable(mkRows()).length >= 3, '审计：空串单元格判缺值 ' + O.auditTable(mkRows()).length);
ok(O.auditTable(r1).length === 0, '修后审计为零');
const sw = O.sweep({ text: '共 2 车、15.000 吨。', table: mkRows(), verified: true }, null);
ok(sw.table[0].品名 === '—' && sw.table[1].备注 === '—', '出口 sweep 也收空串');
ok(O.auditTable([{ 单号: 'B', 备注: '0' }, { 单号: 'C', 备注: '无' }]).length === 0, '反证：「0」「无」是有值，不被误改');
// 反证：把修复撤掉（正则去掉空串分支）→ 空串留着、审计不报
const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/outfmt1031.js'), 'utf8');
ok(/T_MISS = \/\^\(\?:\|/.test(src), '源码含空串分支');
const old = src.replace('T_MISS = /^(?:|-|', 'T_MISS = /^(?:-|');
ok(old !== src, '构造撤修版');
const m = new Module(path.join(__dirname, '../cloudfunctions/ai/outfmt1031.js'), module);
m.filename = path.join(__dirname, '../cloudfunctions/ai/outfmt1031.js'); m.paths = Module._nodeModulePaths(path.dirname(m.filename));
m._compile(old, m.filename);
const r2 = mkRows(); m.exports.tableFix(r2);
ok(r2[0].品名 === '', '反证：撤修后空串仍是空串（本演练会红）');
ok(m.exports.auditTable(mkRows()).length === 0, '反证：撤修后审计漏报');
console.log(bad ? '未通过 ' + bad : '全部通过');
process.exit(bad ? 1 : 0);
