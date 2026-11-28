// -*- coding: utf-8 -*-
'use strict';
// 2026-10-31 问235／236／237／239 工具层补洞：出库、到货、入库批次三个工具补「仓库、单位」两个范围参数，到货补起止日。
//  口径全由程序定：仓库按订单 warehouse 核心名；单位三本账分开答、不相加；寄存账（集采、本部）各看本账、都带金额（问448／449；问522／523 改口径话术）。
const WH = require('./whfilter.js');
const OU = require('./orgunits.js');
const core = require('./core.js');
const t3 = n => Number(n || 0).toFixed(3);

// 谁能看别的单位的账：运维、公司领导、全公司口径单位的内部人（杨晓锋）；两单位的人只能看本单位
// 审核裁定-4：业务岗（sales／purchase）不是整个贸易分公司都能看，只认名单内的人（杨晓锋，topStaff）；领导、运维照旧。topStaff 没给＝不放行
function unitAllowed(me, u, ledgerUnit, topStaff) {
  if (ledgerUnit && ledgerUnit === u) return { ok: true };
  if (ledgerUnit && (u === '*' || u === WH.SELF)) return { ok: false };   // 审核裁1：两单位的人问「全公司」「贸易分公司」＝别家账，拒（不拿本单位账贴自营标签）
  if (!u || u === '*' || u === WH.SELF) return { ok: true };
  if (ledgerUnit) return { ok: false };
  if (require('./bookgate.js').bookCan(me)) return { ok: true };   // 问527：没填单位的领导不算
  if (me && me.role === 'keeper' && require('./bookgate.js').keeperBookDenied(me, u)) return { ok: false };
  if (me && me.role === 'keeper' && WH.isConsign(u)) return { ok: require('./data.js').keeperMay(me, u) };   // 问1018 补：单位为空的共用库管三家都放行；注册到贸易的只碰自营和本部，不碰集采   // 问1014（用户令：库管只有一个、三家共用）：所有库管都能问集采／本部，不看单位填没填；金额类在 assistant 单位闸拦；原「没填单位的库管不放
  if (require('./bookgate.js').homeCan(me, u)) return { ok: true };   // 问1025：注册在贸易分公司的 boss／purchase／keeper／sales 看本部（同岗权限，业务经理本人名下由 scope() 叠 ownSales）；集采仍落到下面的拒   // 问1004-71：注册到贸易分公司的库管不碰集采账（同 api keeperBookDenied，问1018）
  if (require('./ownerscope.js').hqBiz(me) && u === '物资贸易总部') return { ok: true };   // 问1011：本部提货权的业务经理看本部（范围和意图在 assistant 再卡：本人名下、吨数类）
  if (me && ['sales', 'purchase'].indexOf(me.role) >= 0 && String(me.orgUnit || '') !== '' && OU.isFullUnit(me.orgUnit) && topStaff === true && require('./ownerscope.js').allowed(me, u)) return { ok: true };   // 问348：名单内的人也只看名单内的单位
  return { ok: false };
}
const REFUSE = '这个单位的账你看不了，只能看本单位的。';

