// -*- coding: utf-8 -*-
// 演练 d8210（问1297-12）：山晋的资金／金额规则、入库／仓储成本规则，按用户 11-22 原话开放给集采、本部，各看本账
//   分类见 docs/设计/问1297-12-提醒规则开放分类.md：① 资金／金额／入库仓储（开）、② 出库收款（各单位自己的付款方式，本版未动）、③ 山晋专属（关）
//   本演练覆盖：
//     一、开放的（G17 滞销、G18 报价低于挂牌、G20 缺货询价、G10～G13 订单侧）：集采、本部的人收本账的，条目里只有本账数据，自营一条不漏、另一家一条不漏
//     二、关着的（③）：G14 结算吨位差（山晋闻喜库结算流程）两单位领导一条不收，山晋领导照旧收（正对照）
//     三、自营一侧不变：加了集采、本部的单与计划，自营一侧每个人的提醒一字不变
//   反证（各自必须变红）：
//     (a) 本账取数改回自营（bookInput 取 !stockOwner）→ 本部物采收到自营的缺货询价（50 吨），「不漏自营」断言变红
//     (b) 撤掉开放（两单位的人不再收本账条目）→ 「收得到」断言变红
//     (c) order_scan 去掉「集采、本部领导走本账」分支 → 两单位领导读到自营的磅差，「G14 关」断言变红
//   只用演示数；用完即删临时兄弟文件。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const F = require('./aitrade/fixtures');
const G = require('./g56_fixture');
const { mk } = require('./d1800_base');
const { ok, done } = mk();
const JC = '集采分公司', BZ = '物资贸易总部', P16 = G.P16, P20 = G.P20, P25 = G.P25;
const NOW = Date.parse('2026-10-14T02:00:00Z');
function loadMod(file, pairs) {
  const p = path.join(F.FN_DIR, file);
  if (!pairs) return require(p);
  let src = fs.readFileSync(p, 'utf8');
  pairs.forEach(pr => { if (src.indexOf(pr[0]) < 0) throw new Error('反证没改到代码：' + pr[0]); src = src.split(pr[0]).join(pr[1]); });
  const tmp = path.join(path.dirname(p), '__rev_' + path.basename(file)); fs.writeFileSync(tmp, src);
  try { delete require.cache[tmp]; return require(tmp); } finally { try { fs.unlinkSync(tmp); } catch (e) {} delete require.cache[tmp]; }
}
const U = (id, role, unit, x) => Object.assign({ _id: 'U-' + id, _openid: 'oT-' + id, name: '合成' + id, role, orgUnit: unit, status: 'active', phoneVerified: true }, x || {});
const users = () => [U('TP', 'purchase', '贸易分公司'), U('TS', 'sales', '贸易分公司'), U('TB', 'boss', '公司领导'),
  U('HP', 'purchase', BZ), U('HS', 'sales', BZ), U('HB', 'boss', BZ), U('JP', 'purchase', JC), U('JS', 'sales', JC), U('JB', 'boss', JC)];
