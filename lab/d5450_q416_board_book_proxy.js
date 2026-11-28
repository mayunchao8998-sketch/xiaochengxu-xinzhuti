'use strict';
// -*- coding: utf-8 -*-
// d5450 · 问416 看板切自营／集采／本部三格数一样（11-01 用户：「集采，本部，自营这三个单位的数据为什么还是一样？数据隔离还没做？」）
//   查因：服务端按账取数在桩上是对的（d3977）；真机运维「替谁办」代办一位非公司级领导（如仓储物流分公司领导）时，
//   前端判筛选条用的是「视角岗位 boss ＋ 本机缓存的运维本人单位」，服务端却按被代办人判账（不许切，book 一律不理），
//   于是筛选条照出、三格点哪个都回自营那一份——数一样、集采格还带着钱。另有切账连点时旧回包可能盖到新账上。
//   修法：① 前端代办时按被代办人单位判筛选条；② 服务端 qBoot 回 bookCan／bookShown，前端对不上就收起筛选条回本人账，绝不把别的账的数标成所点的账；
//        ③ 看板 load 只认最后一次发出的回包。
//   本条钉：三单位各自的数（10／20／6，带反证：不得出现相同或相加数）；代办非公司级领导时筛选条不出、服务端 bookCan=false；
//         反证一：把前端判据换回旧写法（用运维本人单位），筛选条会出，但点「集采」后页面自己收起筛选条、显示自营 10，不会标着集采显示 10；
//         反证二：旧回包晚到不盖新账。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5450_q416_board_book_proxy.js
const C = require('./v15chain');
const { ok, call, seed, sentReset, finish } = C;
const SPEC = 'Φ16×12000';
const JC = '集采分公司', BB = '物资贸易总部', TRADE = '贸易分公司', CC = '仓储物流分公司';
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const inW = d => { const x = ((d && d.stock && d.stock.specAgg) || []).find(a => a._id === SPEC); return x ? r3(x.inW) : 0; };
const mk = (id, owner, w, price) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-10-05', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_车' + id, party: 'FAKE_供方',
  items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: 1, settled: true, costPrice: price, costAmount: price * w }], totalWeight: w, totalCost: price * w },
  owner ? { stockOwner: owner } : {});
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  console.log('\n【d5450】问416 看板三本账：代办、回包核对、旧回包不盖新账');
  seed(function (X) {
    X.orders = [mk('SELF', '', 10, 3000), mk('JC1', JC, 20, 3100), mk('BB1', BB, 6, 3200)];
    [['CCb', 'boss', CC], ['TRb', 'boss', TRADE], ['JCb', 'boss', JC], ['BBb', 'boss', BB]].forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2], bookAll: d[0] === 'TRb' ? true : undefined });   // 问499 追加：杨晓锋靠服务端名单（用户档 bookAll）认三卡，不再靠单位名
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (80 + i);
    });
  });
  sentReset();
  const boot = async (who, ev) => { const r = await call(who, Object.assign({ action: 'qBoot' }, ev)); return r; };

  console.log('\n══ ① 服务端：三本账各自的数，回包标明给的是哪本 ══');
  for (const [who, ex, nm] of [['FAKE_admin', {}, '运维本人'], ['FAKE_admin', { asUid: 'U_FAKE_TRb' }, '运维代办杨晓锋（贸易分公司领导）'], ['FAKE_TRb', {}, '杨晓锋本人']]) {
    const a = await boot(who, Object.assign({ book: 'self' }, ex)), j = await boot(who, Object.assign({ book: JC }, ex)), b = await boot(who, Object.assign({ book: BB }, ex));
    ok(a.ok && j.ok && b.ok, nm + ' 三次取数都成功');
    ok(inW(a.data) === 10 && inW(j.data) === 20 && inW(b.data) === 6, nm + ' 自营／集采／本部＝10／20／6（实际 ' + [inW(a.data), inW(j.data), inW(b.data)].join('／') + '）');
    ok(new Set([inW(a.data), inW(j.data), inW(b.data)]).size === 3 && [36, 30, 26, 16].indexOf(inW(a.data)) < 0, nm + ' 反证：三格不相同、不相加');
    ok(a.data.bookShown === 'self' && j.data.bookShown === JC && b.data.bookShown === BB, nm + ' 回包 bookShown 与所点一致');
    ok(a.data.bookCan === true && j.data.bookCan === true, nm + ' bookCan＝true');
    ok(!j.data.noMoney && !b.data.noMoney && !a.data.noMoney, nm + ' 三本账都带钱（问1184-03：没有按单位去钱，回包不带 noMoney）');
  }

  console.log('\n══ ② 服务端：代办／本人是非公司级领导，book 不理、回包说清楚 ══');
  for (const [who, ex, nm] of [['FAKE_admin', { asUid: 'U_FAKE_CCb' }, '运维代办仓储物流分公司领导'], ['FAKE_CCb', {}, '仓储物流分公司领导本人']]) {
    const j = await boot(who, Object.assign({ book: JC }, ex));
    ok(j.ok === false, nm + ' 传 book=集采：拒绝（问1232-06：越界账不再静默回本账，不会再有「三格一样」）');
    ok(!j.ok && !(j.data && (j.data.noMoney || inW(j.data) === 20)), nm + ' 拿不到集采账的 20（反证：服务端不越权）');
  }
  for (const [who, unit, w] of [['FAKE_JCb', JC, 20], ['FAKE_BBb', BB, 6]]) {
    const r = await boot(who, { book: 'self' });
    ok(r.ok === false, unit + ' 领导传 self（自营）：拒绝（问1169 审核裁 11-21：别家账一律拒，不再静默回本账）');
    const r2 = await boot(who, { book: unit });
    ok(r2.ok && r2.data.bookCan === false && r2.data.bookShown === unit && inW(r2.data) === w, unit + ' 领导点名本单位：照常给本账 ' + w);
  }

  console.log('\n══ ③ 前端真页：运维本人切三账，屏上数跟着换 ══');
  const { mkPage } = require('./mpload');
  const W = globalThis.wx;
  W.createSelectorQuery = () => { const q = { in: () => q, select: () => q, selectAll: () => q, fields: () => q, boundingClientRect: () => q, node: () => q, exec: cb => { if (typeof cb === 'function') cb([null]); } }; return q; };
  W.pageScrollTo = () => {};
  const ADMIN = { _id: 'U_FAKE_admin', _openid: 'FAKE_admin', role: 'admin', status: 'active', orgUnit: '' };
  const mkCall = (who, delay) => async (a, d) => {
    const ev = Object.assign({ action: a }, d || {});
    const px = W._store.proxy_as; if (px && px.uid) ev.asUid = px.uid;
    if (delay) await sleep(delay(ev));
    const r = await call(who, ev);
    if (!r || r.ok === false) throw new Error((r && r.msg) || 'fail');
    return r.data;
  };
  const open = async (h) => {
    const pg = mkPage('pages/stock/index.js', Object.assign({ alert: () => {}, askNotice: async () => true, me: ADMIN }, h));
    pg.getTabBar = () => null;
    pg.onLoad({}); pg.onShow(); await sleep(150);
    return pg;
  };
  const pick = async (pg, k) => { pg.pickBook({ currentTarget: { dataset: { k } } }); await sleep(150); };
  const tot = pg => Number(pg.data.total);
  W._store = { user_role: 'admin' };
  let pg = await open({ call: mkCall('FAKE_admin') });
  ok(pg.data.bookTabs.length === 3 && tot(pg) === 10, '运维本人：筛选条三格，默认自营 10（实际 ' + pg.data.total + '）');
  await pick(pg, JC); ok(pg.data.bookSel === JC && tot(pg) === 20 && !pg.data.noMoney, '点集采：20、带钱（实际 ' + pg.data.total + '）');
  await pick(pg, BB); ok(pg.data.bookSel === BB && tot(pg) === 6 && !pg.data.noMoney, '点本部：6、带钱（实际 ' + pg.data.total + '）');
  await pick(pg, 'self'); ok(pg.data.bookSel === 'self' && tot(pg) === 10, '点自营：回 10');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();

  console.log('\n══ ④ 前端真页：运维代办仓储物流分公司领导，筛选条不出 ══');
  W._store = { user_role: 'boss', role_preview: 1, proxy_as: { uid: 'U_FAKE_CCb', name: 'FAKE_人80', role: 'boss', roleName: '领导', unit: CC } };
  pg = await open({ call: mkCall('FAKE_admin') });
  ok(pg.data.bookTabs.length === 0, '代办非公司级领导：筛选条不出（修前会出三格，点哪个都是同一份）');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();
  // 反证一：前端判据换回旧写法（用运维本人单位），筛选条会出；点集采后服务端回 bookCan=false，页面自己收起、显示本人账，不标着集采显示别的数
  W._store = { user_role: 'boss', role_preview: 1, proxy_as: { uid: 'U_FAKE_CCb', name: 'FAKE_人80', role: 'boss', roleName: '领导', unit: CC } };
  pg = await open({ call: mkCall('FAKE_admin'), srcReplace: [{ from: "const _uMe = _px ? { role: _px.role, orgUnit: _px.unit } : _me;", to: 'const _uMe = _me;' }] });
  ok(pg.data.bookTabs.length === 0, '反证一：旧判据下筛选条首次取数后即被服务端 bookCan=false 收起');
  pg.data.bookTabs = [{ k: 'self', n: '自营' }, { k: JC, n: '集采' }, { k: BB, n: '本部' }];
  await pick(pg, JC);
  // 问1232-06：服务端现在直接拒越界的账（不再回 bookCan=false 让页面收起）——旧判据的页面硬点集采，拿不到任何数（0），不会显示别的账的数
  ok((pg.data.bookSel === 'self' && pg.data.bookTabs.length === 0) || tot(pg) === 0, '反证一：硬点集采，服务端拒绝：页面收回自营或一个数也不显示');
  ok(!(pg.data.bookSel === JC && tot(pg) !== 0 && tot(pg) !== 20), '反证一：绝不出现「标着集采、显示的不是集采账」（拒绝后总数为 0）');
  pg.onHide && pg.onHide(); pg.onUnload && pg.onUnload();

  console.log('\n══ ⑤ 前端真页：旧回包晚到不盖新账 ══');
  W._store = { user_role: 'admin' };
  pg = await open({ call: mkCall('FAKE_admin', ev => (ev.action === 'qBoot' && !ev.book ? 200 : 0)) });
  await sleep(200);
  pg.load();                       // 自营这次慢（200ms）
  pg.pickBook({ currentTarget: { dataset: { k: JC } } });   // 立刻切集采（快）
  await sleep(400);
  ok(pg.data.bookSel === JC && tot(pg) === 20, '慢的自营回包后到，屏上仍是集采 20（实际 ' + pg.data.total + '）');
  // 反证二：去掉序号守卫，旧回包会盖上来
  W._store = { user_role: 'admin' };
  const pg2 = await open({ call: mkCall('FAKE_admin', ev => (ev.action === 'qBoot' && !ev.book ? 200 : 0)), srcReplace: [{ from: 'if (_seq !== this._loadSeq) throw STALE;', to: '' }] });
  await sleep(200);
  pg2.load(); pg2.pickBook({ currentTarget: { dataset: { k: JC } } });
  await sleep(400);
  ok(pg2.data.bookSel === JC && tot(pg2) === 10, '反证二：没有守卫时旧回包盖上来（集采格显示自营 10），守卫确有作用');
  [pg, pg2].forEach(p => { p.onHide && p.onHide(); p.onUnload && p.onUnload(); });
  finish('d5450');
  setTimeout(() => process.exit(0), 50);
})();
