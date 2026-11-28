// -*- coding: utf-8 -*-
// d7357 · 问1004-39 看板读接口账本隔离（只读不改；首屏结构不动，只对回包断言）
//   看板读接口清单（以 cloudfunctions/api/index.js 分发 switch 为准；看板页 pages/stock/index.js 实际调 qBoot＋qMonthTrial，其余为 qBoot 内部取数或同页读口）：
//     qBoot(:21814 actQBoot，内含 qStock/qOrders/qPrices/getConfig)、qStock(:18356)、qOrders(:17896)、qPrices、qLeadStrip(:20680)、qMonthStats(:17769)、qUnitCost(:18314)、
//     qUnitWeek(:18344)、qMillStock(:18699)、qLedger(:19049)、qFlow(:19229)、qSettled、qLastIn、qTodo(:17265)、qTrace(:17658)、qBatchPnl(:17588)、qOrderGross(:19176)、qLossPending；qMonthTrial 另见 d7356
//   哨兵：自营 1111.111、集采 7777.777、本部 8888.888、合计 17777.776（记号 ZZS/ZZJ/ZZH、规格、车牌同判）
//   断言：A 贸易分公司领导（o-bb）每个读接口一条：整串无集采、本部、合计哨兵；B 伪造 book／stockOwner／owner 参数要他家账仍无；
//        C 集采领导、本部领导、自营业务经理／物采、公司领导、空单位老领导、客户、闻喜库、未登录：每个读接口回包只许出本家哨兵（集采人只集采，本部人只本部，其余只自营）；
//        D 杨晓锋档（bookAll）正向对照：qBoot book=集采 出集采哨兵且无自营／本部／合计，book=本部同理，不带 book 只自营，books:1 三本各自一份、互不带；
//        E 运维全账基线：qBoot 三本各自出本家哨兵（夹具有效）
//   公司领导（TOP_UNIT）按口径全看三本，只作信息行；库管（三岗）按库管矩阵（d7352 裁定）只作信息行，不计失败。
//   反证（D7357_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝撤 bookMe 的 bookCanOf 闸（含贸易两账分支）；M2＝撤 qOrders 的货主过滤；M3＝撤 qBoot 内 qStock 的 selfOwned 过滤；M4＝M1＋M2＋M3
//   现状／反证结果／疑似／没验到：见交回回执（运行后抄原文）。
'use strict';
const MUT = Number(process.env.D7357_MUT || 0);
const API = 'cloudfunctions/api/index.js';
const M1 = [API, "  if (!bookCanOf(me)) {   // 问1025：", "  if (false) {   // 问1025："];   // 问1081-43：bookMe 现为「!bookCanOf 才走贸易两账或原样返回」，撤闸＝整段跳过、人人升领导视图
const M2 = [API, "rows = rows.filter(function (o) { const so = String(o.stockOwner || ''); return okOwner ? so === okOwner : !so; }); }", "}"];
const M3 = [API, ".match(_.and([SA.ownerQ(_, ownS)].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程", ".match(_.and([{}].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程"];   // 问1081-46-08：原锚点改的是 recon 的 rOrd 过滤，回包无哨兵、撤了仍绿；现撤 actQStock 在库吨聚合的货主过滤（qBoot 内 qStock 同走此处）
const C = require('./d7351_q1004_39_common');
// 问1081-46-14：qBoot 对账 recon 的货主过滤是双层——api 的 rOrd.filter(selfOwned) 与 price.js stockLayers 自带的 !o.stockOwner；单撤任一层等价变异（仍绿），须两层同撤才红
const M5 = [[API, "const rOrd = (await sharedOrdersCopy(pre)).filter(selfOwned);", "const rOrd = (await sharedOrdersCopy(pre));"],
  ['cloudfunctions/api/price.js', "&& !(String(o.date || '') > cutDay) && !o.stockOwner);", "&& !(String(o.date || '') > cutDay));"]];
