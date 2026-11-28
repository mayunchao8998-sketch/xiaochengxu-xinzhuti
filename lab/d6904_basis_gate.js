// -*- coding: utf-8 -*-
// d6904 · 问901 第 8.4 节：跨口径不混比（basisgate.apply，纯函数）。REVERT=1 把闸改成原样，应变红。
const path = require('path');
const BG = require(path.join(__dirname, '../cloudfunctions/ai/basisgate.js'));
const A = process.env.REVERT ? (t) => ({ text: t, n: 0, mixed: false }) : BG.apply;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const live = (f, t, as) => ({ tool: 'getBizSummary', result: { text: 'x', data: { from: f, to: t, asOf: as } } });
const seal = (f, t, src) => ({ tool: 'getBizSummary', result: { text: 'x', data: { from: f, to: t, src } } });
let r = A('本月毛利 12.000 万元，比上周封存版多了 3.000 万元。上周毛利 9.000 万元。', [live('2026-11-01', '2026-11-11', '11-11 09:00'), seal('2026-11-03', '2026-11-09', '周报封存第 1 版')]);
ok(r.mixed && r.n === 1 && !/多了/.test(r.text) && /不能直接相比/.test(r.text) && /实时版 2026-11-01 至 2026-11-11（11-11 09:00/.test(r.text) && /封存版 2026-11-03 至 2026-11-09（周报封存第 1 版/.test(r.text), '1 实时对封存：比较句撤，各自口径列出');
r = A('本月毛利 12.000 万元，比上月多了 3.000 万元。', [live('2026-10-01', '2026-10-31', 'a'), live('2026-11-01', '2026-11-30', 'b')]);
ok(r.mixed === false && r.n === 0 && /口径：/.test(r.text) && /比上月多了/.test(r.text), '2 同类同天数（整月对整月可比，不撤，带口径）');
r = A('本月毛利比上月多了 3.000 万元。', [live('2026-10-01', '2026-10-31', 'a'), live('2026-11-01', '2026-11-11', 'b')]);
ok(r.mixed && r.n === 1, '3 十月整月对十一月只过 11 天（月初至今）：不可比，撤');
console.log('d6904：' + (bad ? '有红 ' + bad : '全绿')); process.exit(bad ? 1 : 0);
