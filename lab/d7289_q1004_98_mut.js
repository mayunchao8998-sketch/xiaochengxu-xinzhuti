// -*- coding: utf-8 -*-
// 问1004-98 撤修反证：撤掉 worth 的岗位剔除（unitstock.js 的 boss／admin／sales 门＋index.js worthBySpec 对库管的剔除＋问1004-13／-53 后加的 worthBlocked 库管／贸易非领导剔除），d7360 的 C2 必须转红；恢复后再跑须绿
const fs = require('fs'), cp = require('child_process'), path = require('path');
const F1 = path.join(__dirname, '../cloudfunctions/api/unitstock.js'), F2 = path.join(__dirname, '../cloudfunctions/api/index.js');
const o1 = fs.readFileSync(F1, 'utf8'), o2 = fs.readFileSync(F2, 'utf8');
const restore = () => { fs.writeFileSync(F1, o1); fs.writeFileSync(F2, o2); };
['exit', 'SIGINT', 'SIGTERM'].forEach(s => process.on(s, () => { restore(); if (s !== 'exit') process.exit(1); }));
const A1 = "['boss','admin','sales'].indexOf(me.role)>=0&&", A2 = "return (me && me.role === 'keeper') ? null : ownerWorthBySpec(owner)";
const A3 = "function worthBlocked(me) { return !!me && (me.role === 'keeper' || (TB.tradeTwo(me) && me.role !== 'boss')); }";   // 问1004-13／-53 后加的第二层剔除，一并撤才算撤净
if (o1.split(A1).length !== 2 || o2.split(A2).length !== 2 || o2.split(A3).length !== 2) { console.log('✗ 锚点不唯一'); process.exit(1); }
const run = () => cp.spawnSync('node', [path.join(__dirname, 'd7360_q1004_unitstock_red.js')], { encoding: 'utf8', env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1' }), timeout: 300000 });
let fail = 0;
fs.writeFileSync(F1, o1.replace(A1, '')); fs.writeFileSync(F2, o2.replace(A3, 'function worthBlocked(me) { return false; }').replace(A2, 'return ownerWorthBySpec(owner)'));
const reds = (run().stdout || '').split('\n').filter(l => /✗.*C2/.test(l));
restore();
if (reds.length) console.log('✓ 撤修后 d7360 C2 转红（' + reds.length + ' 条）'); else { console.log('✗ 撤修后 C2 没转红'); fail++; }
console.log(fail ? '✗ d7289 ' + fail + ' 条未过' : '✅ d7289 全过（1/1）');
process.exit(fail ? 1 : 0);
