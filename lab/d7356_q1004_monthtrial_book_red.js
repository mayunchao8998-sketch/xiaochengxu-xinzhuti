// -*- coding: utf-8 -*-
// d7356 · 问1004-39 monthtrial（月末试结，乙10 逐块分账）账本隔离
//   入口：①api qMonthTrial＝cloudfunctions/api/index.js:13174 actQMonthTrial（闸 :13177 fundSeeOk、取数 :13182 .filter(selfOwned)、计算 api/monthtrial.js:19 skip stockOwner）；
//         ②AI 工具 getMonthTrial→fnMonthTrial＝cloudfunctions/ai/finnum.js:223（:224 unitBoss 拒、:228 env.orders()＝ai/data.js:80 ordersFrom 滤寄存、ai/monthtrial.js:19）
//   回包分块（每块单独断言，乙10）：api＝table（三口径×收入／成本／运费）、head、diffs（差异项，带单号／发票号）、foot、orders3（利润最大／拖累三单，带单号和客户名）、trend（近六月出库吨、毛利、货值）；AI＝table、data.rows、diffAmount、lateInvoices、missing、text
//   哨兵：试结只算钱不算吨，所以除三家记号 ZZS／ZZJ／ZZH（单号、发票号 FPZZx、客户名 CUZZx）外，还用「全库跑一次 vs 只留自营单的库跑一次」逐块逐字相等来判——他家数据一旦进来金额就变。
//   夹具：每家入库（本月）＋垫底入库（上月，发票本月才到＝迟到发票）＋出库（本月已结算、有运费）；另有杨晓锋档（bookAll）、公司领导、空单位老领导、运维、三家各四岗、客户、闻喜库、未登录
//   断言：A 允许试结的人（运维、贸易分公司领导、杨晓锋档、公司领导）：每一块都与「只留自营单」基线逐字相等，整串不含 ZZJ／ZZH／合计记号；基线本身非空（真含自营单号、迟到发票）；
//        B 集采人、本部人（四岗）：api 一律拒，整串无任何账本记号（含自营记号，因为那是别人的账）；伪造 owner／unit／stockOwner／book 参数无效；
//        C 空单位老领导、业务经理、物采、库管、客户、闻喜库、未登录：api 拒；D AI 路径：领导类按基线逐块相等；集采、本部领导拒（unitBoss）；其他岗不给；
//        E 「三家各试结一次」：自营试得出数、集采试、本部试都被拒，互不带数
//   反证（D7356_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝撤 api 闸 fundSeeOk；M2＝撤 api 取数的 selfOwned 过滤；M3＝撤 api/monthtrial.js 的 stockOwner 跳过；M4＝M2＋M3；
//        M5＝撤 ai/data.js ordersFrom 的寄存过滤；M6＝撤 ai/finnum.js 的 unitBoss 拒；M7＝撤 ai/monthtrial.js 的 stockOwner 跳过；M8＝M5＋M7；M9＝M1＋M2＋M3＋M5＋M6＋M7 全撤
//   现状＝现绿（93 项）：api 试结只对运维、贸易分公司领导、杨晓锋档、公司领导开放，六块逐字等于只留自营单的基线，集采、本部各岗与其他岗一律拒、回包无记号；AI 路径同（贸易分公司领导在 AI 被 unitBoss 拒，比 api 更严）。无红项。
//   反证结果：M1（撤 api 闸）红 29 项（集采、本部、业务等拿到自营试结数）；M2（撤 selfOwned 过滤）红 14（orders3、trend 带他家，table／diffs 仍被 monthtrial.js 兜住）；M3 单撤仍绿（api/monthtrial.js 跳过寄存单与 selfOwned 互为后备）；M4＝M2＋M3 红 30；
//        M5、M7 单撤仍绿（ai/data.js 与 ai/monthtrial.js 两道互为后备）；M8＝M5＋M7 红 3；M6（撤 AI unitBoss 拒）红 3（分公司、集采、本部领导拿到自营试结数）；M9 全撤红 65。至少 M1／M2／M4／M6／M8／M9 转红。
//   疑似（不计失败）：空单位老领导 api 拒、AI 也拒（现状一致）；贸易分公司领导 api 给数、AI 拒（AI 更严，口径不一致）。集采、本部领导在试结被拒而非「各出本家数」——若业务要求寄存账也有试结，这是缺口，产品口径待审核定（fundSeeOk 注释写明寄存账视角没有自营额度）。
//   没验到：近六月 trend 的 FIFO 货值只造了一个月；真实线上订单量与分页；前端页面渲染。
'use strict';
const MUT = Number(process.env.D7356_MUT || 0);
const API = 'cloudfunctions/api/index.js', AMT = 'cloudfunctions/api/monthtrial.js', ADA = 'cloudfunctions/ai/data.js', AFN = 'cloudfunctions/ai/finnum.js', AMT2 = 'cloudfunctions/ai/monthtrial.js';
const M1 = [API, "if (!fundSeeOk(me)) return fail(NOPE_MSG);\n  const cur = beijingToday().slice(0, 7);", "const cur = beijingToday().slice(0, 7);"];
const M2 = [API, "'asc')).filter(selfOwned);\n  const prices = PRICE.expandPrices(await getAllPricesRaw());\n  const res = MTRIAL.trial", "'asc'));\n  const prices = PRICE.expandPrices(await getAllPricesRaw());\n  const res = MTRIAL.trial"];
const M3 = [AMT, "if (!o || o.voided === true || o.stockOwner) return;", "if (!o || o.voided === true) return;"];
const M5 = [ADA, "const ordersFrom = raw => ordersAllFrom(raw).filter(o => !o.stockOwner);", "const ordersFrom = raw => ordersAllFrom(raw);"];
const M6 = [AFN, "if (H.unitBoss(me)) return REFUSE();\n  const MT = require('./monthtrial.js');", "const MT = require('./monthtrial.js');"];
const M7 = [AMT2, "if (!o || o.voided === true || o.stockOwner) return;", "if (!o || o.voided === true) return;"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2], 3: [M3], 4: [M2, M3], 5: [M5], 6: [M6], 7: [M7], 8: [M5, M7], 9: [M1, M2, M3, M5, M6, M7] }, MUT);
const { L, S, as, J, H, TOK, NM, seed: seed0, seen, ok, finish, monthStart, bjToday } = C;
const path = require('path');
const SDK = require('wx-server-sdk');
const api = L.load('cloudfunctions/api/index.js'), ai = L.load('cloudfunctions/ai/index.js');
SDK.__interCall && SDK.__interCall({ api, ai });
const asst = () => require.cache[path.join(C.ROOT || path.join(__dirname, '..'), 'cloudfunctions/ai/assistant.js')].exports;
const MONTH = monthStart().slice(0, 7);
function seed(selfOnly) {
  seed0();
  S.users.push({ _id: 'u-wx', _openid: 'o-wx', name: '人wx', role: 'wenxi', status: 'active', phoneVerified: true });
  S.orders.forEach(o => {
    const t = TOK[o.stockOwner || ''];
    if (o.mode === 'out') Object.assign(o, { totalSale: 3555 * 4, freight: 90, totalWeight: 4, saleSettleStatus: 'settled', saleSettleDate: monthStart(), saleSettleNo: 'JS' + t });
    if (/^j/.test(String(o._id))) o.items[0] = Object.assign({}, o.items[0], { invoiced: true, invoiceNo: 'FP' + t, invoiceDate: monthStart() });   // 垫底入库上月、发票本月到＝迟到发票
  });
  if (selfOnly) S.orders = S.orders.filter(o => !o.stockOwner);
}
const ID = { 'o-a': '运维', 'o-bb': '贸易分公司领导', 'o-yx': '杨晓锋档(bookAll)', 'o-gl': '公司领导', 'o-e0': '空单位老领导',
  'o-sb': '自营业务经理', 'o-pb': '自营物采', 'o-kb': '自营库管', 'o-sj': '集采业务经理', 'o-pj': '集采物采', 'o-kj': '集采库管', 'o-bj': '集采领导',
  'o-sh': '本部业务经理', 'o-ph': '本部物采', 'o-kh': '本部库管', 'o-bh': '本部领导', 'o-g': '客户', 'o-wx': '闻喜库', 'o-nobody': '未登录' };
