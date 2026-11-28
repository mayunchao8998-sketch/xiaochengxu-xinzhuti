'use strict';
// -*- coding: utf-8 -*-
// d7300 · 问1004-38 戊组地基（d7301～d7307 引用）：账号、手算器、反查器、通知收集器；直接跑＝自检。
//   引 d7190 造数（三家各自营 7.000／集采 11.000／本部 13.000 吨、单价 3501／3607／3709，每家入两批不同价），只补非库管账号：
//   贸易分公司领导＝o-bt（无 bookAll）｜空单位老领导 o-b0｜公司领导 o-bc（orgUnit 公司领导）｜杨晓锋 o-by（贸易分公司＋bookAll＋planUnits 仅本部）｜每家客户 o-gt／o-gj／o-gh。
//   ① 手算器 calc：独立按批次 FIFO 算在库、货值、毛利、应收，不调服务端算法。
//   ② 反查器 probe：给定某家一张单（单号／吨数／金额），用「另两家的业务经理、领导、库管」＋贸易分公司领导＋空单位老领导（后两者只查集采、本部）逐个调列表、详情、看板、AI 取数，命中即红；空单位库管不进反查（问1018 矩阵）。
//   ③ 通知收集器 NT：每步新增 notices 的收件人集合。
//   自检：直接 node 本文件。反证 MUT_SELF=1：反查器漏查集采一家，自检里「种下的漏口必须被抓到」必红。
const path = require('path');
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, KEEPERS, ok, note, r3, rid, quiet } = K;
const C = K.C;
const OU = require('../cloudfunctions/api/orgunits.js');
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;

// ───────── 造数：三家吨数、单价互不成和 ─────────
const W1 = { '': 7.000, [JC]: 11.000, [HQ]: 13.000 };     // 每家第二批以外的「第一批」在 K.BASE_W；这里的 W1 是约定的提货／出库吨数基准
const LOT = {                                                // 每家两批入库（吨、单价）：和 d7190 的单批不同，这里覆盖成两批
  '': [[3.500, 3501], [3.500, 3499]],
  [JC]: [[5.500, 3607], [5.500, 3601]],
  [HQ]: [[6.500, 3709], [6.500, 3703]]
};
const PRICE = { '': 3501, [JC]: 3607, [HQ]: 3709 };          // 业务单价（元/吨）
const KEEPER_OWN = { '': 'o-kt', [JC]: 'o-kj', [HQ]: 'o-kh' };
const GUEST = { '': 'o-gt', [JC]: 'o-gj', [HQ]: 'o-gh' };
const CUSTN = b => 'FAKE_客户' + TAG[b];
// 库管矩阵（问1018）：该库管账号可办哪几本账
const KMAT = { 'o-k0': ['', JC, HQ], 'o-kt': ['', HQ], 'o-kj': [JC], 'o-kh': [HQ] };
const ACC = { tradeBoss: 'o-bt', oldBoss: 'o-b0', topBoss: 'o-bc', yang: 'o-by' };

function seedAll(more) {
  K.seedBase((X, U) => {
    // 把 d7190 每家的单批期初换成两批（先入先出）
    X.orders = X.orders.filter(o => !/^iX/.test(String(o._id)));
    FAM.forEach(b => LOT[b].forEach((l, i) => {
      X.orders.push(Object.assign({ _id: 'iL' + TAG[b] + i, code: 'RKL' + TAG[b] + i, mode: 'in', date: '2026-09-0' + (2 + i), createTime: new Date('2026-09-0' + (2 + i) + 'T08:00:00+08:00'), orgUnit: b || TR, verified: true, settleStatus: 'settled',
        items: [{ spec: SPEC, grade: 'HRB400E', weight: l[0], pieces: 10, settled: true, costPrice: l[1] - 600, costAmount: Math.round(l[0] * (l[1] - 600) * 100) / 100 }], totalWeight: l[0] }, b ? { stockOwner: b } : {}));
    }));
    U('o-b0', 'boss', '');                       // 空单位老领导
    U('o-bc', 'boss', OU.TOP_UNIT);              // 公司领导
    U('o-by', 'boss', TR, { bookAll: true, planUnits: [HQ] });   // 杨晓锋档
    FAM.forEach(b => X.users.push({ _id: 'U' + GUEST[b], _openid: GUEST[b], name: '演练' + GUEST[b], role: 'guest', status: 'active', phoneVerified: true, phone: C.fakePhone(), company: CUSTN(b), companyKey: CUSTN(b), companyRole: 'owner', orgUnit: b || TR }));
    X.cust_books = [JC, HQ].map((b, i) => ({ _id: 'cb7300' + i, ownerUnit: b, customerKey: CK(CUSTN(b)), customerName: CUSTN(b), limitFen: 0, mgrOpenid: SALES[b] }));
    if (more) more(X, U);
  });
}

