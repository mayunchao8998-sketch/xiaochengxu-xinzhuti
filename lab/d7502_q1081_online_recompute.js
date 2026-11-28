'use strict';
// -*- coding: utf-8 -*-
// 问1081 方案 A · 线上数据独立重算对照（只读本地已拉取的 JSON，不连库；输出不含姓名电话，只列单号和规格）。
// 用法：node lab/d7502_q1081_online_recompute.js [目录]；目录缺文件时打印「没验：等线上数据」并退出 0。
const fs = require('fs'), path = require('path');
const API = path.join(__dirname, '..', 'cloudfunctions', 'api');
const P = require(path.join(API, 'price.js')), K = require(path.join(API, 'kpi.js'));
const LIB = require('./d7500_q1081_recompute_lib.js');
const dir = process.argv[2] || '/Volumes/尿袋/草稿/问1081/线上';
const files = ['orders_001.json', 'orders_002.json'].map(f => path.join(dir, f)).filter(f => fs.existsSync(f));
if (!files.length) { console.log('没验：等线上数据'); process.exit(0); }
let orders = []; files.forEach(f => { const j = JSON.parse(fs.readFileSync(f, 'utf8')); orders = orders.concat(Array.isArray(j) ? j : (j.data || j.orders || [])); });
const seen = {}; orders = orders.filter(o => o && o.code && !seen[o.code] && (seen[o.code] = 1));
let pass = 0, fail = 0, nov = 0; const out = [];
const rec = (c, m) => { if (c) pass++; else { fail++; out.push('  不一致 ' + m); } };
const ASOF = '2026-12-31';
const live = orders.filter(o => o.voided !== true);
console.log('单据 ' + orders.length + '，有效 ' + live.length + '，账本值：' + JSON.stringify(live.reduce((m, o) => { const k = o.stockOwner || '(空=自营)'; m[k] = (m[k] || 0) + 1; return m; }, {})));
const unsettledIn = live.filter(o => o.mode === 'in').reduce((n, o) => n + (o.items || []).filter(it => it.settled !== true).length, 0);
console.log('未结算入库行 ' + unsettledIn + '（这些行成本要价目表，离线重算不可验，列为没验）');
// 只对「全部入库行已结算」的规格逐规格对照
const r = LIB.recompute(live, { book: '', asOf: ASOF });
console.log('重算：不支持（订正）' + r.unsupported.length + ' 单；坏行 ' + r.badRows.length + '：' + JSON.stringify(r.badRows.slice(0, 5)));
const keysUnsettled = {}; live.forEach(o => { if (o.mode === 'in') (o.items || []).forEach(it => { if (it.settled !== true) keysUnsettled[LIB.normSpec(it.spec)] = 1; }); });
const prod = P.stockRemain(live.map(o => Object.assign({}, o, { stockOwner: '' })), {}, ASOF);
Object.keys(r.specs).forEach(k => {
  if (keysUnsettled[k]) { nov++; return; }
  const l = LIB.pageLeft(r, k), p = prod[k] || { weight: 0, cost: 0, over: 0 };
  rec(p.weight === Number(l.leftM) / 1000 && p.cost === Number(l.fen) / 100 && p.over === Number(l.overM) / 1000, k + ' 页面 ' + p.weight + '吨/' + p.cost + '元/超' + p.over + ' vs 重算 ' + Number(l.leftM) / 1000 + '吨/' + Number(l.fen) / 100 + '元/超' + Number(l.overM) / 1000);
});
// 期间毛利：全时段，规格集合只含全结算规格不好拆，故只在无未结算入库行时比
if (!unsettledIn) {
  const k = K.periodKpi(live, {}, '2000-01-01', ASOF);
  const cogs = r.outs.concat(r.direct).reduce((n, X) => n + X.cogsFen, 0n), sale = r.outs.concat(r.direct).reduce((n, X) => n + X.okSaleFen, 0n);
  rec(k.ready !== false, '期间指标 ready=' + k.ready + ' ' + (k.code || ''));
  if (k.ready !== false) { rec(Math.round(k.cost * 100) === Number(cogs), '期间成本 ' + k.cost + ' vs 重算 ' + Number(cogs) / 100); }
} else nov++;
console.log('逐规格对照：过 ' + pass + ' 不一致 ' + fail + ' 没验 ' + nov);
// 异常表
const neg = [], tail = [], bad3 = [];
Object.keys(r.specs).forEach(k => { const S = r.specs[k]; if (S.unmatchedM > 0n) neg.push(k + ' 待核超出 ' + Number(S.unmatchedM) / 1000 + ' 吨（入 ' + Number(S.inM) / 1000 + '，出 ' + Number(S.outM) / 1000 + '）'); if (S.rawLeftM > 0n && S.rawLeftM < 1000n) tail.push(k + ' 尾 ' + Number(S.rawLeftM) / 1000 + ' 吨'); });
live.forEach(o => (o.items || []).forEach((it, i) => { if (o.mode === 'in' && it.costAmountNoTax !== undefined && it.tax !== undefined && Math.round((Number(it.costAmountNoTax) + Number(it.tax)) * 100) !== Math.round(Number(it.costAmount) * 100)) bad3.push(o.code + '#' + i); }));
const conf = []; live.forEach(o => { if (o.mode === 'in') (o.items || []).forEach((it, i) => { if (it.settled === true && Number(it.costAmount) > 0 && Number(it.costPrice) > 0 && Math.abs(Number(it.costAmount) - Number(it.costPrice) * Number(it.weight)) > 0.01) conf.push(o.code + '#' + i + ' 入库吨' + it.weight + ' 结算吨' + it.settleQty + ' 单价' + it.costPrice + ' 金额' + it.costAmount); }); });
console.log('入库行金额≠单价×入库吨（成本冲突，出库被置待核）' + conf.length + '：' + conf.join('；'));
console.log('超出未配上规格 ' + neg.length + '：' + neg.join('；'));
console.log('0～1 吨尾层规格 ' + tail.length + '：' + tail.join('；'));
console.log('入库行三字段不闭合（不含税＋税≠含税）' + bad3.length + '：' + bad3.slice(0, 20).join(' '));
console.log(out.join('\n'));
console.log('线上对照 过 ' + pass + ' 不一致 ' + fail + ' 没验 ' + nov);
process.exit(fail ? 1 : 0);