const own = (o, bk) => (bk ? Object.assign(o, { stockOwner: bk }) : o);
const PL = (id, bk, sp, w, q, sales) => ({ _id: id, schemeCode: 'FA-' + id, status: 'pending', stockOwner: bk || undefined, salesOpenid: sales, orgUnit: bk || '贸易分公司', createTime: new Date('2026-10-13T01:00:00Z'), rows: [{ spec: sp, weight: w, quotePrice: q }] });
// 数据：自营有 Φ20 老批次、Φ16 无库存的 50 吨询价（PQ）；本部有 Φ25 老批次滞销、Φ16 无库存的 12 吨询价（PH）、业务经理报价低的计划；集采 Φ25 无库存的 30 吨询价（PJ，而本部有 Φ25 库存——不许串）
function data(withPlans) {
  const orders = [G.IN('L1', '2026-08-15', P20, 40, 900), G.IN('L2', '2026-10-05', P20, 60, 1000), own(G.IN('HI1', '2026-08-01', P25, 20, 3300), BZ), own(G.OUT('HO1', '2026-08-05', P25, 1, 3500), BZ)];
  const plans = withPlans ? [PL('PQ', '', P16, 50, 940, 'oT-TS'), PL('PH', BZ, P16, 12, 900, 'oT-HS'), PL('PJ', JC, P25, 30, 3000, 'oT-JS')] : [];
  return { orders, plans, prices: [G.PR(20, 910), G.PR(16, 940), G.PR(25, 920)], users: users(), remindRaw: null };
}
const idsOf = (out, k) => out.filter(x => x.userId === 'U-' + k).map(x => x.id);
const itemsOf = (out, k) => out.filter(x => x.userId === 'U-' + k);
const tonsOf = x => String(x.content).split('|')[3];
// 一个人的条目里有没有别账的记号：自营的 50 吨、别家的 12／30 吨、自营 Φ20 老批次
const hasTons = (out, k, t) => itemsOf(out, k).some(x => x.id !== 'C01' && new RegExp('(^|,)' + t + '(,|$)').test(tonsOf(x)));
function run(RS) {
  const a = RS.plan(data(true), NOW), b = RS.plan(data(false), NOW);
  return { a, b };
}
(async () => {
  F.fresh();
  const RS = loadMod('remind_scan.js');
  const { a, b } = run(RS);
  console.log('一、开放的规则：各收各本账');
  ok(itemsOf(a, 'HP').length === 1 && itemsOf(a, 'HP')[0].id === 'G20' && /^1,12$/.test(tonsOf(itemsOf(a, 'HP')[0])), '本部物采收 G20 缺货询价：本账 1 张、12 吨（实：' + itemsOf(a, 'HP').map(x => x.content).join(';') + '）');
  ok(itemsOf(a, 'JP').length === 1 && itemsOf(a, 'JP')[0].id === 'G20' && /^1,30$/.test(tonsOf(itemsOf(a, 'JP')[0])), '集采物采收 G20：本账 30 吨，虽然本部有 Φ25 库存，不串（实：' + itemsOf(a, 'JP').map(x => x.content).join(';') + '）');
  ok(!hasTons(a, 'HP', 50) && !hasTons(a, 'JP', 50) && !hasTons(a, 'JP', 12) && !hasTons(a, 'HP', 30), '两单位物采条目里没有自营的 50 吨、没有对方单位的吨数');
  const specsOk = (k, okSpecs) => itemsOf(a, k).filter(x => x.id !== 'C01').every(x => okSpecs.some(sp => String(x.key).indexOf(sp) >= 0 || String(x.content).indexOf(sp) >= 0));
  ok(itemsOf(a, 'HB')[0].id === 'C01' && itemsOf(a, 'HB').length === 3 && specsOk('HB', [P25, P16]) && !hasTons(a, 'HB', 50) && !hasTons(a, 'HB', 30) && itemsOf(a, 'JB')[0].id === 'C01' && idsOf(a, 'JB').indexOf('G20') > 0 && specsOk('JB', [P25]), '两单位领导：C01 排第一，其后只有本账条目（本部：Φ25 滞销货的 G30／G15；集采：G20 的 30 吨），没有自营的 Φ20、没有别家的吨数');
  ok(idsOf(a, 'TP').indexOf('G20') >= 0 && hasTons(a, 'TP', 50) && !hasTons(a, 'TP', 12) && !hasTons(a, 'TP', 30), '自营物采仍收自营 G20（50 吨），没有两单位的吨数');
  ok(idsOf(b, 'HB').indexOf('G17') >= 0 && itemsOf(b, 'HB').every(x => String(x.key).indexOf(P25) >= 0 && String(x.key).indexOf(P20) < 0), '本部领导（无待审计划那天）收本账 G17 滞销，条目都是本账 Φ25（实：' + idsOf(b, 'HB').join('、') + '）');
  ok(idsOf(b, 'JB').length === 0 && idsOf(b, 'JP').length === 0, '集采本账没有滞销货：集采领导、物采收 0 条（本部的 Φ25 老货不串给集采）');
  ok(!idsOf(b, 'TB').some(i => i === 'G17') || itemsOf(b, 'TB').every(x => x.key.indexOf(P25) < 0), '公司领导（自营）看不到本部的 Φ25 滞销货');
  const sl = RS.plan(Object.assign(data(true), { plans: data(true).plans.concat([PL('PH2', BZ, P16, 5, 900, 'oT-HS')]) }), NOW);
  ok(idsOf(a, 'HS').indexOf('G18') >= 0 && itemsOf(a, 'HS').every(x => x.id === 'G18' || (x.id === 'G30' && /本部$/.test(x.content))) && itemsOf(a, 'JS').every(x => x.id === 'G30' && /集采/.test(x.content)) && idsOf(a, 'TS').length === 0, '本部业务经理收本账 G18（报价低于本账挂牌）和本账 G30，集采业务经理只有集采 G30，自营业务经理不被带出：' + idsOf(a, 'HS').join('、'));

  console.log('\n二、关着的（③ 山晋专属）');
  const OS = loadMod('order_scan.js');
  const sd = G.OUT('SD', '2026-10-10', P20, 30, 27300); Object.assign(sd, { scaleDiff: { outT: 30, setT: 28, price: 910 } });
  const sdB = own(Object.assign(G.OUT('SDB', '2026-10-10', P25, 30, 99000), { scaleDiff: { outT: 30, setT: 28, price: 3300 } }), BZ);
  const dd = { orders: data(true).orders.concat([sd, sdB]), plans: data(true).plans, prices: data(true).prices, remindRaw: null };
  const hb = U('HB', 'boss', BZ), jb = U('JB', 'boss', JC), tb = U('TB', 'boss', '公司领导', { bookAll: true });
  const g14 = x => (x.items || []).some(i => i.id === 'g14');
  ok(!g14(OS.scan(hb, dd, { now: NOW })) && !g14(OS.scan(jb, dd, { now: NOW })), 'G14 结算吨位差：本部、集采领导一条不收（本部账里有一张磅差单也不收）');
  ok(g14(OS.scan(tb, dd, { now: NOW })), '正对照：山晋公司领导照旧收到 G14（自营磅差单）');
  // 订单侧有数据的版本：本部、集采、自营各一套「入库＋本周出库价差＋在途计划」，本账那套必须出条目，别的账的一条不串
  const SP = P20, IN2 = (id, w, pr, bk) => own({ _id: id, code: id, mode: 'in', date: '2026-08-20', voided: false, totalWeight: w, items: [{ spec: SP, weight: w, settled: true, costPrice: pr }] }, bk);
  const OUT2 = (id, day, pr, mgr, bk) => own({ _id: id, code: 'CK-' + id, mode: 'out', date: day, voided: false, salesOpenid: 'oT-' + mgr, salesManager: mgr, party: '客户甲', totalWeight: 10, totalPieces: 4, totalSale: 10 * pr, items: [{ spec: SP, weight: 10, pieces: 4, salePrice: pr, saleAmount: 10 * pr }], saleSettleStatus: 'none' }, bk);
  const set = (bk, t) => [IN2('IN' + t, 200, 950, bk), OUT2('LO' + t, '2026-10-12', 1000, '业务乙' + t, bk), OUT2('HI' + t, '2026-10-11', 1200, '业务甲' + t, bk), OUT2('H2' + t, '2026-10-09', 1200, '业务甲' + t, bk), OUT2('H3' + t, '2026-10-08', 1200, '业务甲' + t, bk)];
  const plan2 = (id, bk) => ({ _id: id, schemeCode: 'FA-' + id, status: 'pending', stockOwner: bk || undefined, _openid: 'o-g', salesOpenid: 'oT-S1', salesManager: '业务甲', orgUnit: bk || '贸易分公司', customerName: '演练客户', planDate: '2026-10-12', delivery: 'self', payMode: 'credit', rows: [{ cat: '螺纹钢', spec: SP, grade: 'HRB400E', pieces: 10, weight: 30, quotePrice: 990 }], totalWeight: 30, logs: [], createTime: new Date('2026-10-12T01:00:00Z') });
  const d2 = { orders: set('', 'S').concat(set(BZ, 'H'), set(JC, 'J')), plans: [plan2('PS', ''), plan2('PHB', BZ), plan2('PJC', JC)], prices: [], remindRaw: null };
  const N2 = Date.parse('2026-10-12T01:00:00Z');
  const so = OS.scan(hb, d2, { now: N2 }), soJ = OS.scan(jb, d2, { now: N2 });
  const keyOf2 = r => (r.items || []).map(i => i.key).sort().join(',');
  ok((so.items || []).length > 0 && (soJ.items || []).length > 0, '订单侧有数据时两单位领导各收到本账条目（本部：' + keyOf2(so) + '；集采：' + keyOf2(soJ) + '）');
  ok((so.items || []).every(i => !/PS|PJC|:SD/.test(i.key) && !/业务(乙|甲)[SJ]/.test(JSON.stringify(i))) && (soJ.items || []).every(i => !/PS|PHB|:SD/.test(i.key) && !/业务(乙|甲)[SH]/.test(JSON.stringify(i))), '本部领导的订单侧条目只有本部的计划、业务经理；集采领导只有集采的；自营、别家一条不串');

  console.log('\n三、自营一侧不变');
  const base = RS.plan(Object.assign(data(true), { orders: data(true).orders.filter(o => !o.stockOwner), plans: data(true).plans.filter(p => !p.stockOwner) }), NOW);
  const CU = new Set(['U-HP', 'U-HS', 'U-HB', 'U-JP', 'U-JS', 'U-JB', 'U-TB']);   // 公司领导按设计看三本账（C01、G30 分家列），不在「自营一侧」里比
  const snap = o => JSON.stringify(o.filter(x => !CU.has(x.userId) && x.id !== 'C01').map(x => [x.userId, x.id, x.key, x.content]));
  ok(snap(a).length > 20 && snap(a) === snap(base), '去掉两单位的单与计划，自营一侧每个人的提醒一字不变');

  console.log('\n反证');
  const RA = loadMod('remind_scan.js', [["const os = allOrders.filter(o => o && String(o.stockOwner || '') === bk), ps = (d.plans || []).filter(p => p && String(p.stockOwner || '') === bk);", "const os = allOrders.filter(o => o && !o.stockOwner), ps = (d.plans || []).filter(p => p && !p.stockOwner); bk = '';"]]);
  const ra = RA.plan(data(true), NOW);
  ok(hasTons(ra, 'HP', 50) && !(itemsOf(ra, 'HP').length === 1 && /^1,12$/.test(tonsOf(itemsOf(ra, 'HP')[0]))), '(a) 本账取数改回自营 → 本部物采收到自营的 50 吨询价（「只收本账」断言应红，这里确认确实读到了自营）');
  const RB = loadMod('remind_scan.js', [["if (role === 'boss') own = bd.boss.items", "if (false) own = bd.boss.items"], ["else if (role === 'purchase') own = bd.purchase.items;", "else if (false) own = bd.purchase.items;"], ["else if (role === 'sales') own = salesG18(u, bd.plans, prices, asOf, cfg);", "else if (false) own = [];"]]);
  const rb = RB.plan(data(true), NOW);
  ok(idsOf(rb, 'HP').length === 0 && idsOf(rb, 'JP').length === 0 && idsOf(rb, 'HB').indexOf('G20') < 0, '(b) 撤掉开放 → 本部、集采物采、领导收不到本账 G20（「收得到」断言应红）');
  const OC = loadMod('order_scan.js', [["inB = o => String((o && o.stockOwner) || '') === bk", "inB = o => true"]]);
  { const rc = OC.scan(hb, d2, { now: N2 }), rj = OC.scan(jb, d2, { now: N2 });
    ok(JSON.stringify(rc.items) !== JSON.stringify(so.items) || JSON.stringify(rj.items) !== JSON.stringify(soJ.items), '(c) 订单侧本账过滤撤掉（取三本账全部单与计划）→ 两单位领导的订单侧条目变了（「不漏自营、不漏别家」断言应红）：' + (rc.items || []).concat(rj.items || []).map(i => i.key).join(',')); }
  done('d8210');
})().catch(e => { console.error(e); console.log('d8210：异常'); process.exit(1); });