// ───────── ① 手算器：独立按批次 FIFO，不调服务端 ─────────
// batches：[{ t, cost }]，已按入库先后；outs：按出库先后的吨数；返回 { left, value, cogs, batches }
function fifo(batches, outs) {
  const q = batches.map(x => ({ t: x.t, cost: x.cost })), cogsEach = [];
  outs.forEach(w => { let need = w, c = 0; for (const b of q) { if (need <= 1e-9) break; const take = Math.min(b.t, need); b.t -= take; need -= take; c += take * b.cost; } cogsEach.push(c); });
  const left = q.reduce((n, x) => n + x.t, 0), value = q.reduce((n, x) => n + x.t * x.cost, 0);
  return { left: r3(left), value: Math.round(value * 100) / 100, cogs: cogsEach.map(v => Math.round(v * 100) / 100) };
}
// 一家的手算：成本价取 LOT 里的单价减 600（造数里 costPrice＝单价−600，只为各家成本互不成和）；outs＝闻喜库填数吨；price＝业务单价
function calc(b, outs, price) {
  const bs = LOT[b].map(l => ({ t: l[0], cost: l[1] - 600 })), f = fifo(bs, outs || []), p = price || PRICE[b];
  const rev = (outs || []).map(w => Math.round(w * p * 100) / 100);
  return { left: f.left, value: f.value, cogs: f.cogs, rev: rev, margin: rev.map((v, i) => Math.round((v - f.cogs[i]) * 100) / 100), ar: rev.reduce((n, v) => n + v, 0) };
}

// ───────── ③ 通知收集器 ─────────
const NT = {
  mark: 0,
  reset() { this.mark = (S.notices || []).length; },
  // 自上次 reset 以来新增通知的收件人集合（去重排序）
  take() { const l = (S.notices || []).slice(this.mark), to = []; l.forEach(n => { const t = String(n.to || ''); if (t && to.indexOf(t) < 0) to.push(t); }); this.mark = (S.notices || []).length; return to.sort(); },
};
// 某家「该收」的白名单：本账的人＋bookAll（公司领导单位领导、杨晓锋；杨晓锋只在 planUnits 内的账）。贸易分公司领导只收自营；空单位老领导不收集采、本部。（审核裁定 3）
function wantRecv(b) {
  const own = [SALES[b], BOSS[b], K.PUR[b], KEEPER_OWN[b], GUEST[b]];
  const top = [ACC.topBoss].concat(b === HQ ? [ACC.yang] : []);
  return { own: own, top: top };
}

