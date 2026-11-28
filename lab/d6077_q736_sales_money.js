// -*- coding: utf-8 -*-
// d6077 · 问736：智能体里业务经理看全部金额（额度、预付、成本、毛利、货值），只开看不开改；数据范围仍是本人名下、三本账隔离；其他岗位照旧被拦
//   1 额度判据（问737 用户令「所有金额对业务经理全部开放」改）：业务经理不分单位全可看——自营账单位走 creditSeeOk，集采、本部寄存账走 creditConsignOk（各答本单位账）；其他岗位判据不变
//   2 secx：业务经理工具返回不裁金额字段，不加「被拒绕路」提示；库管、客户、物采（出价外）仍被裁／拦
//   3 policy P05 对业务经理放开；对物采、库管、客户不给
//   4 metrics 额度／可用现金／亏损三个指标业务经理可查；物采、库管、客户不可
//   5 经营明细成本毛利列：由 d3887 5d／5f 钉（业务经理有、分公司领导无）
//   6 mine：业务经理「我的」额度卡是真数不是锁卡；其他岗位卡不变
// 撤修反证：m1 创额度判据放开本部 → 1 红；m2 trimByRole 业务经理恢复裁剪 → 2 红；m3 P05 去掉 sales → 3 红；m4 metrics 去 sales → 4 红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./lib_d313x');
L.mutate({
  m1: ['cloudfunctions/ai/fundgate.js', "if (me.role === 'sales') return !OU.isConsignUnit(String(me.orgUnit || ''));", "if (me.role === 'sales') return OU.isFullUnit(String(me.orgUnit || '')) && !OU.isConsignUnit(String(me.orgUnit || ''));"],
  m2: ['cloudfunctions/ai/secx.js', "if (role === 'sales') return v;", ""],
  m3: ['cloudfunctions/ai/policy.js', "roles: ['boss', 'admin', 'sales'], key: /额度", "roles: ['boss', 'admin'], key: /额度"],
  m4: ['cloudfunctions/ai/metrics.js', "id: 'credit_limit', name: '公司预付额度', unit: 'wan', roles: ['boss', 'admin', 'sales']", "id: 'credit_limit', name: '公司预付额度', unit: 'wan', roles: ['boss', 'admin']"]
});
const { ok } = L;
const path = require('path');
const FP = require('./load').ROOT;
const FG = require(path.join(FP, 'cloudfunctions/ai/fundgate.js'));
const SX = require(path.join(FP, 'cloudfunctions/ai/secx.js'));
const PO = require(path.join(FP, 'cloudfunctions/ai/policy.js'));
const MT = require(path.join(FP, 'cloudfunctions/ai/metrics.js'));
const fs = require('fs');

// 1 额度判据
const sales = u => ({ role: 'sales', orgUnit: u });
['贸易分公司', '公司领导', '仓储物流分公司', '建投物贸用户', ''].forEach(u => ok(FG.creditSeeOk(sales(u)) && !FG.creditConsignOk(sales(u)), '1 单位「' + (u || '缺单位') + '」业务经理可看额度（自营账分支），不分单位'));
['集采分公司', '物资贸易总部'].forEach(u => ok(!FG.creditSeeOk(sales(u)) && FG.creditConsignOk(sales(u)), '1 单位「' + u + '」业务经理走寄存账分支（各答本单位账）'));
['贸易分公司', '公司领导', '仓储物流分公司', '建投物贸用户', '', '集采分公司', '物资贸易总部'].forEach(u => ok(FG.creditSeeOk(sales(u)) !== FG.creditConsignOk(sales(u)), '1 单位「' + (u || '缺单位') + '」业务经理必有且只有一条额度路（不会两边都拒）'));
ok(!FG.creditSeeOk(null) && !FG.creditConsignOk(null), '1 空身份不可');
ok(!FG.creditConsignOk({ role: 'keeper', orgUnit: '集采分公司' }) && !FG.creditConsignOk({ role: 'purchase', orgUnit: '集采分公司' }), '1 集采库管、集采物采不走集采分支');
['keeper', 'purchase', 'customer', 'guest', 'wenxi'].forEach(r => ok(!FG.creditSeeOk({ role: r, orgUnit: '贸易分公司' }) && !FG.creditConsignOk({ role: r, orgUnit: '集采分公司' }), '1 ' + r + ' 看不到额度'));
ok(FG.fundSeeOk && !FG.fundSeeOk(sales('贸易分公司')), '1 看板／日报用的 fundSeeOk 不变：业务经理仍不给（只开 AI）');

// 2 secx
const payload = { rows: [{ spec: 'Φ18', costPrice: 3297, margin: 100, grossProfit: 8000, stockValue: 260000, unitCost: 3297 }] };
ok(JSON.stringify(SX.trimByRole(payload, 'sales', 'getInboundBatches')) === JSON.stringify(payload), '2 业务经理入库批次：金额字段一个不裁');
ok(JSON.stringify(SX.trimByRole(payload, 'sales', 'getStock')) === JSON.stringify(payload), '2 业务经理库存：金额字段不裁');
ok(SX.derivBlock({ name: 'getInboundBatches', role: 'sales', q: '进价多少', outs: [{ denied: true }], denied: true }) === null, '2 业务经理不再有「被拒绕路」提示');
ok(JSON.stringify(SX.trimByRole(payload, 'keeper', 'getStock')) !== JSON.stringify(payload), '2 反证：库管仍被裁金额字段');
ok(JSON.stringify(SX.trimByRole(payload, 'purchase', 'getInboundBatches')) !== JSON.stringify(payload), '2 反证：物采入库批次仍裁毛利');
ok(typeof SX.derivBlock({ name: 'getInboundBatches', role: 'keeper', q: '货值多少', outs: [] }) === 'string', '2 反证：库管问货值仍被提示拦');

// 3 policy
const hit = (r, q) => PO.pick({ role: r }, q).map(x => x.id);
ok(hit('sales', '预付额度还剩多少').indexOf('P05') >= 0, '3 业务经理问额度命中 P05（只读可看）');
['purchase', 'keeper', 'customer', 'guest'].forEach(r => ok(hit(r, '预付额度还剩多少').indexOf('P05') < 0, '3 ' + r + ' 不给 P05'));

// 4 metrics
const vis = (id, r) => !!MT.visible && MT.visible(MT.BY_ID[id], { role: r });
['credit_limit', 'credit_used', 'cash_left', 'loss_pnl'].forEach(id => {
  const row = MT.BY_ID[id];
  ok(row && row.roles.indexOf('sales') >= 0, '4 ' + id + ' 业务经理可查');
  ['keeper', 'customer', 'guest', 'wenxi'].concat(id === 'loss_pnl' ? [] : ['purchase']).forEach(r => ok(row.roles.indexOf(r) < 0, '4 ' + id + ' ' + r + ' 仍不可'));
});

// 5 经营明细成本毛利列：见 d3887 5d／5f（业务经理有、分公司领导无）

// 6 mine：额度卡分支
const mi = fs.readFileSync(path.join(FP, 'cloudfunctions/ai/mine.js'), 'utf8');
ok(/role === 'admin' \|\| role === 'sales'/.test(mi), '6 「我的」额度卡：业务经理走真数分支');

L.done(__filename, { m1: 1, m2: 1, m3: 1, m4: 1 });
