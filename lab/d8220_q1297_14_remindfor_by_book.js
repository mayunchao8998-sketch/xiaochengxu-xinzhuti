'use strict';
// -*- coding: utf-8 -*-
// 演练 d8220（问1297-14）：问AI 页提醒卡 remindFor 按「当前账」取本账提醒（问1297-12 已让推送 remind_scan 按本账开放，这里补问AI 页取数）。
//   规矩：集采、本部的人固定本单位账（服务端 ledgerUnit，不信客户端）；运维、杨晓锋、公司领导按前端当前账（e.book，bookgate.bookRead 判权）；
//   山晋自营的人（含贸易分公司领导）不变。每人每天 3 条上限、C01 排第一不变（推送 remind_scan.plan 与站内 remindDeck 两处都核）。
//   造数：三家各一份「入库两批（单号 RKL?）＋高价入库一批（单号 RKZ?，挂牌低于成本，触发 G15 浮亏）＋Φ20 无库存询价计划」，吨数、单号家家不同，串账一眼可见。
//   反证（直接跑本文件＝先跑正例，再自起子进程各撤一处，每个必须以 1 退出）：
//     1 本部／集采的人不按本账（bk 恒空＝拿到自营提醒）  2 本账取数改回自营单  3 运维忽略前端当前账（bk 不认 e.book）  4 取数不带账本参数（本账计划、库存层不按本账算，G20 丢）
const cp = require('child_process'), path = require('path');
const LM = require('./lib_d313x');
const MUTS = {
  '1': ['cloudfunctions/ai/index.js', "bk = data.ledgerUnit(me) || (bkR.deny ? '' : bkR.book);", "bk = (bkR.deny ? '' : bkR.book);"],
  '2': ['cloudfunctions/ai/index.js', "os = data.ordersFrom(await data.all('orders', {}), bk);", "os = data.ordersFrom(await data.all('orders', {}), '');"],
  '3': ['cloudfunctions/ai/index.js', "bk = data.ledgerUnit(me) || (bkR.deny ? '' : bkR.book);", "bk = data.ledgerUnit(me) || '';"],
  '4': ['cloudfunctions/ai/index.js', "await data.prices(), today(), inp.todayNo, bk));", "await data.prices(), today(), inp.todayNo));"]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TAG, ok } = D;
