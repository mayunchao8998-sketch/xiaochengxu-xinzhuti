// -*- coding: utf-8 -*-
// d8093 · 问1228-04-03：行情分析备料里程序算好价差（最新价减前各日价），稿里「比 10-26 低 80 元」的 80 才对得上备料
'use strict';
const B = require('../cloudfunctions/marketBrief/brief.js');
let bad = 0; const ok = (n, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + n + ' ' + m); if (!c) bad++; };
const days = ['2026-11-12', '2026-11-13', '2026-11-16', '2026-11-17', '2026-11-18'];
const mills = [3045, 3030, 3000, 2970, 2965];
const prices = days.map((d, i) => ({ _id: 'p' + i, date: d, items: [{ diameter: 20, category: '螺纹钢', mill: mills[i] }] }));
const part = B.pricesPart(prices, '2026-11-18');
const row = part[0], diffs = (row && row['最新价比前各日']) || [];
ok('1', diffs.length === 4 && diffs[0]['最新价减该日价元'] === -80 && diffs[3]['最新价减该日价元'] === -5, '备料带每个前日的价差（-80、-5）：' + JSON.stringify(diffs.slice(0, 1)));
const prep = { 挂牌价: part, 库存出货: [], 行情数据: [], 经营与库龄: [], 观点: [] };
const doc = { layers: [{ n: 1, name: 'x', head: 'x', cells: [{ k: '比 11-12 低', v: 80 }, { k: '编的', v: 81 }] }] };
const r = B.vetStruct(doc, prep, true);
const kept = (r.doc && r.doc.layers && r.doc.layers[0].cells || []).map(c => c.v);
ok('2', kept.indexOf(80) >= 0 && kept.indexOf(81) < 0, '价差 80 进得了备料池，编的 81 进不去：' + JSON.stringify(kept));
const prep0 = { 挂牌价: part.map(x => ({ spec: x.spec, 近20个工作日建龙挂牌价: x['近20个工作日建龙挂牌价'] })), 库存出货: [], 行情数据: [], 经营与库龄: [], 观点: [] };
const k0 = (B.vetStruct(doc, prep0, true).doc.layers[0].cells || []).map(c => c.v);
ok('3', k0.indexOf(80) < 0, '反证：备料里没有价差，80 就找不到（红）：' + JSON.stringify(k0));
console.log(bad ? '❌ d8093 ' + bad + ' 项不过' : '✅ d8093 全过'); process.exit(bad ? 1 : 0);
