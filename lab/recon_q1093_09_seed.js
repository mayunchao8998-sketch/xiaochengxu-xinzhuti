// -*- coding: utf-8 -*-
// 问1093-09 退回一：拿种子夹具（g56_fixture：真 weeklyreport.build 封存＋ai/ledgerdraft.facts）的页面数，
// 与 recon_q1093_09_ledger.js 从原始入库／出库独立先进先出重算的数逐分对。只读，不碰云端。
// 反证 MUT=1：把重算的原始数据改一分（一张入库成本 +0.01 元），必须变红。
'use strict';
const path = require('path');
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const F = require('./g56_fixture'), R = require('./recon_q1093_09_ledger.js'), LD = require('../cloudfunctions/ai/ledgerdraft.js');
const MUT = process.env.MUT === '1';
const orders = F.orders();
const ins = orders.filter(o => o.mode === 'in').map(o => ({ date: o.date, spec: o.items[0].spec, milli: Math.round(o.totalWeight * 1000), costFen: Math.round(o.items[0].costAmount * 100) + (MUT && o._id === 'A' ? 1 : 0) }));
const outs = orders.filter(o => o.mode === 'out' && o.date >= '2026-10-05' && o.date <= '2026-10-11').map(o => ({ date: o.date, code: o.code, spec: o.items[0].spec, milli: Math.round(o.totalWeight * 1000), saleFen: Math.round(o.items[0].saleAmount * 100) }));
const marks = {}; F.prices().forEach(p => { marks[`Φ${p.diameter}×${p.diameter === 16 ? 9000 : 12000}`] = p.mill * 100 - 103 * 100; });
const page = LD.facts(F.sealed({ orders }), null);
const pg = { saleFen: page.saleFen, cogsFen: page.cogsFen, grossFen: page.grossFen, pendingMilli: page.pendingMilli, dropFen: page.drop.totalFen, lossN: page.loss.length };
const mine = R.recompute({ ins, outs, marks });
console.log('页面 ' + JSON.stringify(pg)); console.log('重算 ' + JSON.stringify(mine));
const bad = R.compare(mine, pg);
console.log(bad.length ? '✗ 不一致 ' + bad.length + ' 项：' + bad.join('；') : '✅ 种子夹具：页面与重算逐分一致（6 项）');
process.exit(bad.length ? 1 : 0);
