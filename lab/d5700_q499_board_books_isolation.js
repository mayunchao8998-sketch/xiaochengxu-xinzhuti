'use strict';
// -*- coding: utf-8 -*-
// d5700 · 问499 看板丙甲＋三家隔离（服务端按人锁账）
//   ① 各角色矩阵：公司领导、运维、杨晓锋（贸易分公司领导＝公司领导档）传 book 才切账、带 books 一次取齐三本；
//      集采领导、本部领导、贸易分公司以外的分公司领导、各岗员工（含没填单位的）传别家 book／books 一律只得本账，且不带 books。
//   ② 员工（库管、物采、业务经理）带本单位本月利润汇总 kpiBook（各家各自的数，不相加）；没填单位的员工不给。
//   ③ 旧前端不传 books：回包不带 books，行为不变。
//   ④ 撤修反证：撤掉「只有公司领导档、运维能切账」→ 员工越权拿到别家账（必红）；撤掉「空单位员工不给利润」→ 空单位员工拿到；
//      把公司领导档改成不含贸易分公司 → 杨晓锋的 books 没了（钉住杨晓锋走公司领导档）。
//   ⑤ 前端真页：公司领导三卡叠放切卡不再取数；集采领导只前卡；员工甲单块；撤修反证。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5700_q499_board_books_isolation.js
const C = require('./v15chain');
const L = require('./load');
const { ok, call, seed, sentReset, finish } = C;
const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部', TRADE = '贸易分公司', CC = '仓储物流分公司', TOP = '公司领导';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const inW = d => { const x = ((d && d.stock && d.stock.specAgg) || []).find(a => a._id === SPEC); return x ? r3(x.inW) : 0; };
const mk = (id, owner, w, price) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-10-05', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车' + id, party: 'FAKE_供方',
  items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: 1, settled: true, costPrice: price, costAmount: price * w }], totalWeight: w, totalCost: price * w },
  owner ? { stockOwner: owner } : {});