// ───────── ② 反查器 ─────────
const MUT_SELF = process.env.MUT_SELF === '1';
function viewersFor(b) {
  const o = FAM.filter(x => x !== b), v = [];
  o.forEach(x => { v.push([SALES[x], '另家业务经理（' + NAME[x] + '）'], [BOSS[x], '另家领导（' + NAME[x] + '）']);
    if ((KMAT[KEEPER_OWN[x]] || []).indexOf(b) < 0) v.push([KEEPER_OWN[x], '另家库管（' + NAME[x] + '）']); });   // 矩阵里本来就能办这本账的库管（如贸易库管办本部）不算越权
  if (b !== '') { v.push([ACC.tradeBoss, '贸易分公司领导'], [ACC.oldBoss, '空单位老领导']); }
  return v;
}
// 命中判据：回包文本里出现这张单的单号、项目名、客户名、吨数、金额
function hitOf(r, sig) {
  const s = JSON.stringify(r === undefined ? null : r), hit = [];
  (sig.codes || []).forEach(c => { if (c && s.indexOf(c) >= 0) hit.push('单号' + c); });
  (sig.names || []).forEach(n => { if (n && s.indexOf(n) >= 0) hit.push('名称' + n); });
  (sig.nums || []).forEach(n => { const re = new RegExp('(^|[^0-9.])' + String(n).replace('.', '\\.') + '([^0-9]|$)'); if (re.test(s)) hit.push('数' + n); });
  return hit;
}
// 反查：b＝这张单所在账；sig＝{ codes, names, nums, docId }；返回 { leaks:[{who,how,hit}], n }（n＝调用次数）
async function probe(env, b, sig, opt) {
  opt = opt || {};
  const leaks = [], allowed = []; let n = 0;
  // 问1025／问1026（审核裁 11-13，twobooks.js）：贸易分公司的人另得本部一本，权限＝其在自营账的同岗权限，集采一律不给。
  //   只在调用方传 opt.twoBooks 时、只对本部账、只放行两个口：贸易领导的 qStock(book)／qOrders(stockOwner＝本部)，贸易业务经理的 qStock(book)；
  //   其余调用（qLedger、qFlow、qPlans、qTodo、qOrderDoc、不带 stockOwner 的 qOrders）和集采、空单位老领导、别家业务经理领导一律照旧零命中。MUT_TWO=1 撤掉放行口，必须红。
  const TWO_BOSS = [BOSS[''], ACC.tradeBoss], TWO_SALES = [SALES['']];
  const twoOk = (uid, nm, ev) => !!opt.twoBooks && process.env.MUT_TWO !== '1' && b === HQ && (
    (TWO_BOSS.indexOf(uid) >= 0 && (nm === 'qStock' || (nm === 'qOrders' && ev.stockOwner === b))) || (TWO_SALES.indexOf(uid) >= 0 && nm === 'qStock'));
  const vs = viewersFor(b).filter(x => !(MUT_SELF && b === JC));   // 反证：漏查集采一家
  for (const [uid, label] of vs) {
    const calls = [
      ['qOrders', { action: 'qOrders', mode: 'out', stockOwner: b }], ['qOrders', { action: 'qOrders', mode: 'out' }], ['qOrders', { action: 'qOrders', mode: 'in', stockOwner: b }],
      ['qPlans', { action: 'qPlans' }], ['qPlans', { action: 'qPlans', stockOwner: b }],
      ['qStock', { action: 'qStock', book: b }], ['qLedger', { action: 'qLedger', book: b }], ['qFlow', { action: 'qFlow', book: b }], ['qTodo', { action: 'qTodo' }]
    ];
    if (sig.docId) calls.push(['qOrderDoc', { action: 'qOrderDoc', id: String(sig.docId) }]);
    for (const [nm, ev] of calls) {
      const r = await env.call(uid, ev); n++;
      const h = hitOf(r, sig);
      if (h.length && twoOk(uid, nm, ev)) { allowed.push({ who: label, how: nm, hit: h.slice(0, 3).join('、') }); continue; }
      if (h.length) leaks.push({ who: label, how: nm + (ev.book ? '(book=' + (NAME[ev.book]) + ')' : ''), hit: h.slice(0, 3).join('、') });
    }
    if (opt.ai) {   // AI 取数：只验工具输出，不调模型
      for (const t of ['getSales', 'getOutbound', 'getStock', 'getReceivables', 'getApprovals']) {
        const r = await opt.ai(uid, t, { unit: b || TR }); n++;
        const h = hitOf(r, sig);
        if (h.length) leaks.push({ who: label, how: 'AI.' + t, hit: h.slice(0, 3).join('、') });
      }
    }
  }
  return { leaks: leaks, allowed: allowed, n: n };
}

module.exports = { K, S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, PUR: K.PUR, KEEPER_OWN, KMAT, GUEST, ACC, CUSTN, LOT, PRICE, W1, seedAll, fifo, calc, NT, wantRecv, viewersFor, hitOf, probe, ok, note, r3, rid, CK };

