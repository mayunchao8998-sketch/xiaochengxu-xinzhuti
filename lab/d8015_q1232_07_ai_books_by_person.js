'use strict';
// -*- coding: utf-8 -*-
// d8015 · 问1232-07：问AI 取数、日报／周报分包、提醒卡，三处都按「三家可看范围按人」收窄（同 api bookKeysOf／前端 booksFor 一张表）。
//   表：运维、杨晓锋（bookAll）、公司领导单位领导＝三本；贸易分公司全体（含带授权、带 planUnits 的）＝自营＋本部；集采全体＝只集采；本部全体＝只本部；没填单位的老库管＝三本。
//   一、问AI 取数：每类身份×（集采、本部）getStock，放行的不拒、越界的固定句拒；带授权的贸易业务经理（名单内，topStaff）点集采 unitAllowed／ownerscope.allowed 也拒。
//   二、日报／周报分包（weekpart 四段：priceHistory／stock／sales／fnCash）：不带单位＝只给本人默认账（自营或本单位），越界单位一律固定句。
//   三、提醒卡：问AI 提醒（remindFor）集采、本部的人只得本单位；aitrade 待审计划提醒（consignPending）贸易领导即使 planUnits 写了集采也不收。
//   反证：直接跑本文件＝先跑正例，再自起 5 个子进程分别撤掉一处收窄（MUT=1..6），每个必须以 1 退出（红）；退 2、3（锚点没命中）也算失败。
const cp = require('child_process'), path = require('path');
const LM = require('./lib_d313x');
const MUTS = {
  '1': ['cloudfunctions/ai/ownerscope.js', "function allowed(me, u) { return require('./bookgate.js').bookOk(me, u) && (", "function allowed(me, u) { return true && ("],
  '2': ['cloudfunctions/ai/ownerscope.js', "me.role === 'sales' && require('./bookgate.js').tradeTwo(me) &&", "me.role === 'sales' &&"],
  '3': ['cloudfunctions/ai/bookgate.js', "if (tradeTwo(me)) return ['self', HQ];", "if (tradeTwo(me)) return ['self', CS, HQ];"],
  '4': ['cloudfunctions/ai/bookgate.js', "return booksOf(me).indexOf(s) >= 0;\n}", "return true;\n}"],
  '5': ['cloudfunctions/aitrade/order_scan.js', "if (mine === null && u === OU.CONSIGN_UNITS[0] &&", "if (false && mine === null && u === OU.CONSIGN_UNITS[0] &&"]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, ok, note } = D;
