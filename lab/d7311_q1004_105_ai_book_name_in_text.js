'use strict';
// -*- coding: utf-8 -*-
// d7311 · 问1004-105：回包正文末一行带可念的中文账本名（自营账／集采分公司账／物资贸易总部账），模型只看得到 text 不看 data。基于 d7310 的取数循环；反证：撤掉 assistant.js answerCore 出口的 BOOK_LINE 前缀→全红。原 d7310 说明：问1004-87：AI 所有账本相关取数工具回包都带 data.bookShown／bookCan（同 getStock，问1004-60）。每个工具一条断言（自营领导看到 self、bookCan=false；公司领导 bookCan=true）；
//   集采领导可问的吨数类工具另验 bookShown＝集采分公司。只验工具输出，不调模型。反证：MUT 见 lab 注释——撤掉 assistant.js answerCore 出口的标记（LEDGER_BOOK 判断）→ 全部转红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, SALES, BOSS, ACC, SPEC, ok, note } = D;
(async () => {
  const LOG = console.log;
  const env = K.load([]);
  D.seedAll();
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const A = { spec: SPEC, quote: 4000, tons: 10, qty: 10, truck: '晋A00001', from: '2026-09-01', to: '2026-09-20', days: 30 };
  const tc = async (id, tool, args) => {
    const me = Object.assign({}, S.users.find(u => u._openid === id));
    try { return await asst.answer(me, asst.TOOLS[tool].intent, Object.assign({}, A, args || {}), '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; }
  };
  const d = r => (r && r.data) || {};
  const TOOLS = ['getHolding', 'getStockValue', 'getRunout', 'getInboundBatches', 'getOutbound', 'getSales', 'getMargin', 'getMyProfit', 'getBizSummary', 'getArrivals',
    'getBreakevenFifo', 'getHoldInterest', 'getLossJudge', 'getSellOrHold', 'getSpecPriority', 'getProfitRemind', 'getBreakeven', 'getMarginCompare', 'getWeekDiff',
    'getVehicleTrips', 'getFunnel', 'getShipShift', 'getPriceCheck'];
  const CONSIGN = ['getOutbound', 'getArrivals'];   // 集采、本部的人只许问吨数类
  const unseen = [];
  // 自营口径：先用自营领导，被岗位闸拒（refused）的工具换自营业务经理、物采再试——总要有一个自营岗位的人拿到真回包，才验得了标记
  const SELF = [['自营领导', BOSS[TR]], ['自营业务经理', SALES[TR]], ['自营物采', K.PUR[TR]], ['老领导', ACC.oldBoss], ['贸易领导', ACC.tradeBoss]];
  for (const t of TOOLS) {
    let got = null;
    for (const [nm, id] of SELF) { const r = await tc(id, t); console.log = LOG; if (r && !r.refused && !r.cands && !r.thrown && r.data !== undefined) { got = [nm, r]; break; } if (!got) got = [nm, r, 1]; }
    if (got && !got[2]) ok(/\n（以上数据取自：自营账）/.test(String(got[1].text)), t + '：' + got[0] + '回包正文末段（账本行）带「自营账」（实得 ' + String(got[1].text).slice(-40) + '）');
    if (got && !got[2]) ok(d(got[1]).bookShown === 'self' && d(got[1]).bookCan === false, t + '：' + got[0] + '回包 bookShown＝self、bookCan＝false（实得 ' + d(got[1]).bookShown + '／' + d(got[1]).bookCan + '）');
    else unseen.push(t + '（自营三岗都拒：' + String(got && (got[1].thrown || got[1].text) || '').slice(-40) + '）');
    const h = await tc(ACC.topBoss, t); console.log = LOG;
    if (h && (h.refused || h.cands || h.thrown)) unseen.push(t + '·公司领导');
    else { ok(/\n（以上数据取自：.+账）/.test(String(h.text)), t + '：公司领导回包正文末段（账本行）带账本名（实得 ' + String(h.text).slice(-40) + '）');
    ok(d(h).bookCan === true && !!d(h).bookShown, t + '：公司领导回包 bookCan＝true、bookShown 非空（实得 ' + d(h).bookShown + '／' + d(h).bookCan + '）'); }
  }
  for (const t of CONSIGN) for (const b of [JC, HQ]) {
    const r = await tc(BOSS[b], t); console.log = LOG;
    ok(String(r.text).indexOf('\n（以上数据取自：' + b + '账）') > 0, NAME[b] + '领导 ' + t + '：正文末段（账本行）带「' + b + '账」（实得 ' + String(r.text).slice(-40) + '）');
    ok(d(r).bookShown === b && d(r).bookCan === false, NAME[b] + '领导 ' + t + '：bookShown＝' + b + '（实得 ' + d(r).bookShown + '／' + d(r).bookCan + '）');
  }
  // 问1004-88（审核补 -87 盲点）：getFunnel／getShipShift 自营三岗（领导、业务经理、物采）被岗位闸拒＝设计如此；拒答不带账本标记、不漏数——每岗每工具一条
  for (const t of ['getFunnel', 'getShipShift']) for (const [nm, id] of [['自营领导', BOSS[TR]], ['自营业务经理', SALES[TR]], ['自营物采', K.PUR[TR]]]) {
    const r = await tc(id, t); console.log = LOG;
    ok(r && r.refused === true && d(r).bookShown === undefined && !(r.table && r.table.length), t + '：' + nm + '被拒，不带 bookShown、无表格（实得 refused=' + (r && r.refused) + '／' + d(r).bookShown + '）');
  }
  if (unseen.length) note('岗位闸拒答、无标记可验（getFunnel／getShipShift 自营三岗已另有拒答断言）：' + unseen.join('；'));
  note('没验到：AI 模型自由回答里是否口头说出账本名（问1004-88 另做）');
  K.finish('d7311');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
