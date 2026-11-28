'use strict';
// -*- coding: utf-8 -*-
// d7190 · 问1014 专查公用造数（不单独跑；d7191～d7196 引用）
//   用户 11-12 原话：库管只有一个，不分贸易、集采和本部，三个单位用同一个库管；三个单位一定要有不同的账。
//   三本账：stockOwner 空＝自营（贸易分公司）、集采分公司＝集采、物资贸易总部＝本部。
//   同一个库管在账号上可能出现的五种写法（单位字段四种＋带寄存授权一种），演练逐个过：
//     o-k0 单位为空｜o-kt 贸易分公司｜o-kh 物资贸易总部｜o-kj 集采分公司｜o-kg 贸易分公司且带两家寄存授权（unitStockSubmitUnits／unitStockReadUnits）
//   断言一律按新口径写：库管对三家都能做、都能看，但每笔落明确账本、看时三家分列。现在不满足的照实记红，红＝缺陷。
const path = require('path'), Module = require('module');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
require('./clock_after_launch');   // 北京 2026-09-20 10:00
const C = require('./v15chain');
const { S, as, stub, seed } = C;
const L = require('./load');
const JC = '集采分公司', HQ = '物资贸易总部', TR = '贸易分公司';
const FAM = ['', JC, HQ], NAME = { '': '自营', [JC]: '集采', [HQ]: '本部' }, TAG = { '': 'S', [JC]: 'J', [HQ]: 'H' };
const PICK = { '': TR, [JC]: JC, [HQ]: HQ };   // 手录半屏三选一里各账对应的选项
const SPEC = 'Φ16×12000';
const BASE_W = { '': 40.011, [JC]: 40.103, [HQ]: 40.307 };   // 三家期初同规格在库，尾数各不相同，合成一个数一眼看得出
const KEEPERS = [['o-k0', '单位为空', ''], ['o-kt', '填贸易分公司', TR], ['o-kh', '填本部', HQ], ['o-kj', '填集采', JC], ['o-kg', '贸易分公司＋两家寄存授权', TR]];
const KNAME = KEEPERS.reduce((a, k) => { a[k[0]] = k[1]; return a; }, {});
const SALES = { '': 'o-st', [JC]: 'o-sj', [HQ]: 'o-sh' }, BOSS = { '': 'o-bt', [JC]: 'o-bj', [HQ]: 'o-bh' }, PUR = { '': 'o-pt', [JC]: 'o-pj', [HQ]: 'o-ph' };
let total = 0, bad = 0;
const reds = [];
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) { bad++; reds.push(m); } return !!c; };
const note = m => console.log('  · ' + m);
const msg = r => String((r && (r.msg || r.thrown || (r.ok ? 'ok' : ''))) || '').slice(0, 60);
const r3 = x => Math.round(Number(x || 0) * 1000) / 1000;
const quiet = async f => { const lg = console.log; console.log = () => {}; try { return await f(); } catch (e) { return { ok: false, msg: '异常：' + (e && e.message) }; } finally { console.log = lg; } };
let seq = 0; const rid = t => 'rq-q1014-' + (t || 'x') + '-' + String(++seq).padStart(8, '0');
const SENT = [];
stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get(_t2, fn) { return async (arg) => { SENT.push({ ns: String(ns), fn: String(fn), to: arg && arg.touser }); return { errCode: 0 }; }; } }); } });
function load(rep) {
  const api = L.load('cloudfunctions/api/index.js', { replace: rep || [] });
  const settle = L.load('cloudfunctions/settle/index.js', {});
  const call = (who, ev) => quiet(async () => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); });
  const st = (who, ev) => quiet(async () => { as(who); return settle.main(ev); });
  // 某一本账的看板规格结存：运维切账看
  async function board(book, spec) { const r = await call('FAKE_admin', { action: 'qStock', book: book }); const d = (r && r.data) || {}; const row = (d.specAgg || []).find(x => x._id === (spec || SPEC)) || {}; const f = (d.futOut || []).find(x => x._id === (spec || SPEC)) || {};
    return { inW: r3(row.inW), outW: r3(row.outW), left: r3((row.inW || 0) - (row.outW || 0)), fut: r3(f.w), raw: JSON.stringify([d.specAgg || null, d.futOut || null]) }; }
  async function boards() { const o = {}; for (const b of FAM) o[b] = await board(b); return o; }
  return { api, settle, call, st, board, boards };
}
// 造数：三家各一张已核实已结算的同规格入库单；五个库管；每家业务经理、领导、物采；闻喜库
function seedBase(more) {
  seed(function (X) {
    X.orders = []; X.plans = []; X.cust_pays = []; X.switches = [{ _id: 'newGate', open: true }]; X.cust_books = [];
    X.unit_stock_bal = []; X.unit_stock_ledger = []; X.unit_stock_jobs = []; X.unit_stock_fixes = []; X.unit_stock_diffs = [];
    const U = (id, role, unit, x) => { X.users.push(Object.assign({ _id: 'U' + id, _openid: id, name: '演练' + id, role: role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }, x || {})); C.ROLE_OF[id] = role; C.NAME_OF[id] = '演练' + id; };
    KEEPERS.forEach(k => U(k[0], 'keeper', k[2], k[0] === 'o-kg' ? { unitStockSubmitUnits: [JC, HQ], unitStockReadUnits: [JC, HQ] } : {}));
    FAM.forEach(b => { U(SALES[b], 'sales', b || TR); U(BOSS[b], 'boss', b || TR); U(PUR[b], 'purchase', b || TR); });
    U('o-wx', 'wenxi', '');
    FAM.forEach(b => { const w = BASE_W[b];
      X.orders.push(Object.assign({ _id: 'iX' + TAG[b], code: 'RKX' + TAG[b], mode: 'in', date: '2026-09-02', createTime: new Date('2026-09-02T08:00:00+08:00'), orgUnit: b || TR, verified: true, settleStatus: 'settled', truck: 'FAKE_期初' + TAG[b],
        items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: 20, settled: true, costPrice: 3050, costAmount: Math.round(w * 3050 * 100) / 100 }], totalWeight: w }, b ? { stockOwner: b } : {})); });
    X.prices = [{ date: '2026-09-01', spread: 103, createTime: '2026-09-01T01:00:00Z', items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
    if (more) more(X, U);
  });
}
// 回包里各家期初吨数、单号记号在不在
const seen = (r, b) => { const s = JSON.stringify(r === undefined ? null : r); return s.indexOf('RKX' + TAG[b]) >= 0 || s.indexOf(String(BASE_W[b])) >= 0 || s.indexOf('FAKE_期初' + TAG[b]) >= 0; };
// 回包里出现的「跨账相加数」：任意两家或三家吨数之和（3 位小数）
function sumsIn(r, w) {
  const s = JSON.stringify(r === undefined ? null : r), ws = FAM.map(b => (w || BASE_W)[b]), out = [];
  const combos = [[0, 1], [0, 2], [1, 2], [0, 1, 2]];
  combos.forEach(c => { const v = r3(c.reduce((n, i) => n + ws[i], 0)); if (new RegExp('(^|[^0-9.])' + String(v).replace('.', '\\.') + '([^0-9]|$)').test(s)) out.push(c.map(i => NAME[FAM[i]]).join('＋') + '＝' + v); });
  return out;
}
function finish(tag, expectRed) {
  const line = tag + (bad ? ' 未通过：' + bad + ' 项失败，' + (total - bad) + ' 项通过' : ' 全部通过：' + total + ' 项');
  if (bad) { console.log('\n红项：'); reds.forEach((m, i) => console.log('  ' + (i + 1) + '. ' + m)); }
  console.log('\n' + line);
  process.exit(bad ? 1 : 0);
}
module.exports = { C, L, S, as, stub, JC, HQ, TR, FAM, NAME, TAG, PICK, SPEC, BASE_W, KEEPERS, KNAME, SALES, BOSS, PUR, ok, note, msg, r3, quiet, rid, SENT, load, seedBase, seen, sumsIn, finish };
