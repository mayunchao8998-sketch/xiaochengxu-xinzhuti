// -*- coding: utf-8 -*-
// d6064 · 问666 ①：G18 主销规格不写死，按本单位近 30 天出库吨数最大的规格定（三家各一本账）
//   取数走 asst.answer(outbound) 的单位隔离范围 + askfirst.mainSpecOf 按品类挑最大
//   1 集采领导取集采账（Φ16 最大）、本部领导取本部账（Φ18 最大）、公司领导取自营账（Φ20 最大），各取各自；近 30 天以外的大单不算
//   2 本单位 30 天内没有出库 → 空表，走势类 detect 退回问规格，不退回静态表
//   3 detect 用 ctx.mainSpec：本单位主销不在候选里 → 仍反问
// 反证：D6064_MUT=static（mainSpecOf 改回静态表）、D6064_MUT=nounit（data.ledgerUnit 恒空，不分单位）、D6064_MUT=noctx（detect 不看 ctx.mainSpec）各自必须变红
// 末行「共 N 项，通过 M，失败 K」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MUTS = {
  static: ['askfirst.js', "return Object.keys(out).reduce((a, k) => { a[k] = out[k].name; return a; }, {});", "return { 螺纹钢: 'Φ18×12000', 盘螺: '盘螺Φ8' };"],
  nounit: ['data.js', "function ledgerUnit(me) {", "function ledgerUnit(me) { return '';"],
  noctx: ['askfirst.js', "!AGG_RE.test(q) && ctx.mainSpec)", "!AGG_RE.test(q) && false)"]
};
const MUT = process.env.D6064_MUT || '';
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t; if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); } hit = true; return t.replace(m[1], m[2]); };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + m[0]); });
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const data = require(path.join(AI, 'data.js')), asst = require(path.join(AI, 'assistant.js')), af = require(path.join(AI, 'askfirst.js'));
const OU = require(path.join(AI, 'orgunits.js'));
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const JC = OU.CS_UNIT, BU = '物资贸易总部', TOP = '公司领导', TODAY = '2026-11-07';
const it = (spec, w) => [{ spec, weight: w, pieces: 1 }];
const mk = (id, unit, date, spec, w) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date, items: it(spec, w) }, unit === TOP ? { orgUnit: TOP } : { stockOwner: unit, orgUnit: unit });
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.orders = [
  mk('j1', JC, '2026-10-20', 'Φ16×12000', 30), mk('j2', JC, '2026-10-25', 'Φ18×12000', 5), mk('j3', JC, '2026-08-01', 'Φ25×12000', 900),
  mk('b1', BU, '2026-10-22', 'Φ18×12000', 40), mk('b2', BU, '2026-10-28', 'Φ16×12000', 8), mk('b3', BU, '2026-08-02', 'Φ16×12000', 800),
  mk('t1', TOP, '2026-10-30', 'Φ20×12000', 60), mk('t2', TOP, '2026-10-30', 'Φ18×12000', 7)
];
S.prices = []; S.plans = [];
const me = (role, unit) => ({ _openid: 'o-' + role + unit, role, status: 'active', orgUnit: unit, name: '测试' + role });
const envOf = who => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(who), ownOrders: () => data.scopedOrders(who), asOf: () => '' });
const mainOf = async who => { const ro = await asst.answer(who, 'outbound', { from: af.addDays(TODAY, -29), to: TODAY }, TODAY, envOf(who)); return ro && !ro.refused && ro.data ? af.mainSpecOf(ro.data.bySpec) : null; };
const D = (q, ms) => af.detect(q, { role: 'boss' }, { allowed: ['getPriceHistory'], today: TODAY, staff: [], custNames: [], history: [], mainSpec: ms });
(async () => {
  const mj = await mainOf(me('boss', JC)), mb = await mainOf(me('boss', BU)), mt = await mainOf(me('boss', TOP));
  ok(mj && mj['螺纹钢'] === 'Φ16×12000', '1 集采领导取集采账：Φ16×12000（实得 ' + JSON.stringify(mj) + '）');
  ok(mb && mb['螺纹钢'] === 'Φ18×12000', '1b 本部领导取本部账：Φ18×12000（实得 ' + JSON.stringify(mb) + '）');
  ok(mt && mt['螺纹钢'] === 'Φ20×12000', '1c 公司领导取自营账：Φ20×12000（实得 ' + JSON.stringify(mt) + '）');
  S.orders = S.orders.filter(o => o._id.indexOf('b') !== 0 || o._id === 'b3');
  const m0 = await mainOf(me('boss', BU));
  ok(!!m0 && Object.keys(m0).length === 0, '2 本单位近 30 天没出库：空表（实得 ' + JSON.stringify(m0) + '）');
  const r0 = D('螺纹这周价格走势', m0);
  ok(!!r0 && !!r0.pick && r0.pick.lead === '查哪个规格？' && !r0.narrow, '2b 空表时走势类退回问规格，不退回静态表');
  const r1 = D('螺纹这周价格走势', mj);
  ok(!!r1 && !!r1.narrow && r1.narrow.spec === 'Φ16×12000' && /本单位近 30 天出库最多的规格 Φ16×12000/.test(r1.narrow.lead), '3 detect 用本单位主销规格并在首句写明');
  const r2 = D('螺纹18这周价格走势', { 螺纹钢: 'Φ25×12000' });
  ok(!!r2 && !!r2.pick && !r2.narrow, '3b 问句点了直径、本单位主销不是这个直径：不硬套，仍反问');
  const r3 = D('螺纹这周价格走势', { 螺纹钢: 'Φ18×9000' });
  ok(!!r3 && !!r3.narrow && r3.narrow.spec === 'Φ18×9000', '3c 没点直径时本单位主销可以是 9 米规格（不限于候选四个）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
