'use strict';
// -*- coding: utf-8 -*-
// d7996 · 问1232／1233：三本账切换权限按人。前端 booksFor、服务端读口、导出账闸三处同一张表；每类至少一条反例；撤修反证。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7996_q1232_book_table_by_person.js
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
  console.log('\n【d7996】问1232／1233／1235 三本账切换权限按人：前端 booksFor＝服务端放行＝导出放行');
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

  const BU = require('../miniprogram/utils/bookunits.js');
  const boot = (who, ev) => call(who, Object.assign({ action: 'qBoot' }, ev));
  const exFn = C.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF] });
  const files = {}; C.stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
  const exp = async (who, unit) => { C.as(who); return exFn.main({ type: 'ledger', start: '2026-10-01', end: '2026-10-31', unit }); };
  const UNIT_OF = { self: '山晋自营', [JC]: JC, [BB]: BB };
  // 一张表（审核 11-21 问1232）：key → 能看的账
  const TABLE = { admin: ['self', JC, BB], boss: ['self', JC, BB], yxf: ['self', JC, BB], trb: ['self', BB], trk: ['self', BB], trp: ['self', BB], trs: ['self', BB],
    jcb: ['self'], jck: ['self'], jcp: ['self'], jcs: ['self'], bbb: ['self'], bbk: ['self'], bbs: ['self'], e0k: ['self', JC, BB], e0p: ['self'], e0s: ['self'] };
  const front = d => BU.booksFor({ role: d[1], orgUnit: d[2], bookAll: d[0] === 'FAKE_yxf' });
  console.log('\n══ ① 前端 booksFor 逐类对表；一本账不画条（pickItems 为空）══');
  for (const d of WHO) {
    const key = d[0].replace('FAKE_', ''), want = TABLE[key];
    if (!want) continue;
    const f = front(d);
    ok(JSON.stringify(f.map(k => k === 'self' || f.length > 1 ? k : k)) === JSON.stringify(want.length === 1 ? ['self'] : want), d[3] + '：booksFor＝' + JSON.stringify(want));
    ok((BU.pickItems({ role: d[1], orgUnit: d[2], bookAll: d[0] === 'FAKE_yxf' }).length > 0) === (want.length > 1), d[3] + '：' + (want.length > 1 ? '出分段' : '不画条、不出分段'));
  }
  console.log('\n══ ② 服务端读口：点名每一本账，放行与否＝前端 booksFor（含反例）══');
  for (const d of WHO) {
    const key = d[0].replace('FAKE_', ''), want = TABLE[key]; if (!want) continue;
    for (const b of [JC, BB]) {
      const r = await boot(d[0], { book: b });
      const can = want.indexOf(b) >= 0 || (want.length === 1 && (d[2] === b));
      ok(can ? r.ok === true : r.ok === false, d[3] + ' 点 ' + b + '：' + (can ? '放行' : '拒绝（越界账）'));
    }
  }
  const cs = await boot('FAKE_jcs', { book: BB }); const hq = await boot('FAKE_bbs', { book: JC }); const tr = await boot('FAKE_trs', { book: JC });
  ok(cs.ok === false && hq.ok === false && tr.ok === false, '反例：集采业务经理点本部、本部业务经理点集采、贸易业务经理点集采，一律拒');
  console.log('\n══ ③ 运维代办：按被代办人判（贸易领导非名单＝两账；名单内杨晓锋＝三账）══');
  const pa = await boot('FAKE_admin', { book: JC, asUid: 'U_FAKE_trb' }), pb = await boot('FAKE_admin', { book: BB, asUid: 'U_FAKE_trb' }), py = await boot('FAKE_admin', { book: JC, asUid: 'U_FAKE_yxf' });
  ok(pa.ok === false && pb.ok === true && py.ok === true, '运维代办非名单贸易领导：集采拒、本部放；代办杨晓锋：集采放');
  console.log('\n══ ④ 导出（问1233）：点名的账不在本人范围＝拒；范围内放行 ══');
  for (const d of WHO) {
    const key = d[0].replace('FAKE_', ''), want = TABLE[key]; if (!want) continue;
    for (const b of ['self', JC, BB]) {
      const r = await exp(d[0], UNIT_OF[b]);
      const can = want.length > 1 ? want.indexOf(b) >= 0 : d[2] === (b === 'self' ? '' : b);   // 集采、本部的人只导本单位那本（点自营也拒）
      const refused = r && r.ok === false && /没有权限导出这本账/.test(r.msg || '');
      ok(can ? !refused : refused, d[3] + ' 导出 ' + UNIT_OF[b] + '：' + (can ? '不被账闸拦' : '拒绝（没有权限导出这本账）'));
    }
  }
  console.log('\n══ ⑤ 撤修反证 ══');
  const ap = L.load('cloudfunctions/api/index.js', { replace: [{ from: ' || bookOutOfRange(me, event.book)', to: '' }] });
  L.as('FAKE_jcs'); const rr = await ap.main({ action: 'qBoot', book: BB });
  ok(!(rr && rr.ok === false), '反证：撤掉服务端越界账拒绝 → 集采业务经理点本部不再被拒（断言有效）');
  const ex2 = L.load('cloudfunctions/export/index.js', { drop: [L.FORMAL_OFF], replace: [{ from: "if (bookAllowOf(_role, _u.data[0], CSU).indexOf(event.unit) < 0) return { ok: false, msg: '没有权限导出这本账' };", to: '' }] });
  C.as('FAKE_jcs'); const re = await ex2.main({ type: 'ledger', start: '2026-10-01', end: '2026-10-31', unit: BB });
  ok(!(re && re.ok === false && /没有权限导出这本账/.test(re.msg || '')), '反证：撤掉导出账闸 → 集采业务经理导本部不再被拒（断言有效）');
  const bu = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/utils/bookunits.js'), 'utf8');
  const BU2 = new Function('require', 'module', 'exports', bu.replace("u === TRADE_UNIT) return ['self', HQ]", "u === TRADE_UNIT) return ['self', CS, HQ]"))
  const m2 = { exports: {} }; BU2(p => p.indexOf('orgunits') >= 0 ? require('../miniprogram/utils/orgunits.js') : require(p.replace('./', '../miniprogram/utils/')), m2, m2.exports);
  ok(m2.exports.booksFor({ role: 'boss', orgUnit: TRADE }).length === 3 && BU.booksFor({ role: 'boss', orgUnit: TRADE }).length === 2, '反证：把贸易四岗改回三本 → 非名单贸易领导多出集采（断言有效）');
  finish('d7996');
  setTimeout(() => process.exit(0), 50);
})();