// 在一个工具里取订单：返回 { os, unit, unitMode, money, wh, refused }
async function scope(me, args, env, os0) {
  const a = args || {};
  const wh = WH.warehouseFrom(a.warehouse) || String(a.warehouse || '').trim();
  const u0 = WH.unitNorm(a.unit);
  const r = { os: os0, unit: u0 === '*' ? '' : u0, unitMode: false, money: true, wh: wh };
  const lu = require('./data.js').ledgerUnit(me);
  // 问495（d4870 审核裁定）：集采、本部人员不带 unit 查自家账，就是查本人所属单位的账——一律走和带本单位 unit 完全相同的路径（寄存账、不带客户和金额）
  if (!r.unit && !u0 && lu) r.unit = lu;
  if (r.unit) {
    const al = unitAllowed(me, r.unit, lu, typeof env.topStaff === 'function' ? await env.topStaff().catch(() => false) : false);
    if (!al.ok) return Object.assign(r, { refused: { text: REFUSE, table: [], refused: true } });
    if (WH.isConsign(r.unit)) {
      r.unitMode = true; r.money = true;   // 集采、本部都带金额（各看本账）
      if (!(lu && lu === r.unit)) r.os = (await env.ordersAll()).filter(o => WH.matchUnit(o, r.unit));
      if (me && me.role === 'sales' && require('./bookgate.js').homeCan(me, r.unit)) r.os = r.os.filter(o => require('./data.js').ownSales(me, o));   // 问1025：贸易的业务经理看本部——每本账仍只本人名下
    } else if (lu) { /* 两单位的人问贸易分公司：上面已拒 */ }
  }
  if (wh) r.os = r.os.filter(o => WH.matchWh(o, wh));
  return r;
}
// 回答开头的范围标签（有条件才写）
function lead(sc) {
  const p = [];
  if (sc.unit) p.push(sc.unit + (WH.isConsign(sc.unit) ? (sc.unit === '物资贸易总部' ? '（本部寄存账）' : '（寄存账）') : '（自营账）'));   // 问1004-121：用户叫它「建投物贸本部」，标签里带「本部」，答案对得上用户的叫法
  if (sc.wh) p.push(sc.wh);
  return p.length ? p.join('、') + ' ' : '';
}
// unit=* 或「全公司」：三本账各答一次，分三行，不相加
function byUnit(fn) {
  return async function (me, args, today, env) {
    const u = WH.unitNorm(args && args.unit);
    if (u !== '*') return fn(me, args, today, env);
    const lines = [], table = [], units = [];
    for (const x of [WH.SELF].concat(WH.CONSIGN)) {
      const r = await fn(me, Object.assign({}, args, { unit: x }), today, env);
      if (r && r.refused) { lines.push(x + '：看不了'); continue; }
      units.push({ unit: x, text: r && r.text, cars: r && r.data && r.data.cars, tons: r && r.data && r.data.tons });
      lines.push(x + '：' + String((r && r.text) || '').split('\n')[0]);
    }
    return { text: lines.join('\n'), table: table, data: { units: units, noSum: true } };
  };
}
// 到货（入库）：单日或区间，可按仓库、单位
async function arrivals(me, args, today, env, ymd, mo) {
  const a = args || {};
  const day = ymd(a.date), fa = ymd(a.from || a.start), fb = ymd(a.to || a.end);
  let from = fa || day || today, to = fb || day || today;
  if (!fa && fb && !day) from = to;
  if (from > to) { const x = from; from = to; to = x; }
  const sc = await scope(me, a, env, await env.orders());
  if (sc.refused) return sc.refused;
  const ins = sc.os.filter(o => o.mode === 'in' && !o.voided && String(o.date) >= from && String(o.date) <= to);
  // 审核裁1：寄存账（配成去钱的单位，清洗后）的订单没有 totalWeight，缺了就按明细吨数合计
  const wt = o => (o.totalWeight === undefined || o.totalWeight === null ? (o.items || []).reduce((s, it) => s + Number(it.weight || 0), 0) : Number(o.totalWeight || 0));
  const w = ins.reduce((s, o) => s + wt(o), 0);
  const when = from === to ? from : from + ' 至 ' + to;
  const tb = ins.slice(0, 20).map(o => ({ 单号: o.code || o.ticketNo || '', 车牌: o.truck || '', 吨: t3(wt(o)) }));
  return { text: lead(sc) + when + ' 到货 ' + ins.length + ' 车、' + t3(w) + ' 吨。', table: tb, more: mo(ins, 20),
    data: { cars: ins.length, tons: w, date: from === to ? from : undefined, from: from, to: to, warehouse: sc.wh || undefined, unit: sc.unit || undefined, rows: ins.length } };
}
// 入库区间合计（程序算，给入库批次的回答补「一共」口径）：按订单算车数和吨数，同过仓库、单位、规格筛选
function inRangeTotals(os, o) {
  const { from, to, spec, wh, normSpec } = o;
  const list = os.filter(x => x && !x.voided && x.mode === 'in' && (!from || String(x.date) >= from) && (!to || String(x.date) <= to) && WH.matchWh(x, wh));
  let tons = 0; const codes = [];
  list.forEach(x => {
    const its = (x.items || []).filter(it => !spec || normSpec(it.spec) === spec);
    if (!its.length && spec) return;
    tons += its.length ? its.reduce((s, it) => s + Number(it.weight || 0), 0) : Number(x.totalWeight || 0);
    codes.push(x.code);
  });
  return { cars: codes.length, tons: tons, codes: codes };
}
module.exports = { scope, lead, byUnit, arrivals, inRangeTotals, unitAllowed, REFUSE };