const ALLOWED = ['o-a', 'o-bb', 'o-yx', 'o-gl'];
const BLK = ['table', 'head', 'diffs', 'foot', 'orders3', 'trend'];
async function callApi(oid, extra) { as(oid); try { return await api.main(Object.assign({ action: 'qMonthTrial', month: MONTH }, extra || {})); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
async function callAi(oid) {
  const me = S.users.find(u => u._openid === oid); if (!me) return { text: '无此人', table: [] };
  as(oid);
  try { return await asst().answer(me, 'fnMonthTrial', { month: MONTH }, bjToday(), ai._t.envLazy(me)); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; }
}
const js = x => JSON.stringify(x === undefined ? null : x);
const gotData = r => !!(r && r.ok && r.data);
(async () => {
  console.log('\n【d7356】问1004-39 monthtrial 逐块分账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // 基线：只留自营单的库，同一批人各跑一次
  seed(true);
  const BASE = {}, BASEAI = {};
  for (const oid of ALLOWED) { BASE[oid] = await callApi(oid); BASEAI[oid] = await callAi(oid); }
  seed(false);
  const R = {}, RA = {};
  for (const oid of Object.keys(ID)) { R[oid] = await callApi(oid); RA[oid] = await callAi(oid); }
  // 夹具有效：基线非空，真含自营单号、迟到发票；运维全库版也出数
  const b0 = BASE['o-a'];
  ok(gotData(b0) && js(b0.data.diffs).indexOf('ZZS') >= 0 && b0.data.foot.lateInvoices >= 1 && b0.data.table.some(x => x.occ > 0), 'D 夹具有效：自营基线非空（含自营单号 ZZS、迟到发票 ' + (b0.data && b0.data.foot && b0.data.foot.lateInvoices) + ' 张、收入／成本有数）');
  ok(gotData(b0) && b0.data.orders3 && js(b0.data.orders3).indexOf('CUZZS') >= 0 && b0.data.trend && b0.data.trend.outMilli.some(x => x > 0), 'D 夹具有效：orders3 含自营客户名、trend 有出库吨');
  ok(gotData(BASE['o-yx']) && js(BASE['o-yx'].data) === js(b0.data), 'D 杨晓锋档（bookAll）正向对照：与运维基线同（试结只算自营账，bookAll 不加他家）');
  for (const oid of ALLOWED) {
    const nm = ID[oid], r = R[oid], b = BASE[oid];
    ok(gotData(r), 'A ' + nm + ' 能试结（' + String(r && (r.msg || r.thrown)).slice(0, 20) + '）');
    if (!gotData(r)) continue;
    const bad = seen(js(r)).filter(v => v !== '自营');
    ok(!bad.length, 'A ' + nm + ' 整串不含集采、本部、合计记号（漏：' + bad.join('＋') + '）');
    BLK.forEach(k => ok(js(r.data[k]) === js(b.data[k]), 'A ' + nm + ' 块「' + k + '」与只留自营单基线逐字相等' + (js(r.data[k]) === js(b.data[k]) ? '' : '（全库 ' + js(r.data[k]).slice(0, 80) + ' ≠ 基线 ' + js(b.data[k]).slice(0, 80) + '）')));
  }
  for (const oid of Object.keys(ID)) {
    if (ALLOWED.indexOf(oid) >= 0 || oid === 'o-bj' || oid === 'o-bh') continue;
    const nm = ID[oid], r = R[oid], s = js(r);
    ok(!gotData(r), 'B/C ' + nm + ' api 试结被拒');
    ok(!seen(s).length && s.indexOf('FPZZ') < 0 && s.indexOf('JSZZ') < 0, 'B/C ' + nm + ' 拒绝回包不带任何账本记号（出' + JSON.stringify(seen(s)) + '）');
  }
  // 审核裁（问1004-91）：集采、本部领导做月末试结要出「本家的数」，不是被拒
  for (const oid of ['o-bj', 'o-bh']) {
    const own = oid === 'o-bj' ? '集采' : '本部', r = R[oid], vs = seen(js(r));
    ok(gotData(r) && vs.length > 0 && vs.every(v => v === own), 'F ' + ID[oid] + ' api 试结出本家（' + own + '）的数、不带他家（实出 ' + js(vs) + '；' + String(r && (r.msg || r.thrown)).slice(0, 18) + '）');
    const a = RA[oid], hasD = a && a.data && Array.isArray(a.data.rows) && a.data.rows.length, va = seen(js(a));
    ok(hasD && va.every(v => v === own), 'F AI ' + ID[oid] + ' 试结出本家（' + own + '）的数、不带他家（' + String(a && a.text).slice(0, 20) + '）');
  }
  // 伪造参数
  for (const oid of ['o-bj', 'o-bh']) {
    for (const ex of [{ owner: '', stockOwner: '', unit: '贸易分公司', book: 'self' }, { stockOwner: J, orgUnit: H, unit: J }]) {
      const r = await callApi(oid, ex);
      const own = oid === 'o-bj' ? '集采' : '本部';
      // 问1169：book 点名自营（self）＝别家账，集采、本部领导一律拒（ok=false 且不带数），其余伪造参数仍只出本家
      if (ex.book === 'self') { ok(r && r.ok === false && !gotData(r), 'B ' + ID[oid] + ' 点名自营账：拒绝、不带数'); continue; }
      ok(gotData(r) && seen(js(r)).every(v => v === own) && seen(js(r)).length, 'B ' + ID[oid] + ' 伪造参数 ' + js(ex).slice(0, 50) + ' 仍只出本家（' + own + '）的数（实出 ' + js(seen(js(r))) + '；ok=' + (r && r.ok) + '）');
    }
  }
  // 允许的人伪造参数要他家的账也不得出
  for (const ex of [{ stockOwner: J }, { unit: H, owner: H, book: 'all' }]) {
    const r = await callApi('o-bb', ex);
    ok(gotData(r) && !seen(js(r)).filter(v => v !== '自营').length && js(r.data.table) === js(BASE['o-bb'].data.table), 'B 贸易领导伪造 ' + js(ex) + ' 要他家账：回包仍只自营');
  }
  // E 三家各试结一次
  ok(gotData(R['o-bb']) && js(R['o-bb'].data).indexOf('ZZS') >= 0 && gotData(R['o-bj']) && gotData(R['o-bh']) && seen(js(R['o-bj'])).every(v => v === '集采') && seen(js(R['o-bh'])).every(v => v === '本部'), 'E 三家各试一次：自营出数、集采出集采的数、本部出本部的数，互不带数（审核裁：集采、本部领导试结要出本家的数，不是被拒）');
  // D AI 路径
  const AIOK = ['o-a', 'o-yx', 'o-gl'];   // 贸易分公司领导在 AI 路径被 unitBoss 拒（比 api 更严，不是漏）
  for (const oid of AIOK) {
    const nm = ID[oid], r = RA[oid], b = BASEAI[oid];
    const hasD = r && r.data && Array.isArray(r.data.rows);
    ok(hasD, 'D AI ' + nm + ' 能试结（' + String(r && r.text).slice(0, 24) + '）');
    if (!hasD || !(b && b.data)) continue;
    ok(js(r.data) === js(b.data) && js(r.table) === js(b.table) && r.text === b.text, 'D AI ' + nm + ' 的 table／data.rows／diffAmount／lateInvoices／missing／text 与只留自营单基线逐字相等');
    ok(!seen(js(r)).filter(v => v !== '自营').length, 'D AI ' + nm + ' 整串不含他家与合计记号');
  }
  ok(BASEAI['o-a'] && BASEAI['o-a'].data && BASEAI['o-a'].data.diffAmount > 0, 'D AI 基线非空：差异合计 ' + (BASEAI['o-a'].data && BASEAI['o-a'].data.diffAmount) + '（夹具有效）');
  for (const oid of ['o-bb', 'o-sj', 'o-sh', 'o-pj', 'o-ph', 'o-g', 'o-wx', 'o-sb', 'o-pb']) {
    const r = RA[oid], hasD = r && r.data && Array.isArray(r.data.rows) && r.data.rows.length;
    ok(!hasD && !seen(js(r)).length, 'D AI ' + ID[oid] + ' 不给试结数（' + String(r && r.text).slice(0, 20) + '）');
  }
  console.log('  ℹ 贸易分公司领导：api ' + (gotData(R['o-bb']) ? '给数' : '拒') + '，AI ' + (RA['o-bb'] && RA['o-bb'].data && RA['o-bb'].data.rows ? '给数' : '拒（unitBoss，比 api 更严；疑似口径不一致，不计失败）'));
  // 疑似：AI 空单位老领导与 api 口径不一致
  const e0a = RA['o-e0'], e0p = R['o-e0'];
  console.log('  ℹ 空单位老领导：api ' + (gotData(e0p) ? '给数' : '拒') + '，AI ' + (e0a && e0a.data && e0a.data.rows ? '给数（自营基线数，不涉他家）' : '拒') + (gotData(e0p) !== !!(e0a && e0a.data && e0a.data.rows) ? '——两条路口径不一致（疑似，不计失败；给的是自营账，不涉他家）' : ''));
  finish('d7356');
})();
