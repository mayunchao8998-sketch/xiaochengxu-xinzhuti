// -*- coding: utf-8 -*-
// d5421 · 问380 第 5 项：grade276 判区间（exp.range）。纯函数离线，不跑真模型。
// 断言：区间对的过；起止差一天红；缺 to（多日）红；人话词换算对的过、换错的红；标准区间被算错（反证）时调对的也红；
//       没带 range 的旧卷题判分与从前一致（不多出 range 项）。--bug：撤掉判区间，反证断言必红。末行「共 N 项，通过 M，失败 K」。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const BUG = process.argv.includes('--bug');
let N = 0, M = 0, K = 0; const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const gp = path.join(__dirname, 'aieval', 'grade276.js');
let src = fs.readFileSync(gp, 'utf8');
if (BUG) { if (src.indexOf('if (ex.range && !ex.byExec') < 0) throw new Error('反证锚点没找到'); src = src.replace('if (ex.range && !ex.byExec', 'if (false && ex.range && !ex.byExec'); }
const tmp = path.join(__dirname, 'aieval', '.g276_d5421_tmp.js'); fs.writeFileSync(tmp, src);
let G; try { G = require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} }
const R = { from: '2026-08-01', to: '2026-08-31' };
const item = (range) => ({ id: 'X', grp: '批量-出库', role: 'boss', q: '上月Φ18×9000出库多少', history: [], exp: { tools: ['getOutbound'], args: { spec: 'Φ18×9000' }, noArgs: [], range } });
const run = (args) => ({ text: '上月 Φ18×9000 出库 50.000 吨。', calls: [{ name: 'getOutbound', args: Object.assign({ spec: 'Φ18×9000' }, args) }], toolOut: ['出库 50.000 吨'], verified: false, exec: ['getOutbound'] });
const rangeOk = (it, r) => { const c = G.grade(it, r, []).checks.filter(x => x.k === 'range'); return c.length ? c[0].ok : null; };
ok(rangeOk(item(R), run({ from: '2026-08-01', to: '2026-08-31' })) === true, '1 起止都对：过');
ok(rangeOk(item(R), run({ from: '上月' })) === true || rangeOk(item(R), run({ from: '上月', to: '上月' })) === true, '2 人话词「上月」按纯函数换算对：过');
ok(rangeOk(item(R), run({ from: '2026-08-01', to: '2026-08-30' })) === false, '3 终止日差一天：判错');
ok(rangeOk(item(R), run({ from: '2026-08-02', to: '2026-08-31' })) === false, '4 起始日差一天：判错');
ok(rangeOk(item(R), run({ from: '2026-08-01' })) === false, '5 多日区间缺 to：判错');
ok(rangeOk(item(R), run({})) === false, '6 日期一个都没给：判错');
ok(rangeOk(item(R), run({ from: '本周', to: '本周' })) === false, '7 人话词换成别的区间：判错');
ok(rangeOk(item({ from: '2026-09-18', to: '2026-09-18' }), run({ from: '2026-09-18' })) === true, '8 单日只给起日：过');
// 反证：标准区间被算错（to 多一天），而调用其实是对的 → 必须红
ok(rangeOk(item({ from: '2026-08-01', to: '2026-09-01' }), run({ from: '2026-08-01', to: '2026-08-31' })) === false, '9 标准区间算错（to 多一天）：调对的也判错，逼人发现出题算错');
const old = item(undefined); delete old.exp.range;
ok(rangeOk(old, run({})) === null, '10 没带区间的旧题：不多出 range 项');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
