// -*- coding: utf-8 -*-
// d3973 · 问199-辛1～辛3 · 两单位（集采分公司、物资贸易总部）的人在 AI 里只看本单位寄存账
//   辛1 起草计划的在库闸（draftGate）：两单位的人用本单位寄存单校验，自营吨数一个不给
//   辛2 快捷问题「库存」程序直答（asst.answer 的 stock，也是 getStock 工具的取数）：只出本单位寄存吨数
//   辛3 agentContext 里「库存是全公司的」：两单位的领导换成同长度的「库存是本单位的」，取数与之同步
//   寄存货不涉及任何资金：本账取数里没有任何钱字段，输出里不出现钱数
//   不变的人：杨晓锋（公司领导）、公司领导、贸易分公司业务经理——输出与「改前」逐字相同（改前＝把本次改动全还原的同口径基线）
//   反证：把 data.ledgerUnit 改成恒空，两单位断言必须变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d3973_ai_two_units.js
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { S } = require('./load');
const ROOTP = path.join(__dirname, '..');
const OU = require(path.join(ROOTP, 'cloudfunctions/ai/orgunits.js'));
const data = require(path.join(ROOTP, 'cloudfunctions/ai/data.js'));
const asst = require(path.join(ROOTP, 'cloudfunctions/ai/assistant.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BU = '物资贸易总部', MY = '贸易分公司', TOP = '公司领导';
const SPEC = 'Φ16×12000';
const TODAY = '2026-10-30';
const t3 = x => (Math.round(Number(x) * 1000) / 1000).toFixed(3);
// 三本账：自营入 100 出 42（在库 58，草稿单行吨数上限 60 以内）；集采寄存入 50 出 10（在库 40）；本部寄存入 20（在库 20）。寄存单里故意带钱字段，核它们进不来
const money = { costPrice: 3100, costAmount: 3100 * 50, salePrice: 3900, saleAmount: 3900 * 10, settled: true };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.orders = [
    { _id: 'z-in', code: 'RK-Z', mode: 'in', date: '2026-10-01', items: [{ spec: SPEC, weight: 100, settled: true, costPrice: 3000, costAmount: 300000 }] },
    { _id: 'z-out', code: 'CK-Z', mode: 'out', wxStatus: 'done', date: '2026-10-05', orgUnit: TOP, items: [{ spec: SPEC, weight: 42, salePrice: 4000, saleAmount: 168000 }] },
    { _id: 'j-in', code: 'RK-J', mode: 'in', date: '2026-10-02', stockOwner: JC, orgUnit: JC, price: 3100, amount: 155000, totalAmount: 155000, items: [Object.assign({ spec: SPEC, weight: 50, pieces: 25 }, money)] },
    { _id: 'j-out', code: 'CK-J', mode: 'out', wxStatus: 'done', date: '2026-10-06', stockOwner: JC, orgUnit: JC, salesOpenid: 'o-js', items: [Object.assign({ spec: SPEC, weight: 10, pieces: 5 }, money)] },
    { _id: 'j-void', code: 'CK-JV', mode: 'out', date: '2026-10-07', stockOwner: JC, orgUnit: JC, voided: true, items: [{ spec: SPEC, weight: 9, pieces: 4 }] },
    { _id: 'b-in', code: 'RK-B', mode: 'in', date: '2026-10-03', stockOwner: BU, orgUnit: BU, items: [{ spec: SPEC, weight: 20, pieces: 10 }] }
  ];
  S.prices = []; S.plans = [];
}
const me = (role, unit, extra) => Object.assign({ _openid: 'o-' + role + unit, role, status: 'active', orgUnit: unit, name: '测试' + role }, extra || {});
const PEOPLE = {
  集采领导: me('boss', JC), 集采业务经理: me('sales', JC, { _openid: 'o-js' }), 集采物采: me('purchase', JC), 集采库管: me('keeper', JC),
  本部业务经理: me('sales', BU), 本部领导: me('boss', BU)
};
const SAME = { 杨晓锋: me('boss', TOP, { name: '杨晓锋' }), 公司领导: me('boss', TOP), 贸易分公司业务经理: me('sales', MY), 贸易分公司领导: me('boss', MY), 运维: me('admin', TOP) };
const envOf = who => ({ orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], ledgerOrders: () => data.ledgerOrders(who), asOf: () => '' });
const MONEY_RE = /[¥￥]|元|万元|单价|金额|货值|成本|毛利|\d+\.\d{2}(?!\d)/;
const own = { all: 58, ch: 40, bu: 20 };
async function stockOf(who) { return asst.answer(who, 'stock', {}, TODAY, envOf(who)); }
async function draftOf(who, w) { return asst.answer(who, 'planDraft', { rows: [{ spec: SPEC, weight: w }]}, TODAY, envOf(who)); }
const dump = o => JSON.stringify(o);
async function runAll() {
  const res = {};
  seed();
  for (const [n, who] of Object.entries(PEOPLE)) {
    const want = (who.orgUnit === JC) ? 40 : 20, other = (who.orgUnit === JC) ? [58, 20] : [58, 40];
    const r = await stockOf(who);
    const row = (r.table || []).find(x => x.规格 === SPEC) || {};
    res[n + '.库存吨'] = { c: String(row.在库吨) === t3(want) && r.text.indexOf('在库 ' + t3(want) + ' 吨') >= 0, m: n + ' 库存直答只出本单位 ' + t3(want) + ' 吨（实得「' + r.text + '」表 ' + dump(r.table) + '）' };
    res[n + '.无自营吨'] = { c: other.every(v => dump(r).indexOf(t3(v)) < 0), m: n + ' 库存直答里没有自营 58.000／别家吨数' };
    res[n + '.无钱'] = { c: !MONEY_RE.test(r.text) && !MONEY_RE.test(dump(r.table || [])), m: n + ' 库存直答无钱数' };
    // 草稿闸：吨数在本单位在库内不报；超过本单位在库（但没超自营 58）要报；自营吨数不外露
    const okD = await draftOf(who, want), overD = await draftOf(who, want + 5);
    res[n + '.闸不误报'] = { c: !okD.gate || okD.gate.length === 0, m: n + ' 草稿 ' + want + ' 吨（＝本单位在库）不报超在库' };
    res[n + '.闸拦自营吨'] = { c: !!(overD.gate && overD.gate.length === 1), m: n + ' 草稿 ' + (want + 5) + ' 吨（超本单位在库、没超自营 58）要报超在库——不拿自营吨放行' };
    res[n + '.闸无泄露'] = { c: other.concat([want + 5]).every(v => dump(overD).indexOf(t3(v)) < 0 || v === want + 5) && !MONEY_RE.test(overD.text || ''), m: n + ' 草稿闸回包不带自营吨数、无钱数' };
  }
  // 系统提示取数同步
  const cj = asst.agentContext(PEOPLE.集采领导), cb = asst.agentContext(PEOPLE.本部领导);
  res.提示集采 = { c: cj.indexOf('库存是本单位的') >= 0 && cj.indexOf('库存是全公司的') < 0, m: '集采领导 agentContext：库存是本单位的' };
  res.提示本部 = { c: cb.indexOf('库存是本单位的') >= 0 && cb.indexOf('库存是全公司的') < 0, m: '本部领导 agentContext：库存是本单位的' };
  res.提示同长 = { c: '库存是本单位的'.length === '库存是全公司的'.length, m: '换字同长度' };
  res.提示集采与分公司长度 = { c: cj.length === asst.agentContext(me('boss', '仓储物流分公司')).length - ('仓储物流分公司'.length - JC.length) * 3 , m: '集采领导 agentContext 总长＝同模板其他分公司领导的长度（只差单位名字数）' };
  // 不变的人：与基线逐字相同（基线＝自营口径直接算）
  seed();
  for (const [n, who] of Object.entries(SAME)) {
    const r = await stockOf(who);
    const row = (r.table || []).find(x => x.规格 === SPEC) || {};
    const isUnitBoss = who.role === 'boss' && !OU.isFullUnit(who.orgUnit);
    res[n + '.自营照旧'] = { c: String(row.在库吨) === t3(own.all) && r.text.indexOf('在库 ' + t3(own.all) + ' 吨') >= 0, m: n + ' 库存仍是自营 58.000 吨（实得「' + r.text + '」）' };
    const baseline = await asst.answer(who, 'stock', {}, TODAY, { orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], asOf: () => '' });
    res[n + '.与无新取数一致'] = { c: dump(baseline) === dump(r), m: n + ' 有无 ledgerOrders 取数口，输出逐字相同' };
    const d1 = await draftOf(who, 59), d0 = await asst.answer(who, 'planDraft', { rows: [{ spec: SPEC, weight: 59 }]}, TODAY, { orders: () => data.orders(), prices: () => data.prices(), plans: async () => [], asOf: () => '' });
    res[n + '.草稿闸照旧'] = { c: dump(d1) === dump(d0) && !!(d1.gate && d1.gate.length === 1), m: n + ' 草稿 59 吨超自营在库 58 仍报，输出逐字相同' };
    const ctx = asst.agentContext(who);
    res[n + '.提示照旧'] = { c: isUnitBoss ? ctx.indexOf('库存是全公司的') >= 0 : ctx.indexOf('库存是') < 0, m: n + ' agentContext 不变' };
  }
  // 取数入口：env 里有 ledgerOrders，index.js 的 envLazy 接上了；寄存单白名单
  seed();
  const lo = await data.ledgerOrders(PEOPLE.集采库管);
  const allKeys = (function keys(v, a) { a = a || []; if (Array.isArray(v)) v.forEach(x => keys(x, a)); else if (v && typeof v === 'object') Object.keys(v).forEach(k => { a.push(k); keys(v[k], a); }); return a; })(lo);
  res.白名单 = { c: lo.length === 2 && lo.every(o => o.stockOwner === undefined && o._book === '集采分公司') && allKeys.indexOf('costPrice') >= 0 && allKeys.indexOf('salePrice') >= 0 && lo.filter(o => o.mode === 'out').every(o => o.salesOpenid === 'o-js'), m: '集采寄存单取数（问1184-03 起集采带钱）：2 单（已作废单不进），货主字段抹掉、本账打 _book，成本价／售价字段照出不去钱，出库单带 salesOpenid' };
  const idx = fs.readFileSync(path.join(ROOTP, 'cloudfunctions/ai/index.js'), 'utf8');
  res.envLazy接口 = { c: idx.indexOf("ledgerOrders: once('lo', () => { stamp(); return raw().then(r => data.ledgerOrders(me, undefined, r)); })") >= 0, m: 'index.js envLazy 提供 ledgerOrders（同一入口）' };
  res.自营看不到寄存 = { c: (await data.orders()).every(o => !o.stockOwner), m: '自营取数（orders）仍不含寄存单' };
  return res;
}
(async () => {
  if (process.env.D3973_CHILD) { const b = await runAll(); Object.keys(b).forEach(k => ok(b[k].c, k)); process.exitCode = bad ? 1 : 0; return; }
  console.log('\n【d3973】问199-辛 两单位 AI 只看本单位寄存账');
  const base = await runAll();
  Object.keys(base).forEach(k => ok(base[k].c, k + '：' + base[k].m));
  // 反证：每处接线各自还原，对应断言必须变红（锚点找不到算失败）
  const { execFileSync } = require('child_process');
  const MUTS = [
    ['data.js', "return require('./orgunits.js').isConsignUnit(u) ? u : '';", "return '';", 10, 'ledgerUnit 恒空（三处全回自营）'],
    ['assistant.js', 'const L0 = await ledgerOf(env, me), os0 = L0.orders, ps0 = L0.prices;', 'const os0 = await data.orders(), ps0 = await data.prices();', 4, '草稿闸回到自营库存'],
    ['assistant.js', 'const LG = await ledgerOf(env, me), allOs = LG.orders;', 'const LG = { unit: "", orders: await data.orders(), prices: await data.prices() }, allOs = LG.orders;', 4, '库存直答回到自营库存'],
    ['assistant.js', "(data.ledgerUnit(me) ? '库存是本单位的' : '库存是全公司的')", "'库存是全公司的'", 2, '系统提示换字还原']
  ];
  for (const m of MUTS) {
    const f = path.join(ROOTP, 'cloudfunctions/ai/' + m[0]);
    if (fs.readFileSync(f, 'utf8').indexOf(m[1]) < 0) { ok(false, '反证锚点没找到：' + m[4]); continue; }
    let out = '';
    try { out = String(execFileSync(process.execPath, ['-e', `
        const fs=require('fs'),M=require('module'),js=M._extensions['.js'],orig=fs.readFileSync;
        M._extensions['.js']=function(m,fn){ if(fn.endsWith(${JSON.stringify('cloudfunctions/ai/' + m[0])})){ let t=orig.call(fs,fn,'utf8'); t=t.split(${JSON.stringify(m[1])}).join(${JSON.stringify(m[2])}); return m._compile(t,fn);} return js(m,fn); };
        process.env.D3973_CHILD='1'; require(${JSON.stringify(__filename)});`], { stdio: ['ignore', 'pipe', 'pipe'], timeout: 120000 })); } catch (e) { out = String(e.stdout || ''); }
    const red = (out.match(/❌/g) || []).length;
    ok(red >= m[3], '反证 ' + m[4] + '：' + red + ' 条变红（应 ≥' + m[3] + '）');
  }
  console.log('\n' + (bad ? '❌ d3973 有 ' + bad + ' 处不对' : '✅ d3973 全部通过'));
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