(async () => {
  if (!MUT) {
    const self = path.join(__dirname, 'd8220_q1297_14_remindfor_by_book.js');
    for (const m of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [self], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 280000 });
      ok(r.status === 1, '反证 MUT=' + m + '（撤 index.js 的一处按账）必须红：退出码 ' + r.status + (r.status === 1 ? '' : '（0＝撤了没红；2／3＝锚点没命中）'));
    }
  }
  const FAMS = ['', JC, HQ], PW = { '': 50, [JC]: 30, [HQ]: 12 };
  D.seedAll((X, U) => {
    FAMS.forEach(b => {
      X.orders.push(Object.assign({ _id: 'iZ' + TAG[b], code: 'RKZ' + TAG[b], mode: 'in', date: '2026-09-10', createTime: new Date('2026-09-10T08:00:00+08:00'), orgUnit: b || '贸易分公司', verified: true, settleStatus: 'settled',
        items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: 2 + (b === JC ? 1 : b === HQ ? 2 : 0), pieces: 4, settled: true, costPrice: 3500, costAmount: 7000 }], totalWeight: 2 }, b ? { stockOwner: b } : {}));
      X.plans.push({ _id: 'pq' + TAG[b], schemeCode: 'FA-PQ' + TAG[b], status: 'pending', stockOwner: b || undefined, salesOpenid: 'o-s' + TAG[b], orgUnit: b || '贸易分公司', createTime: new Date('2026-11-20T01:00:00Z'),
        rows: [{ spec: 'Φ20×12000', weight: PW[b], quotePrice: 3300 }] });
    });
  });
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'async function remindFor(me, e) {', to: 'module.exports.__remindFor = remindFor;\nasync function remindFor(me, e) {' }] });
  const meOf = id => Object.assign({}, S.users.find(u => u._openid === id));
  const rf = async (id, e) => ai.__remindFor(meOf(id), e);
  const mark = (r, b) => { const s = JSON.stringify(r); return s.indexOf('RKL' + TAG[b]) >= 0 || s.indexOf('RKZ' + TAG[b]) >= 0; };
  const marks = r => D.FAM.filter(b => mark(r, b)).map(b => D.NAME[b]).join('、');
  const only = (r, b) => mark(r, b) && D.FAM.filter(x => x !== b).every(x => !mark(r, x));
  const ids = r => (r.items || []).map(x => x.id).concat((r.slow || []).map(x => x.id));
  // 一、集采、本部的人：本账（不论带不带 book，也不论带别家的 book）
  console.log('一、集采、本部的人固定本单位账');
  for (const [nm, id, b] of [['集采领导', 'o-bj', JC], ['本部领导', 'o-bh', HQ], ['集采采购', 'o-pj', JC], ['本部采购', 'o-ph', HQ]]) {
    for (const e of [undefined, { book: b }, { book: b === JC ? HQ : JC }, { book: 'self' }]) {
      const r = await rf(id, e);
      ok(r && r.book === b && only(r, b), nm + ' 带 ' + JSON.stringify(e) + '：只得本账（' + b + '），实得单号归属 ' + marks(r));
    }
  }
  { const r = await rf('o-bh'); 
    ok(ids(r).indexOf('G19') >= 0 && JSON.stringify(r).indexOf('RKZH') >= 0 && !/RKZ[SJ]|RKL[SJ]/.test(JSON.stringify(r)), '本部领导：本账 G19 进价偏高条在，单号 RKZH，没有自营、集采的单号');
    const j = await rf('o-pj'), h = await rf('o-ph');
    ok(ids(j).indexOf('G20') >= 0 && /"30"|30/.test(JSON.stringify(j)) && !/"50"/.test(JSON.stringify(j)) && ids(h).indexOf('G20') >= 0, '采购 G20 缺货询价：集采收本账 30 吨询价、本部收本账 12 吨，不见自营 50 吨'); }
  // 二、山晋自营的人不变（贸易领导是 unit 档，仍不带账；自营业务经理、采购仍自营）
  console.log('二、山晋自营的人不变');
  for (const [nm, id] of [['贸易采购', 'o-pt'], ['贸易业务经理', 'o-st'], ['贸易领导', 'o-bt']]) {
    for (const e of [undefined, { book: JC }, { book: HQ }]) {
      const r = await rf(id, e);
      ok(r && r.book === undefined && !mark(r, JC) && !mark(r, HQ), nm + ' 带 ' + JSON.stringify(e) + '：不换账、不见集采本部单号（越权当自营）');
    }
  }
  { const r = await rf('o-pt'); ok(only(r, '') && ids(r).indexOf('G19') >= 0, '贸易采购收的是自营条目（G19，单号 RKZS），不见集采、本部'); }
  // 三、运维、杨晓锋、公司领导按前端当前账
  console.log('三、运维、杨晓锋、公司领导按前端当前账');
  for (const [nm, id, can] of [['运维', 'FAKE_admin', [JC, HQ]], ['杨晓锋', 'o-by', [JC, HQ]], ['公司领导', 'o-bc', [JC, HQ]]]) {
    const s0 = await rf(id), sj = await rf(id, { book: JC }), sh = await rf(id, { book: HQ }), sb = await rf(id, { book: 'self' }), s1 = await rf(id);
    ok(s0.book === undefined && only(s0, ''), nm + ' 不带账＝山晋：只见自营，实得 ' + marks(s0));
    ok(sj.book === JC && only(sj, JC), nm + ' 切到集采：只见集采，实得 ' + marks(sj));
    ok(sh.book === HQ && only(sh, HQ), nm + ' 切到本部：只见本部，实得 ' + marks(sh));
    ok(sb.book === undefined && only(sb, '') && s1.book === undefined && only(s1, ''), nm + ' 切回山晋（self／不带）：只见自营，实得 ' + marks(sb) + '／' + marks(s1));
  }
  // 四、每人每天 3 条上限、C01 第一：推送 remind_scan.plan 本账那份 + 站内 remindDeck 取前 3
  console.log('四、3 条上限、C01 第一');
  const RS = require('../cloudfunctions/aitrade/remind_scan.js'), RD = require('../miniprogram/pages/aiask/remindDeck.js');
  const NOW = Date.parse('2026-11-22T02:00:00Z');
  const users = D.FAM.reduce((a, b) => a.concat(S.users.filter(u => /^U/.test(u._id) && u.orgUnit === (b || '贸易分公司') && ['boss', 'purchase', 'sales'].indexOf(u.role) >= 0)), []);
  const pl = RS.plan({ orders: S.orders, plans: S.plans, prices: S.prices, users: users, remindRaw: null }, NOW);
  for (const [nm, id] of [['集采领导', 'o-bj'], ['本部领导', 'o-bh']]) {
    const mine = pl.filter(x => x.userId === 'U' + id);
    ok(mine.length >= 2 && mine.length <= 3, nm + ' 推送每天 2～3 条、最多 3 条（实 ' + mine.length + '：' + mine.map(x => x.id).join(',') + '）');
    ok(mine.length > 0 && mine[0].id === 'C01' && mine.filter(x => x.id === 'C01').length === 1, nm + ' 推送：C01 排第一且只一条');
  }
  for (const [nm, id, role, b] of [['集采领导', 'o-bj', 'boss', JC], ['本部领导', 'o-bh', 'boss', HQ], ['运维切集采', 'FAKE_admin', 'admin', JC]]) {
    const r = await rf(id, { book: b }), d = RD.deck({ rem: r }, role);
    ok(d.shown.length <= 3 && d.shown.length > 0 && d.shown.every(e => e.kind === 'rem'), nm + ' 站内今天的卡：不超 3 条（实 ' + d.shown.length + '）且来自本账');
  }
  // 五、前端当前账随 qRemind 带给服务端（utils/curbook.js 的跟账表）：切到集采／本部带 book，选自营不带
  { const CB = require('../miniprogram/utils/curbook.js'); CB.reset();
    ok(CB.follow('qRemind') && CB.withBook('qRemind', {}).book === undefined, '前端：qRemind 跟账；选自营不带 book');
    CB.set('集采分公司'); ok(CB.withBook('qRemind', {}).book === '集采分公司', '前端：切到集采，qRemind 带 book＝集采分公司'); CB.reset(); }
  K.finish('d8220' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