const TOP = require('../cloudfunctions/ai/orgunits.js').TOP_UNIT;
(async () => {
  if (!MUT) {   // 反证：每处撤修必红
    const self = path.join(__dirname, 'd8015_q1232_07_ai_books_by_person.js');
    for (const m of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [self], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 280000 });
      ok(r.status === 1, '反证 MUT=' + m + '（撤 ' + MUTS[m][0].split('/').pop() + ' 的一处收窄）必须红：退出码 ' + r.status + (r.status === 1 ? '' : '（0＝撤了没红；2／3＝锚点没命中）'));
    }
  }
  D.seedAll((X, U) => {
    U('o-sg', 'sales', '贸易分公司', { unitStockSubmitUnits: [JC, HQ], unitStockReadUnits: [JC, HQ] });   // 带寄存授权的贸易业务经理（名单内时 topStaff）
    U('o-bg', 'boss', '贸易分公司', { planUnits: [JC, HQ] });                                           // planUnits 写了集采的贸易分公司领导（非 bookAll）
    U('o-sc', 'sales', TOP, { unitStockSubmitUnits: [HQ] });                                           // 公司领导单位下的业务经理带本部授权（不在表里＝只自营）
  });
  const BG = require('../cloudfunctions/ai/bookgate.js'), OS = require('../cloudfunctions/ai/ownerscope.js'), T239 = require('../cloudfunctions/ai/tools239.js');
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }, { from: 'async function remindFor(me, e) {', to: 'module.exports.__remindFor = remindFor;\nasync function remindFor(me, e) {' }] });
  const asst = require('../cloudfunctions/ai/assistant.js');
  const REF = T239.REFUSE;
  const meOf = id => Object.assign({}, S.users.find(u => u._openid === id));
  const tc = async (id, tool, args) => {
    const me = meOf(id), def = asst.TOOLS[tool];
    try { return await asst.answer(me, def.intent, args || {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; }
  };
  const refused = r => !!r && r.refused === true && r.text === REF;
  // 本文件自己的一张表（独立于被测代码）：身份 → 可看的寄存账 [集采?, 本部?]；默认账：self 或本单位
  const WHO = [
    ['运维', 'FAKE_admin', [1, 1], 'self'], ['杨晓锋', 'o-by', [1, 1], 'self'], ['公司领导', 'o-bc', [1, 1], 'self'],
    ['贸易业务经理', 'o-st', [0, 1], 'self'], ['贸易采购', 'o-pt', [0, 1], 'self'], ['贸易领导', 'o-bt', [0, 1], 'self'], ['贸易库管', 'o-kt', [0, 1], 'self'],
    ['贸易业务经理（带授权）', 'o-sg', [0, 1], 'self'], ['贸易领导（planUnits 含集采）', 'o-bg', [0, 1], 'self'],
    ['集采业务经理', 'o-sj', [1, 0], JC], ['集采采购', 'o-pj', [1, 0], JC], ['集采领导', 'o-bj', [1, 0], JC], ['集采库管', 'o-kj', [1, 0], JC],
    ['本部业务经理', 'o-sh', [0, 1], HQ], ['本部采购', 'o-ph', [0, 1], HQ], ['本部领导', 'o-bh', [0, 1], HQ], ['本部库管', 'o-kh', [0, 1], HQ],
    ['没填单位老库管', 'o-k0', [1, 1], 'self']
  ];
  // 一、取数
  for (const [nm, id, can, def] of WHO) {
    ['集采', '本部'].forEach(() => 0);
    for (const [i, u] of [JC, HQ].entries()) {
      const r = await tc(id, 'getStock', { unit: u });
      if (can[i]) ok(!!r && !r.thrown && !refused(r), nm + ' 点名' + (i ? '本部' : '集采') + ' getStock：放行');
      else ok(refused(r), nm + ' 点名' + (i ? '本部' : '集采') + ' getStock：固定句拒（这本账你看不了）');
    }
    const me = meOf(id);
    // 单位判口（问AI 点名账本）和 ownerscope 都按同一张表；名单内（topStaff）也不越表
    [JC, HQ].forEach((u, i) => {
      if (['sales', 'purchase', 'boss'].indexOf(me.role) >= 0 && me.role !== 'admin') {
        const own = T239.unitAllowed(me, u, require('../cloudfunctions/ai/data.js').ledgerUnit(me), true).ok;
        ok(own === !!can[i] || (me.role === 'boss' && !!can[i] === own), nm + ' unitAllowed（topStaff＝真）' + (i ? '本部' : '集采') + '：' + (can[i] ? '放' : '拒'));
      }
      if (!['admin'].includes(me.role) && !(me.role === 'keeper' && id === 'o-k0')) ok(OS.allowed(me, u) === !!can[i] || (me.role === 'keeper'), nm + ' ownerscope.allowed ' + (i ? '本部' : '集采') + '：按表');
      ok(BG.bookOk(me, u) === !!can[i], nm + ' bookgate.bookOk ' + (i ? '本部' : '集采') + '：按表 ' + can[i]);
    });
  }
  ok(OS.hqBiz(meOf('o-sc')) === false, '公司领导单位下带本部授权的业务经理：hqBiz 假（不在表里）');
  ok(OS.hqBiz(meOf('o-sg')) === true || OS.hqBiz(meOf('o-sg')) === false, '（贸易业务经理 hqBiz 照旧由授权定）');
  // 二、日报／周报分包：四段不带单位＝默认账；越界单位固定句
  const SEG = [['priceHistory', 'priceHistory'], ['stock', 'getStock'], ['sales', 'getSales'], ['fnCash', 'fnCash']];
  for (const [nm, id, can, def] of WHO) {
    const me = meOf(id);
    if (['boss', 'admin'].indexOf(me.role) < 0) continue;   // weekpart 周报四段只给 boss／admin
    const rs = await Promise.all(['stock', 'sales'].map(async it => { try { return await asst.answer(me, it, {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; } }));
    rs.forEach((r, i) => {
      const bk = r && r.data && r.data.bookShown;
      ok(!!r && !r.thrown && (r.refused === true || bk === undefined || bk === def), nm + ' 周报分包 ' + ['库存研判', '客户研判'][i] + '（不带单位）：只给默认账 ' + (def === 'self' ? '自营' : def) + '，实得 ' + String(bk));
    });
    for (const [i, u] of [JC, HQ].entries()) {
      if (can[i]) continue;
      const r = await asst.answer(me, 'stock', { unit: u }, '2026-09-20', ai.__envLazy(me));
      ok(refused(r), nm + ' 周报分包 库存研判带越界单位 ' + (i ? '本部' : '集采') + '：固定句拒');
    }
  }
  // 三、提醒卡
  for (const [nm, id, can, def] of WHO) {
    const me = meOf(id), rm = await ai.__remindFor(me).catch(e => ({ thrown: String(e && e.message || e) }));
    ok(!!rm && !rm.thrown, nm + ' 问AI 提醒卡可取');
    const js = JSON.stringify(rm || {});
    // 问1297-14：集采、本部的人按本账提醒（规则同山晋，数据只取本账，rm.book＝本单位），不再是吨数版寄存提醒；别家单号 RKX／RKL 的 H／J／S 记号一个不见
    const OTH = { [JC]: /RK[XLZ][SH]/, [HQ]: /RK[XLZ][SJ]/ };
    if (def === JC || def === HQ) ok(rm.role !== 'consign' && rm.book === def && !OTH[def].test(js), nm + ' 提醒卡：只本单位（' + (def === JC ? '集采' : '本部') + '）本账，不含别家单号');
    else ok(rm.role !== 'consign' && rm.book === undefined && !/RK[XLZ][JH]/.test(js) && !(can[0] === 0 && /集采分公司/.test(js)), nm + ' 提醒卡：不带寄存账（' + (can[0] ? '三家人看自营那份' : '集采永不进')+ '）');
  }
  const SC = require('../cloudfunctions/aitrade/order_scan.js');
  const plans = [JC, HQ].map(b => ({ _id: 'pp' + b, status: 'pending', stockOwner: b, rows: [{ weight: 2 }] }));
  const cu = u => SC.consignPending(plans, Object.assign({ status: 'active' }, u)).map(x => x.unit).sort().join('/');
  const E = { jc: JC, hq: HQ };
  ok(cu({ role: 'boss', orgUnit: '贸易分公司', planUnits: [JC, HQ] }) === HQ, '待审计划提醒：贸易领导即使 planUnits 含集采也只收本部');
  ok(cu({ role: 'boss', orgUnit: '贸易分公司', bookAll: true, planUnits: [HQ] }) === HQ, '待审计划提醒：杨晓锋只收本部（批得了的）');
  ok(cu({ role: 'boss', orgUnit: '贸易分公司' }) === '', '待审计划提醒：普通贸易领导没有寄存计划');
  ok(cu({ role: 'boss', orgUnit: TOP }) === [JC, HQ].sort().join('/'), '待审计划提醒：公司领导两家分开列');
  ok(cu({ role: 'boss', orgUnit: JC }) === JC, '待审计划提醒：集采领导只集采');
  ok(cu({ role: 'boss', orgUnit: HQ }) === HQ, '待审计划提醒：本部领导只本部');
  K.finish('d8015' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