// ───────── 自检 ─────────
if (require.main === module) (async () => {
  console.log('\n【d7300】问1004-38 地基自检' + (MUT_SELF ? '（反证 MUT_SELF=1）' : ''));
  const env = K.load([]);
  // 一、手算器：已知答案
  const f = fifo([{ t: 3.5, cost: 2901 }, { t: 3.5, cost: 2899 }], [5.0]);
  ok(f.left === 2.000 && f.value === 5798.00 && f.cogs[0] === 14502.00, '手算器：自营两批 3.500@2901、3.500@2899 出 5.000 → 在库 2.000、货值 5798.00、成本 14502.00（现 ' + f.left + '／' + f.value + '／' + f.cogs[0] + '）');
  const c = calc(HQ, [12.480], 3709);
  ok(c.rev[0] === 46288.32 || Math.abs(c.rev[0] - 12.48 * 3709) < 0.005, '手算器：本部 12.480 吨×3709 ＝ ' + c.rev[0]);
  // 二、账号：每个账号都建出来、角色对
  seedAll();
  const U = id => (S.users || []).find(u => u._openid === id) || {};
  ok(U(ACC.oldBoss).role === 'boss' && !U(ACC.oldBoss).orgUnit, '账号：空单位老领导＝boss、单位为空');
  ok(U(ACC.topBoss).orgUnit === OU.TOP_UNIT && U(ACC.yang).bookAll === true && U(ACC.tradeBoss).orgUnit === TR && !U(ACC.tradeBoss).bookAll, '账号：公司领导、杨晓锋（bookAll）、贸易分公司领导（无 bookAll）');
  FAM.forEach(b => ok(U(GUEST[b]).role === 'guest' && U(SALES[b]).orgUnit === (b || TR) && U(BOSS[b]).orgUnit === (b || TR) && U(KEEPER_OWN[b]).role === 'keeper', NAME[b] + '：业务经理、领导、库管、客户账号齐'));
  ['', JC, HQ].forEach(b => { const w = S.orders.filter(o => o.mode === 'in' && String(o.stockOwner || '') === b).reduce((n, o) => n + o.totalWeight, 0); ok(r3(w) === r3(W1[b]), NAME[b] + '：两批入库合计 ' + r3(w) + ' 吨（应 ' + W1[b] + '）'); });
  // 三、看板在库＝手算（服务端取数，对照手算器）
  const bd = await env.boards();
  FAM.forEach(b => ok(bd[b].left === calc(b, []).left, NAME[b] + '：看板在库 ' + bd[b].left + ' ＝ 手算 ' + calc(b, []).left));
  // 四、通知收集器：提一张集采计划，新增收件人非空且不含别家业务员
  NT.reset();
  await env.call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CUSTN(JC), amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ7300' });
  const r = await env.call(SALES[JC], { action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: CUSTN(JC), projectName: 'FAKE_项目J1', address: '山西省运城市', stockOwner: JC, payTerm: 'cash',
    trucks: [{ truckNo: 'FAKE_车J1', driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 5, weight: 5.000, quotePrice: PRICE[JC] }] }] });
  const to = NT.take();
  ok(r && r.ok === true, '集采提计划 5.000 吨成功');
  note('提交后新增通知收件人：' + (to.join('、') || '（无）'));
  ok(to.indexOf(SALES['']) < 0 && to.indexOf(SALES[HQ]) < 0, '通知收集器：收件人不含自营、本部业务经理');
  // 五、反查器：干净数据下零命中；再种下一个漏口（自营业务员改成集采单位），必须被抓到
  const pid = r && r.data && r.data.id, plan = (S.plans || []).find(p => String(p._id) === String(pid)) || {};
  const sig = { codes: [plan.code || plan.no || ''].filter(Boolean), names: ['FAKE_项目J1'], nums: [], docId: '' };
  const clean = await probe(env, JC, sig, {});
  const cl = clean.leaks.filter(x => !/库管/.test(x.who)), kl = clean.leaks.filter(x => /库管/.test(x.who));
  ok(cl.length === 0, '反查器：集采单在干净数据下零命中（非库管视角；调用 ' + clean.n + ' 次）' + (cl.length ? '　命中：' + JSON.stringify(cl.slice(0, 3)) : ''));
  note('另家库管视角命中（疑似红：问1018 矩阵下自营库管不碰集采，qPlans 却列出集采计划；d7301 起按硬断言查）：' + (kl.map(x => x.who + '/' + x.how).filter((v, i, a) => a.indexOf(v) === i).join('、') || '无'));
  const leaky = S.users.find(u => u._openid === BOSS['']); leaky.orgUnit = JC;      // 种漏口：自营领导被改到集采单位（问1004-81～-111 后业务经理只看自己名下，改成领导才仍是漏口）
  const dirty = await probe(env, JC, sig, {});
  ok(dirty.leaks.some(x => /自营/.test(x.who) === false ? false : true), '反查器：种下的漏口（自营领导改到集采）必须被抓到（抓到 ' + dirty.leaks.length + ' 处）');
  leaky.orgUnit = TR;
  K.finish('d7300' + (MUT_SELF ? '（反证 MUT_SELF=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