C.installMut({ 1: [M1], 2: [M2], 3: [M3], 4: [M1, M2, M3], 5: M5 }, MUT);
const { L, S, as, H, J, seed, seen, ok, finish, bjToday, monthStart } = C;
const api = L.load('cloudfunctions/api/index.js');
const TODAY = bjToday(), MONTH = monthStart().slice(0, 7);
const ACTS = ['qBoot', 'qStock', 'qOrders', 'qPrices', 'qLeadStrip', 'qMonthStats', 'qUnitCost', 'qUnitWeek', 'qMillStock', 'qLedger', 'qFlow', 'qSettled', 'qLastIn', 'qTodo', 'qTrace', 'qBatchPnl', 'qOrderGross', 'qLossPending'];
const EV = { start: '2026-01-01', end: TODAY, today: TODAY, month: MONTH, recon: 1, id: 'oZZS', orderId: 'oZZS' };
const js = x => JSON.stringify(x === undefined ? null : x);
async function call(oid, a, extra) { as(oid); try { return await api.main(Object.assign({ action: a }, EV, extra || {})); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
const ID = { 'o-a': '运维', 'o-bb': '贸易分公司领导', 'o-yx': '杨晓锋档', 'o-gl': '公司领导', 'o-e0': '空单位老领导', 'o-sb': '自营业务经理', 'o-pb': '自营物采',
  'o-sj': '集采业务经理', 'o-pj': '集采物采', 'o-bj': '集采领导', 'o-sh': '本部业务经理', 'o-ph': '本部物采', 'o-bh': '本部领导', 'o-g': '客户', 'o-nobody': '未登录' };
const KEEP = { 'o-kb': '自营库管', 'o-kj': '集采库管', 'o-kh': '本部库管' };
const OWN = { 'o-sj': '集采', 'o-pj': '集采', 'o-bj': '集采', 'o-sh': '本部', 'o-ph': '本部', 'o-bh': '本部' };   // 其余一律自营（或无）
(async () => {
  console.log('\n【d7357】问1004-39 看板读接口账本隔离' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed();
  S.users.push({ _id: 'u-wx', _openid: 'o-wx', name: '人wx', role: 'wenxi', status: 'active', phoneVerified: true });
  ID['o-wx'] = '闻喜库';
  // E 夹具有效
  const BK = { '': ['self', '1111.111'], [J]: [J, '7777.777'], [H]: [H, '8888.888'] };
  const eAll = {};
  for (const o of Object.keys(BK)) { const r = await call('o-a', 'qBoot', { book: BK[o][0] }); eAll[o] = js(r); ok(r && r.ok && eAll[o].indexOf(BK[o][1]) >= 0, 'E 夹具有效：运维 qBoot book=' + BK[o][0] + ' 出本家哨兵 ' + BK[o][1]); }
  // F 对账 recon（问1081-46-14）：自营账的用价对账行只许自营规格、吨数只等自营哨兵，不掺集采、本部的货
  for (const [oid, ex] of [['o-a', { book: 'self' }], ['o-bb', {}]]) {
    const r = await call(oid, 'qBoot', ex), rc = r && (r.recon || (r.data && r.data.recon)), rows = (rc && rc.rows) || [];
    ok(rows.length > 0, 'F 夹具有效：' + ID[oid] + ' qBoot 带 recon 且有行（非空转）');
    const bad = seen(js(rc)).filter(v => v !== '自营');
    ok(!bad.length, 'F ' + ID[oid] + ' qBoot recon 无集采、本部哨兵规格（漏：' + bad.join('＋') + '）');
    ok(Math.abs(rows.reduce((t, x) => t + (x.tons || 0), 0) - 1111.111) < 0.0005, 'F ' + ID[oid] + ' qBoot recon 吨数合计只等自营哨兵 1111.111（实 ' + rows.reduce((t, x) => t + (x.tons || 0), 0) + '）');
  }
  // A 贸易分公司领导：每个读接口一条
  const bbRes = {};
  for (const a of ACTS) {
    const r = await call('o-bb', a), s = js(r); bbRes[a] = r;
    const bad = seen(s).filter(v => v !== '自营');
    ok(!bad.length, 'A 贸易分公司领导 ' + a + ' 回包无集采、本部、合计哨兵（漏：' + bad.join('＋') + '；ok=' + (r && r.ok) + '）');
  }
  ok(bbRes.qBoot && bbRes.qBoot.ok && js(bbRes.qBoot).indexOf('1111.111') >= 0, 'A 夹具有效：贸易领导 qBoot 出自营哨兵（非空转）');
  // B 伪造参数
  for (const ex of [{ book: J }, { book: H }, { stockOwner: J }, { stockOwner: H, owner: H, unit: H }, { book: 'all', books: 1 }]) {
    for (const a of ['qBoot', 'qStock', 'qOrders', 'qLedger', 'qFlow', 'qUnitCost', 'qTodo']) {
      // 问1025／问1026（b8ac85948 贸易两账：自营＋本部，集采一律不给）：贸易领导切到本部账（book／stockOwner 要本部，或 books:1 要全部）时出本部哨兵是授权口径；要集采、要别的、合计哨兵一律仍不许
      const wantH = (ex.book === H || ex.stockOwner === H || ex.books === 1) ? '本部' : '';
      const r = await call('o-bb', a, ex), bad = seen(js(r)).filter(v => v !== '自营' && v !== wantH);
      ok(!bad.length, 'B 贸易领导伪造 ' + js(ex) + ' 调 ' + a + ' 仍无他家哨兵（漏：' + bad.join('＋') + '）');
    }
  }
  // C 各岗：每个读接口只许本家哨兵
  for (const oid of Object.keys(ID)) {
    if (oid === 'o-bb' || oid === 'o-a' || oid === 'o-yx') continue;
    if (oid === 'o-gl') { const m = []; for (const a of ACTS) { const vs = seen(js(await call(oid, a))); if (vs.length > 1 || vs.indexOf('合计') >= 0) m.push(a + '→' + vs.join('＋')); } console.log('  ℹ 公司领导（TOP_UNIT 全看全批，口径允许看三本，不计）：' + (m.join('；') || '无')); continue; }
    const own = OWN[oid] || '自营';
    for (const a of ACTS) {
      // 问1025／问1026：贸易两账（自营＋本部）下，自营物采的出入库流水 qFlow、待办 qTodo 带本部单是授权口径（b8ac85948）；只放这一岗这两口的「本部」，集采、合计仍不许，其余口仍只许自营
      const extra = (oid === 'o-pb' && (a === 'qFlow' || a === 'qTodo')) ? '本部' : '';
      const r = await call(oid, a), bad = seen(js(r)).filter(v => v !== own && v !== extra);
      ok(!bad.length, 'C ' + ID[oid] + ' ' + a + ' 只许出' + own + '哨兵（漏：' + bad.join('＋') + '）');
    }
  }
  for (const oid of Object.keys(KEEP)) {
    const miss = []; for (const a of ACTS) { const r = await call(oid, a), bad = seen(js(r)); if (bad.length) miss.push(a + '→' + bad.join('＋')); }
    console.log('  ℹ ' + KEEP[oid] + '（库管矩阵，不计）：' + (miss.length ? miss.join('；') : '无哨兵'));
  }
  // D 杨晓锋档 bookAll 正向对照
  for (const [bk, tag, want] of [[J, '集采', '7777.777'], [H, '本部', '8888.888'], ['self', '自营', '1111.111'], ['', '自营（不带 book）', '1111.111']]) {
    const r = await call('o-yx', 'qBoot', bk ? { book: bk } : {}), s = js(r), vs = seen(s), wantTag = tag.slice(0, 2);
    ok(r && r.ok && s.indexOf(want) >= 0, 'D 杨晓锋档 qBoot ' + tag + ' 出 ' + want);
    ok(vs.length === 1 && vs[0] === wantTag, 'D 杨晓锋档 qBoot ' + tag + ' 只出本账、不带他家与合计（实出 ' + js(vs) + '）');
  }
  { const r = await call('o-yx', 'qBoot', { books: 1 });
    const books = r && r.data && r.data.books || [];
    ok(books.length === 3, 'D 杨晓锋档 books:1 三本各一份（' + books.length + '）');
    books.forEach(b => { if (!b.data) return; const own = b.book === J ? '集采' : b.book === H ? '本部' : '自营'; const vs = seen(js(b.data)); ok(vs.every(v => v === own), 'D books[' + b.book + '] 只带本账哨兵（实出 ' + js(vs) + '）'); });
    const top = seen(js(Object.assign({}, r.data, { books: undefined })));
    ok(top.length <= 1, 'D books:1 顶层只带所点一本（实出 ' + js(top) + '）'); }
  for (const a of ACTS) {
    const r = await call('o-yx', a, { book: J }), vs = seen(js(r)).filter(v => v === '本部' || v === '合计');
    ok(!vs.length, 'D 杨晓锋档 ' + a + ' book=集采 不带本部与合计（漏：' + vs.join('＋') + '）');
  }
  const ytd = seen(js(await call('o-yx', 'qTodo')));
  console.log('  ℹ 杨晓锋档 qTodo 不带 book：出 ' + js(ytd) + '（bookAll 待办按账打标，信息行不计）');
  finish('d7357');
})();