const BC = "function bookCanOf(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && (String(me.orgUnit || '') === OU.TOP_UNIT || me.bookAll === true))); }";
const sleep = ms => new Promise(r => setTimeout(r, ms));
const WHO = [];   // [oid, 岗位, 单位, 名]
(async () => {
  console.log('\n【d5700】问499 看板三本账：服务端按人锁账＋books 一次取齐＋员工本单位利润');
  const people = [['boss', 'boss', TOP, '公司领导'], ['yxf', 'boss', TRADE, '杨晓锋（贸易分公司领导，名单内）'], ['trb', 'boss', TRADE, '贸易分公司领导（非名单）'], ['emb', 'boss', '', '没填单位的领导'], ['jcb', 'boss', JC, '集采领导'], ['bbb', 'boss', BB, '本部领导'], ['ccb', 'boss', CC, '其他分公司领导'],
    ['jck', 'keeper', JC, '集采库管'], ['jcp', 'purchase', JC, '集采物采'], ['jcs', 'sales', JC, '集采业务经理'],
    ['bbk', 'keeper', BB, '本部库管'], ['bbs', 'sales', BB, '本部业务经理'],
    ['trk', 'keeper', TRADE, '贸易库管'], ['trp', 'purchase', TRADE, '贸易物采'], ['trs', 'sales', TRADE, '贸易业务经理'],
    ['e0k', 'keeper', '', '空单位库管'], ['e0p', 'purchase', '', '空单位物采'], ['e0s', 'sales', '', '空单位业务经理']];
  seed(function (X) {
    X.orders = [mk('SELF', '', 10, 3000), mk('JC1', JC, 20, 3100), mk('BB1', BB, 6, 3200)];
    people.forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] }, d[0] === 'yxf' ? { bookAll: true } : {}));
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (60 + i);
      WHO.push(['FAKE_' + d[0], d[1], d[2], d[3]]);
    });
  });
  sentReset();
  const boot = (who, ev) => call(who, Object.assign({ action: 'qBoot' }, ev));
  const api0 = L.load('cloudfunctions/api/index.js', { replace: [] });
  const mutCall = (api) => async (who, ev) => { L.as(who); return api.main(ev); };
  const KEYS = ['self', JC, BB], WANT = { self: 10, [JC]: 20, [BB]: 6 };

  console.log('\n══ ① 能切账的三类人：公司领导、运维、杨晓锋（books 一次三本，各自一份、不相加）══');
  for (const [who, nm] of [['FAKE_boss', '公司领导'], ['FAKE_admin', '运维'], ['FAKE_yxf', '杨晓锋']]) {
    for (const sel of KEYS) {
      const r = await boot(who, { book: sel, books: 1 });
      ok(r.ok && r.data.bookCan === true && r.data.bookShown === sel && inW(r.data) === WANT[sel], nm + ' 所点 ' + sel + '：顶层就是那本账 ' + WANT[sel] + '，bookCan＝true');
      const bs = (r.data && r.data.books) || [];
      ok(bs.length === 3 && bs.map(b => b.book).join() === KEYS.join(), nm + ' 点 ' + sel + '：books 三项、次序 自营／集采／本部');
      ok(bs.every(b => b.book === sel ? b.data === undefined : (b.data && b.data.bookShown === b.book && inW(b.data) === WANT[b.book])), nm + ' 点 ' + sel + '：另两本各自 bookShown 与吨数正确（' + KEYS.filter(k => k !== sel).map(k => WANT[k]).join('／') + '），所点那本不重复下发');
      ok(new Set(bs.filter(b => b.data).map(b => inW(b.data))).size === 2 && bs.every(b => !b.data || [30, 36, 26, 16].indexOf(inW(b.data)) < 0), nm + ' 点 ' + sel + '：反证——不相加');
    }
  }
  const o1 = await boot('FAKE_boss', { book: JC });
  ok(o1.ok && o1.data.books === undefined && inW(o1.data) === 20, '③ 旧前端不传 books：回包不带 books、顶层仍是所点集采 20');
  const o2 = await boot('FAKE_boss', {});
  ok(o2.ok && o2.data.books === undefined && inW(o2.data) === 10, '③ 不传 book、不传 books：自营 10，行为不变');

  console.log('\n══ ② 其余领导、全部员工：传别家 book／books 一律只得本账，不带 books ══');
  const OWN = { jcb: [JC, 20], bbb: [BB, 6], jck: [JC, 20], jcp: [JC, 20], jcs: [JC, 20], bbk: [BB, 6], bbs: [BB, 6] };
  for (const d of WHO) {
    const key = d[0].replace('FAKE_', '');
    if (['boss', 'yxf'].indexOf(key) >= 0) continue;
    const TT = ['trb', 'trk', 'trp', 'trs'].indexOf(key) >= 0, EK = key === 'e0k';   // 问1025：贸易四岗＝自营＋本部两账；问1004-51：没填单位的库管是共用库管，看板按所点账（岗位仍库管）
    for (const ev of [{ book: JC, books: 1 }, { book: BB, books: 1 }, { book: 'self', books: 1 }, { book: TRADE, books: 1 }]) {
      const r = await boot(d[0], ev);
      // 问1232-06（审核裁 11-21）：点名寄存账而本人这一档不在可选范围内＝拒（同 api bookKeysOf 一张表），不再静默回本账
      const ALLOW = { jcb: [JC], jck: [JC], jcp: [JC], jcs: [JC], bbb: [BB], bbk: [BB], bbs: [BB], trb: [BB], trk: [BB], trp: [BB], trs: [BB], e0k: [JC, BB] };
      if ((ev.book === JC || ev.book === BB) && (ALLOW[key] || []).indexOf(ev.book) < 0) { ok(r.ok === false, d[3] + ' 传 ' + JSON.stringify(ev) + '：越界账＝拒绝（问1232-06，不静默回本账）'); continue; }
      if (TT) {   // 问1025：只有自营＋本部，集采一律拿不到（传集采、贸易分公司、self 都只得自营；传本部得本部账）
        const want = ev.book === BB ? [BB, 6] : ['self', 10];
        ok(r.ok && r.data.bookCan === false && JSON.stringify(r.data.bookKeys) === JSON.stringify(['self', BB]) && (r.data.books || []).length <= 2 && (r.data.books || []).every(b => b.book === 'self' || b.book === BB) && r.data.bookShown === want[0] && inW(r.data) === want[1], d[3] + ' 传 ' + JSON.stringify(ev) + '：bookCan＝false、只有自营＋本部两账、不含集采，所点得 ' + want[0] + ' ' + want[1]);
        continue;
      }
      if (EK) {   // 问1004-51：共用库管按所点账给、不给 bookCan；问1125：库管看板三卡，books:1 时一次取齐三本（bookKeys 自营、集采、本部），岗位仍库管
        const w = ev.book === JC ? [JC, 20] : ev.book === BB ? [BB, 6] : ['self', 10];
        ok(r.ok && r.data.bookCan === false && JSON.stringify(r.data.bookKeys) === JSON.stringify(['self', JC, BB]) && (r.data.books || []).length === 3 && r.data.bookShown === w[0] && inW(r.data) === w[1], d[3] + ' 传 ' + JSON.stringify(ev) + '：共用库管按所点账 ' + w[0] + ' ' + w[1] + '、bookCan＝false、带 books 三本（问1125）');
        continue;
      }
      { const ownBk = key === 'jcb' ? JC : key === 'bbb' ? BB : null;   // 问1169（审核裁 11-21）：集采、本部领导点名别家账（含自营）＝拒，不静默回本人账
        if (ownBk && ev.book !== ownBk && ['self', JC, BB].indexOf(ev.book) >= 0) { ok(r.ok === false, d[3] + ' 传 ' + JSON.stringify(ev) + '：拒绝（不给别家账、不静默回本账）'); continue; } }
      ok(r.ok && r.data.bookCan === false && r.data.books === undefined, d[3] + ' 传 ' + JSON.stringify(ev) + '：bookCan＝false、不带 books');
      if (OWN[key]) ok(r.data.bookShown === OWN[key][0] && inW(r.data) === OWN[key][1], d[3] + ' 传 ' + ev.book + '：只得本账 ' + OWN[key][1]);
      else ok(inW(r.data) !== 20 && inW(r.data) !== 6 || key.indexOf('tr') === 0 && false, d[3] + ' 传 ' + ev.book + '：拿不到集采 20／本部 6 的账（实际 ' + inW(r.data) + '）');
    }
  }

  for (const who of ['FAKE_trb', 'FAKE_emb']) for (const ev of [{ book: JC, books: 1 }, { book: BB }, { books: 1 }]) {
    const r = await boot(who, ev);
    if ((who === 'FAKE_trb' && ev.book === JC) || (who === 'FAKE_emb' && (ev.book === JC || ev.book === BB))) { ok(r.ok === false, who.replace('FAKE_', '') + ' 传 ' + JSON.stringify(ev) + '：越界账＝拒绝（问1232-06）'); continue; }
    if (who === 'FAKE_trb') {   // 问1025：贸易分公司领导（非名单）＝自营＋本部两账，bookCan 仍 false，不含集采
      const wantB = ev.book === BB;
      ok(r.ok && r.data.bookCan === false && JSON.stringify(r.data.bookKeys) === JSON.stringify(['self', BB]) && (r.data.books || []).every(b => b.book === 'self' || b.book === BB) && r.data.bookShown === (wantB ? BB : 'self') && inW(r.data) === (wantB ? 6 : 10), 'trb 传 ' + JSON.stringify(ev) + '：两账（自营＋本部）、bookCan＝false、不含集采，所点得 ' + (wantB ? '本部 6' : '自营 10'));
      continue;
    }
    ok(r.ok && r.data.bookCan === false && r.data.books === undefined && r.data.bookShown === 'self' && inW(r.data) === (who === 'FAKE_emb' ? 0 : 10), who.replace('FAKE_', '') + ' 传 ' + JSON.stringify(ev) + '：' + (who === 'FAKE_emb' ? '不白屏但库存为 0（问499 修补四 4）' : '只得自营本账 10') + '、bookCan＝false、无 books（实际 ' + inW(r.data) + '）');   // 2026-11-03 问499 修补四 4：没填单位的领导 qBoot 不给自营库存数
  }
  console.log('\n══ ③ 员工本单位本月利润（kpiBook，FIFO 汇总）：各家各自的数；没填单位的不给 ══');
  const KB = { jck: 20, jcp: 20, jcs: 20, bbk: 6, bbs: 6, trk: 10, trp: 10, trs: 10 };
  for (const d of WHO) {
    const key = d[0].replace('FAKE_', '');
    if (!(key in KB) && key.indexOf('e0') !== 0) continue;
    const r = await boot(d[0], key === 'e0k' || key.indexOf('jc') !== 0 ? { books: 1 } : { book: JC, books: 1 });   // 问1004-51：空单位库管点了集采账就是集采账的库管视图，这里验他不点账
    const kb = r.ok && r.data.kpiBook;
    if (key in KB) ok(!!kb && ('gross' in kb || kb.ready === false) && r3(kb.avgStock) === KB[key] && !('cost' in kb) && !('outCost' in kb), d[3] + ' 带本单位 kpiBook：平均在库 ' + KB[key] + '，不下发成本（实际 ' + (kb ? r3(kb.avgStock) : '无') + '）');
    else ok(!kb, d[3] + ' 没填单位：不给利润汇总、不当全公司');
  }
  const lead = await boot('FAKE_boss', {});
  ok(lead.ok && lead.data.kpiBook === undefined, '公司领导不带 kpiBook（前端自算，口径不动）');

  console.log('\n══ ④ 撤修反证 ══');
  const bad1 = L.load('cloudfunctions/api/index.js', { replace: [{ from: BC, to: 'function bookCanOf(me) { return !!me; }' }] });
  const m1 = mutCall(bad1);
  const x1 = await m1('FAKE_trk', { action: 'qBoot', book: JC, books: 1 });
  ok(x1.ok && (inW(x1.data) === 20 || (x1.data.books || []).length === 3), '反证 a：撤掉「只有公司领导档、运维能切账」→ 贸易库管越权拿到集采账／三本账（必红的断言有效）');
  const x1b = await m1('FAKE_e0s', { action: 'qBoot', book: BB, books: 1 });
  ok(x1b.ok && (inW(x1b.data) === 6 || (x1b.data.books || []).length === 3), '反证 a：撤掉后空单位业务经理也能切到本部账');
  const bad2 = L.load('cloudfunctions/api/index.js', { replace: [{ from: "  const u = String(me.orgUnit || '');\n  if (!u) return undefined;\n  const view = consignUnitOf(me)", to: "  const u = String(me.orgUnit || '');\n  const view = consignUnitOf(me)" }] });
  const x2 = await mutCall(bad2)('FAKE_e0k', { action: 'qBoot' });
  ok(x2.ok && !!x2.data.kpiBook, '反证 b：撤掉「没填单位的员工不给利润」→ 空单位库管拿到了利润汇总');
  const bad3 = L.load('cloudfunctions/api/index.js', { replace: [{ from: BC, to: "function bookCanOf(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && String(me.orgUnit || '') === '公司领导')); }" }] });
  const x3 = await mutCall(bad3)('FAKE_yxf', { action: 'qBoot', book: JC, books: 1 });
  ok(!x3.ok || x3.data.bookCan === false && (x3.data.books || []).length <= 2 && (x3.data.books || []).every(b => b.book !== JC), '反证 c：撤掉名单认定（bookAll）→ 杨晓锋失去三卡（钉住「杨晓锋靠服务端名单、不是靠单位名」）');
  const bad5 = L.load('cloudfunctions/api/index.js', { replace: [{ from: BC, to: "function bookCanOf(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && OU.isFullUnit(me.orgUnit))); }" }] });
  const x5 = await mutCall(bad5)('FAKE_trb', { action: 'qBoot', book: JC, books: 1 });
  ok(x5.ok && x5.data.bookCan === true && (x5.data.books || []).length === 3, '反证 e：判定退回按 FULL_UNITS → 非名单的贸易分公司领导也拿到三卡（必红的断言有效）');
  const x5b = await mutCall(bad5)('FAKE_emb', { action: 'qBoot', book: JC, books: 1 });
  ok(x5b.ok && x5b.data.bookCan === true, '反证 e：退回后没填单位的领导也成了三卡档（现在不是）');
  const bad4 = L.load('cloudfunctions/api/index.js', { replace: [{ from: "if (e && e.books && !e._booksInner && bookKeysOf(me)) {", to: "if (false) {" }] });
  const x4 = await mutCall(bad4)('FAKE_boss', { action: 'qBoot', book: 'self', books: 1 });
  ok(x4.ok && x4.data.books === undefined, '反证 d：撤掉 books 取齐 → 回包没有 books（前端切卡要重取，断言有效）');

  console.log('\n══ ⑤ 前端真页：丙三卡切卡不再取数；集采领导单卡；员工甲单块 ══');
  const { mkPage } = require('./mpload');
  const W = globalThis.wx;
  W.createSelectorQuery = () => { const q = { in: () => q, select: () => q, selectAll: () => q, fields: () => q, boundingClientRect: () => q, node: () => q, exec: cb => { if (typeof cb === 'function') cb([null]); } }; return q; };
  W.pageScrollTo = () => {};
  let nBoot = 0;
  const mkCall = who => async (a, d) => {
    const ev = Object.assign({ action: a }, d || {});
    if (a === 'qBoot') nBoot++;
    const r = await call(who, ev);
    if (!r || r.ok === false) throw new Error((r && r.msg) || 'fail');
    return r.data;
  };
  const open = async (who, me, h) => {
    const pg = mkPage('pages/stock/index.js', Object.assign({ alert: () => {}, askNotice: async () => true, me: me }, h || {}, { call: mkCall(who) }));
    pg.getTabBar = () => null;
    pg.onLoad({}); pg.onShow(); await sleep(200);
    return pg;
  };
  const meOf = (oid, role, unit) => ({ _id: 'U_' + oid, _openid: oid, role: role, status: 'active', orgUnit: unit });
  const pick = async (pg, k) => { pg.pickBook({ currentTarget: { dataset: { k } } }); await sleep(120); };
  const tot = pg => Number(pg.data.total);
  W._store = { user_role: 'admin' };
  nBoot = 0;
  let pg = await open('FAKE_admin', meOf('FAKE_admin', 'admin', ''));
  ok(pg.data.cardMode === 'tri' && nBoot === 1, '运维：丙三卡，首次只取 1 次（带 books）（取了 ' + nBoot + ' 次）');
  ok(pg.data.bookTops.map(t => t.n).join() === '集采,本部' && pg.data.cardOn.n === '自营', '运维：前卡自营，卡顶露集采、本部');
  ok(pg.data.bookTops.map(t => t.tons).join() === '20.000,6.000', '运维：卡顶在库吨 集采 20.000、本部 6.000');
  await pick(pg, JC);
  ok(nBoot === 1, '运维切集采：不再取数（累计仍 ' + nBoot + ' 次）');
  ok(pg.data.cardOn.n === '集采' && tot(pg) === 20 && pg.data.bookTops.map(t => t.n).join() === '自营,本部', '运维切集采：前卡集采、总数 20、卡顶自营、本部（实际 ' + pg.data.total + '）');
  await pick(pg, BB);
  ok(nBoot === 1 && tot(pg) === 6 && pg.data.cardOn.n === '本部', '运维切本部：不再取数、总数 6');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  // 反证：撤掉「切卡用缓存」→ 切卡又重取
  W._store = { user_role: 'admin' }; nBoot = 0;
  const pgx = await open('FAKE_admin', meOf('FAKE_admin', 'admin', ''), { srcReplace: [{ from: 'this._useBookCache = !!(this._bootBooks && this._bootBooks[k]);', to: 'this._useBookCache = false;' }] });
  await pick(pgx, JC);
  ok(nBoot === 2 && tot(pgx) === 20, '反证：撤掉切卡缓存 → 切卡重取（累计 ' + nBoot + ' 次），断言有效');
  pgx.onHide && pgx.onHide(); pgx.onUnload && pgx.onUnload();

  W._store = { user_role: 'boss' }; nBoot = 0;
  pg = await open('FAKE_yxf', meOf('FAKE_yxf', 'boss', TRADE));
  ok(pg.data.cardMode === 'tri' && pg.data.bookTops.length === 2 && nBoot === 1, '杨晓锋本人：丙三卡（公司领导档）、一次取齐');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  W._store = { user_role: 'boss' }; nBoot = 0;
  pg = await open('FAKE_trb', meOf('FAKE_trb', 'boss', TRADE));
  ok(pg.data.cardMode === 'one' && pg.data.bookTabs.length === 0 && pg.data.bookTops.length === 0 && pg.data.cardName === '自营' && tot(pg) === 10, '非名单的贸易分公司领导：服务端不认三卡，前端降成单卡（自营 10）、不露另两家卡顶');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  W._store = { user_role: 'boss' }; nBoot = 0;
  pg = await open('FAKE_jcb', meOf('FAKE_jcb', 'boss', JC));
  ok(pg.data.cardMode === 'one' && pg.data.bookTabs.length === 0 && pg.data.bookTops.length === 0 && pg.data.cardName === '集采' && pg.data.cardTag === '', '集采领导：只出本家前卡，不露另两家卡顶，卡名集采、不带待定标签（问499）');
  ok(tot(pg) === 20, '集采领导：只看到集采 20');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  W._store = { user_role: 'boss' };
  pg = await open('FAKE_bbb', meOf('FAKE_bbb', 'boss', BB));
  ok(pg.data.cardMode === 'one' && pg.data.bookTops.length === 0 && pg.data.cardName === '本部' && tot(pg) === 6, '本部领导：单卡、本部 6');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  for (const [oid, role, unit, nm, nameWant, w] of [['FAKE_jcs', 'sales', JC, '集采业务经理', '集采', 20], ['FAKE_trs', 'sales', TRADE, '贸易业务经理', '自营', 10], ['FAKE_trp', 'purchase', TRADE, '贸易物采', '自营', 10]]) {
    W._store = { user_role: role };
    pg = await open(oid, meOf(oid, role, unit));
    if (unit === TRADE) {   // 问1153：贸易物采、业务经理出「自营／本部」两段（旧 pin：甲单块、无切换条）；集采仍不给
      ok(pg.data.isStaffV === true && pg.data.kfront === true && pg.data.bookTabs.map(t => t.n).join('|') === '自营|本部', nm + '：出 自营｜本部 两段，不含集采');
    } else ok(pg.data.cardMode === 'flat' && pg.data.isStaffV === true && pg.data.bookTops.length === 0 && pg.data.cardName === nameWant, nm + '：甲单块、无卡顶无三家图例（卡名 ' + pg.data.cardName + '）');
    ok(pg.data.kpiReady === true && pg.data.kpi.avgStock === w.toFixed(3), nm + '：本单位周转数据来自服务端 kpiBook（平均在库 ' + pg.data.kpi.avgStock + '）');
    pg.openKpi({ currentTarget: { dataset: { k: 'profit' } } });
    ok(!pg.data.kpiSheet, nm + '：员工点不开含成本的明细');
    pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  }
  // 问1125：库管看板三卡（预览通过）——共用库管三卡、贸易库管两卡、集采／本部库管单卡；其余员工仍甲单块；库管仍不给钱明细
  console.log('\n══ ⑤b 库管看板卡（问1125）══');
  const kpg = async (oid, unit, h) => { W._store = { user_role: 'keeper' }; nBoot = 0; const g = await open(oid, meOf(oid, 'keeper', unit), h); return g; };
  pg = await kpg('FAKE_e0k', '');
  ok(pg.data.cardMode === 'tri' && pg.data.kfront === true && pg.data.bookTabs.length === 3 && pg.data.cardOn.n === '自营' && pg.data.bookTops.map(t => t.n).join() === '集采,本部' && nBoot === 1, '共用库管：三卡、前卡自营、卡顶集采本部、首次只取 1 次（取了 ' + nBoot + ' 次）');
  await pick(pg, JC);
  ok(nBoot === 1 && pg.data.cardOn.n === '集采' && tot(pg) === 20, '共用库管切集采：不再取数、总数 20');
  ok(pg.data.isKeeperV === true && pg.data.canReport === false, '共用库管：仍是库管（isKeeperV）、不开经营报告（canReport 假）');
  pg.openKpi({ currentTarget: { dataset: { k: 'profit' } } });
  ok(!pg.data.kpiSheet, '共用库管：点利润仍点不开含成本明细');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  pg = await kpg('FAKE_trk', TRADE);
  ok(pg.data.cardMode === 'tri' && pg.data.kfront === true && pg.data.bookTabs.map(t => t.n).join() === '自营,本部' && pg.data.bookTops.map(t => t.n).join() === '本部' && pg.data.cardOn.n === '自营' && tot(pg) === 10, '贸易库管：两卡（自营前卡、卡顶本部）、自营 10');
  await pick(pg, BB);
  ok(pg.data.cardOn.n === '本部' && tot(pg) === 6 && nBoot === 1, '贸易库管切本部：总数 6、不再取数');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  for (const [oid, unit, nm, want, w] of [['FAKE_jck', JC, '集采库管', '集采', 20], ['FAKE_bbk', BB, '本部库管', '本部', 6]]) {
    pg = await kpg(oid, unit);
    ok(pg.data.cardMode === 'one' && pg.data.kfront === true && pg.data.bookTabs.length === 0 && pg.data.bookTops.length === 0 && pg.data.cardName === want && tot(pg) === w, nm + '：单卡不切换、卡名 ' + want + '、在库 ' + w);
    pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  }
  for (const [oid, role, unit, nm] of [['FAKE_trs', 'sales', TRADE, '贸易业务经理'], ['FAKE_trp', 'purchase', TRADE, '贸易物采']]) {
    W._store = { user_role: role };
    pg = await open(oid, meOf(oid, role, unit));
    ok(pg.data.kfront === true && pg.data.bookTabs.length === 2 && !pg.data.bookTabs.some(t => t.k === '集采分公司'), nm + '：问1153 起出 自营｜本部 切换条（旧 pin：甲单块、无切换条），无集采');
    pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  }
  const kwx = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/stock/index.wxml'), 'utf8');
  ok(/wx:if="\{\{kpiReady && !error && \(canReport \|\| kfront\)\}\}"/.test(kwx) && /isStaffV && !canReport && !kfront/.test(kwx), 'wxml：前卡块认 canReport 或 kfront，甲单块让位 kfront');
  pg = await kpg('FAKE_e0k', '', { srcReplace: [{ from: 'kfront: _kb || _kone', to: 'kfront: false' }] });
  ok(pg.data.kfront === false && pg.data.bookTabs.length === 3, '反证：撤掉 kfront → 库管卡不出（断言有效）');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  pg = await kpg('FAKE_e0k', '', { srcReplace: [{ from: 'boot.bookCan === false && !this._staffBooks &&', to: 'boot.bookCan === false &&' }] });
  ok(pg.data.bookTabs.length === 0, '反证：撤掉「库管多账不按 bookCan 收条」→ 切换条被收掉（断言有效）');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  const wx2 = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/stock/index.wxml'), 'utf8');
  ok(wx2.indexOf('全公司周转') < 0, 'wxml 不再有「全公司周转」标签');
  ok(!/salesInv:[^\n]*'贸易分公司'/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/stock/index.js'), 'utf8')), 'stock/index.js salesInv 不再写死「贸易分公司」');
  finish('d5700');
  setTimeout(() => process.exit(0), 50);
})();
