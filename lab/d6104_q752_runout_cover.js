// -*- coding: utf-8 -*-
// d6104 · 问752 · 数对说错层（核对层）：「按日均出库能卖多少天／按近期出货速度还能撑几天」只调了 getRunout，
//   解题单把「出库」当成没核上，程序换成出库流水，正确的「约 20 天」被冲掉（真调 Z6d7f86、Z9fa373 std 缺 20）。
//   通用做法：解题单里「撑几天／能卖多少天」类问法的对象只算「库存」（出库只是算它的速率）。撤修反证：撤回后本演练变红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6104_q752_runout_cover.js
'use strict';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const BASE = require('./_q677_base.js'); const isRevert = BASE.install();
const { S } = require('./load');
const R = path.join(__dirname, '..');
const SOL = require(path.join(R, 'cloudfunctions/ai/solve239.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + m); if (!c) bad++; };
const TODAY = '2026-09-20';
const outs = [{ tool: 'getRunout', args: { spec: 'Φ18×9000' }, result: { text: 'Φ18×9000 在库 83.750 吨，按近 14 天日均出库 4.089 吨，能卖约 20 天。', table: [], data: {} } }];
const miss = q => { const sol = SOL.solve(q, { today: TODAY }); const r = SOL.check(sol, outs, { getRunout: {} }); return (r && r.miss) || []; };
['Φ18×9000按近两周日均出库，在库能卖多少天', 'Φ18×9000按近期出货速度还能撑几天', 'Φ18×9000还能撑几天'].forEach(q => {
  const m = miss(q); ok(m.length === 0, '只调 getRunout 不判缺项：' + q + (m.length ? ' → ' + JSON.stringify(m) : ''));
});
// 不放宽：问纯出库流水、只给了 getRunout，照旧要判没核上
const m2 = miss('Φ18×9000昨天出了多少吨'); ok(m2.length > 0, '纯出库问法只给 getRunout 仍判没核上（不放宽）');
console.log(bad ? '\u274c 失败 ' + bad : '\u2705 全部通过');
if (!isRevert) {
  const x = BASE.patchProof([{ file: 'cloudfunctions/ai/solve239.js', from: "if (/撑几天|撑多久|够卖|能卖多少天|可撑|卖几天/.test(t)) return ['库存'];", to: '' }], __filename);
  console.log((x.red ? '  \u2705 ' : '  \u274c ') + '撤修反证：撤回解题单收窄必须变红（' + x.fails + ' 条断言红）'); if (!x.red) bad++;
}
process.exit(bad ? 1 : 0);
