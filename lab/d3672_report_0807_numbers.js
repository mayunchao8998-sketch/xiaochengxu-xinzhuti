// -*- coding: utf-8 -*-
// 问094-8-07：Fable 7-50 查出的数字口径——1-05 资金成本只扣一次且符号同向、1-03 不混两种占比、F3「+−」双符号、X14 合计 5,562.00、1-10e 占用 62.11
const assert = require('assert'), fs = require('fs');
const DT = require('../miniprogram/pages/report/detail.js');
let n = 0; const ok = (c, m) => { assert(c, m); n++; console.log('  ✅ ' + m); };
const base = { ready: true, summary: { grossFen: 11418710, saleFen: 90000000, cogsFen: 78581290, fundingFen: 446319, afterFundingFen: 10972391, quantityMilli: 100000, pendingMilli: 0 },
  comparison: { grossFen: 11000000, saleFen: 80000000, cogsFen: 69000000, quantityMilli: 80000 }, specs: [], detail: { customers: [], pendRows: [] }, inventory: {} };
const v = { factors: { cells: [{ id: 'vol', k: '量', v: '', fen: 1 }, { id: 'price', k: '价', v: '', fen: 1 }, { id: 'cost', k: '成本', v: '', fen: 1 }] } };
// 1-05
const af = DT.build(base, v, 'after');
ok(af.seg1.map(x => x.v).join('|') === '114,187.10|4,463.19|109,723.91', '1-05 毛利 114,187.10 − 资金成本 4,463.19 ＝ 收益 109,723.91，资金成本为正数不带负号');
ok(Math.round((114187.10 - 4463.19) * 100) === 10972391 && !/−4,463\.19|\+4,463\.19/.test(JSON.stringify(af)), '1-05 资金成本只出现一次且无正负号分歧');
const lg = DT.build(base, v, 'ledger');
ok(lg.seg1[1].v === '109,723.91' && lg.seg1[2].v === '−4,463.19' && lg.why.cells.length === 1 && lg.why.cells[0].v === '4,463.19', '1-05 与两本账同一个保本价收益 109,723.91，差额 −4,463.19 是唯一一次扣资金成本');
// 1-03
const tn = DT.build(base, v, 'tons');
ok(!/占比|占增量|占总/.test(JSON.stringify(tn)), '1-03 出库吨半屏不并列两种占比（数格与句子不再各用一个口径）');
// F3 +−
const mk = (g1, s1, g0, s0) => Object.assign({}, base, { summary: Object.assign({}, base.summary, { grossFen: g1, saleFen: s1 }), comparison: { grossFen: g0, saleFen: s0, cogsFen: 0, quantityMilli: 1 } });
let all = '';
[[2943419, 93333000, 2943400, 93333000], [2943400, 93333000, 2943419, 93333000], [3, 100, 3, 100], [-5, 100, 0, 100], [4, 1000, 0, 1000]].forEach(a => { ['gross', 'rate', 'tons', 'sale', 'after', 'ledger'].forEach(k => { const o = DT.build(mk.apply(null, a), v, k); all += JSON.stringify(o); }); });
ok(!/\+−|−\+|\+\+|−−/.test(all), 'F3 各类半屏任何输入下都没有「+−」「−+」双符号');
// 反证：旧写法（符号取未舍入的差）在同一输入下会得到带负号的 0.0
const a0 = 2943400 * 100 / 93333000, b0 = 2943419 * 100 / 93333000, dOld = (x, y) => (x - y > 0 ? '+' : (x - y < 0 ? '−' : '')) + Math.abs(Math.round(x * 10) / 10 - Math.round(y * 10) / 10).toFixed(1);
ok(dOld(a0, b0) === '−0.0', '反证：旧写法在 F3 同输入下得 −0.0（符号跟未舍入差），新写法得 0.0');
ok(DT.build(mk(2943419, 93333000, 2943400, 93333000), v, 'rate').seg1[2].v === '0.0' && DT.build(mk(2943400, 93333000, 2943419, 93333000), v, 'rate').seg1[2].v === '0.0', 'F3 差 0.0 个百分点显示 0.0（无符号）');
// 1-10e
const fdr = JSON.parse(JSON.stringify(base)); fdr.detail.fundDetail = { usedFen: 518000000, limitFen: 834000000, occupancyPct: 518000000 / 834000000 * 100, specs: [] };
const fd = DT.build(fdr, v, 'fund');
ok(fd.seg1.map(x => x.v).join('|') === '518.000|834.000|62.11', '1-10e 已用 518.000｜额度 834.000｜占用 62.11（5,180,000 ÷ 8,340,000）');
// X14
const src = fs.readFileSync(__dirname + '/../miniprogram/pages/report/index.js', 'utf8');
const m = {}; new Function('m', src.replace(/^[\s\S]*?(const grp[\s\S]*?const yuan2 = [^\n]*\n)[\s\S]*$/, '$1') + '; m.yuan2 = yuan2; m.grp = grp;').call(null, m);
ok(m.yuan2 && m.yuan2(381240 + 145560 + 29400) === '5,562.00', 'X14 3,812.40＋1,455.60＋294.00 的合计显示 5,562.00（分合计，不是各行取整后再加）');
ok(m.yuan2(381240 + 145560) === '5,268.00', 'X14 待确认两单 5,268.00');
console.log('d3672 通过 ' + n + ' 项');
