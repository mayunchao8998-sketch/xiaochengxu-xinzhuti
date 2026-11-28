// d339 · 79 / X17 并发审批（设计草稿，2026-09-26；2026-09-27 代码落地时从 docs/演练草稿-79并发审批 抄进 lab：断言不动，只把输出改成 ✅/❌、红了退出码 1——原稿一律 exit 0，runall 按退出码判会把红当过）
// 规格：docs/规格-79-并发审批-20260926.md。审核口径（5du ④）：撤回「必退回后批」；并发超了可能两张都退回，刷新再批；
// 作废前逐条核 未导出 / 未通知 / 未上传 / 无现场事实，任何一步证明不了就转结果未明、人工核，不自动作废。
// 合法结果：两张都退回｜一张通过一张退回（先批退回后批通过、先批通过后批退回都算）。两张都通过（超卖）必须红。
// 真并发：两位领导的 reviewPlan 用 Promise.all 同时发；用 AsyncLocalStorage 认出是哪位领导的那一路，
// 在「批后再核」读结存那一刻（该路第 2 次读 orders 聚合）按场景拦住，逼出三种先后。未实现的先红。
// 审核 09-26 定（5dx）后补：F 组核实件自动开、字段齐、同一单只一件（②）；ovHold 置上、待导出不含、批准被拒、业务经理 / 客户「正在处理」（③）；
// R 组复核后已不超照常通过（④）；P 组已批准计划改单加吨并进 79（⑤，两张都通过必红、先后批合法组合绿）；F7 已结算不能作废（⑦）。
const { AsyncLocalStorage } = require('async_hooks');
const { load, S, as } = require('./load');
const api = load(process.env.D339_API || 'cloudfunctions/api/index.js');   // 反证用：D339_API 指向去掉批后再核的副本，A 组「不许两张都通过」必须红
const stub = require('wx-server-sdk');
const DB = stub.database();
const SPEC = 'Φ20×12000';
const ALS = new AsyncLocalStorage();
let pass = 0, red = 0, total = 0;
const ok = (c, m) => { total++; if (c) pass++; else red++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };

// ── 钩子：orders 聚合（stockLeftBySpec）延到 end() 才取快照，先过场景的拦截 ──
const origCol = DB.collection;
const HK = { onAgg: null, onRead: null };
DB.collection = function (n) {
  const q = origCol.call(DB, n);
  if (n === 'orders') {
    const oa = q.aggregate;
    q.aggregate = function () {
      const steps = [];
      const lz = {};
      ['match', 'unwind', 'group', 'limit', 'sort', 'skip'].forEach(function (k) { lz[k] = function () { steps.push([k, arguments]); return lz; }; });
      lz.end = async function () {
        const c = ALS.getStore();
        // 2026-10-11 期望过期（用户令「未来出库单计入占用」，提交 1f51c50a）：reservedBySpec 现在会多读一次 orders 聚合（未来出库占用，match 后直接 unwind；结存那条是两道 match 再 unwind）。
        //   原值：每次库存闸只有结存这一次 orders 聚合，「第 2 次」＝批后再核；新值：只数结存聚合，占用侧的那条放行不计数，节拍与原来一致。断言一条没动。
        const isResv = steps.length > 1 && steps[1][0] === 'unwind';
        if (c && !isResv) { c.agg = (c.agg || 0) + 1; if (HK.onAgg) await HK.onAgg(c.who, c.agg); }
        let a = oa(); steps.forEach(function (s) { a = a[s[0]].apply(a, s[1]); });
        return a.end();
      };
      return lz;
    };
  }
  return q;
};
// 读单钩子（F6 用）：orders 的 doc().get() 和 where().get() 都经过这里，读完回调 HK.onRead(集合, 读到的单 id 列表, 哪一路)
const QP = Object.getPrototypeOf(origCol.call(DB, '__probe'));
const qGet = QP.get, qDoc = QP.doc;
QP.get = async function () { const r = await qGet.call(this); const c = ALS.getStore(); if (HK.onRead) await HK.onRead(this.name, ((r && r.data) || []).map(d => String(d._id)), c && c.who); return r; };
QP.doc = function (id) { const d = qDoc.call(this, id); const og = d.get, name = this.name;
  d.get = async function () { const r = await og.call(d); const c = ALS.getStore(); if (HK.onRead) await HK.onRead(name, [String(id)], c && c.who); return r; }; return d; };
const call = (who, ev) => ALS.run({ who: who }, () => { as(who); return api.main(ev); });
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');

function reset(stock) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  ['__throwOn', '__throwNth', '__hold', '__sent'].forEach(k => { delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'b2', _openid: 'o-b2', name: '领导二', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: stock, pieces: 0 }], totalWeight: stock }];
  S.users.push({ _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户有限公司', companyKey: 'lab-co' });   // 5dx ③：客户看状态字用
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
  HK.onAgg = null; HK.onRead = null; HK.inj = null;
}
let tn = 0;
const truck = (w) => ({ truckNo: '晋A' + String(10000 + (++tn)), driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] });
async function sub(w, kind) {
  const base = { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23' };
  let ev;
  if (kind === 'lock') ev = Object.assign(base, { lockMode: true, trucks: [{ truckNo: '', driver: '', driverPhone: '', driverIdNo: '', rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] }] });
  else if (kind === 'multi') ev = Object.assign(base, { trucks: [truck(w / 2), truck(w / 2)] });
  else ev = Object.assign(base, { truckNo: '晋A' + String(20000 + (++tn)), rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] });
  const r = await call('o-s', ev);
  if (!r.ok) throw new Error('建计划失败：' + r.msg);
  return String(r.data.id);
}
const plan = id => S.plans.find(p => String(p._id) === String(id));
const liveOrdersOf = id => S.orders.filter(o => String(o.planId || '') === String(id) && o.voided !== true && o.mode === 'out');
const allOrdersOf = id => S.orders.filter(o => String(o.planId || '') === String(id) && o.mode === 'out');
function avail() {
  let inW = 0, outW = 0, lk = 0;
  S.orders.filter(x => !x.voided).forEach(x => (x.items || []).forEach(it => { if (it.spec !== SPEC) return; if (x.mode === 'in') inW += +it.weight || 0; if (x.mode === 'out') outW += +it.weight || 0; }));
  S.plans.filter(p => p.status === 'locked').forEach(p => (p.rows || []).forEach(r => { if (r.spec === SPEC) lk += +r.weight || 0; }));
  return Number((inW - outW - lk).toFixed(3));
}
const isStockReturn = r => r && !r.ok && !r.unknown && /库存/.test(r.msg || '');
const sentCodes = () => (S.__sent || []).map(x => JSON.stringify((x.arg && x.arg.data) || {}));

// 场景调度：mode = natural｜bothAfter（两路都落库后再核，同时放）｜aFirst（两路都落库，A 核完整个返回后再放 B）
// ro（审核 09-26 定（5dx）后加）：holdB＝放行后 B 读 orders 一律等 A 整个返回（F 组要 A 的复核读到的仍是超的，结论固定是转核实）；
//   aRecheckAfterB＝A 第 3 次读结存（复核）等 B 整个返回（R 组：B 干净作废后 A 复核已不超、照常通过）
async function race(ids, mode, onAll, ro) {
  ro = ro || {};
  const st = { arrived: [], writtenAtPause: false, released: false, aRecheck: false, bHeld: false };
  let release, aDoneRes, bDoneRes;
  const gate = new Promise(r => { release = r; });
  const aDone = new Promise(r => { aDoneRes = r; });
  const bDone = new Promise(r => { bDoneRes = r; });
  HK.onRead = async function (n, got, who) {
    if (HK.inj) await HK.inj(n, got, who);   // F6 的注入挂在 HK.inj
    if (ro.holdB && st.released && who === 'o-b2' && n === 'orders') { st.bHeld = true; await aDone; }
  };
  if (mode !== 'natural') {
    HK.onAgg = async function (who, nth) {
      if (ro.aRecheckAfterB && who === 'o-b' && nth === 3) { st.aRecheck = true; await bDone; return; }
      if (nth !== 2 || (who !== 'o-b' && who !== 'o-b2')) return;
      st.arrived.push(who);
      if (st.arrived.length === 2) {
        st.writtenAtPause = ids.every(id => { const p = plan(id); return p && (p.status === 'locked' || liveOrdersOf(id).length > 0); });
        if (onAll) await onAll(st);
        st.released = true;
        release();
      }
      await gate;
      if (mode === 'aFirst' && who === 'o-b2') await aDone;
    };
  }
  const ra = { A: rid(), B: rid() };
  const pA = call('o-b', { action: 'reviewPlan', id: ids[0], pass: true, reqId: ra.A }).then(r => { aDoneRes(); return r; }, e => { aDoneRes(); throw e; });
  const pB = call('o-b2', { action: 'reviewPlan', id: ids[1], pass: true, reqId: ra.B }).then(r => { bDoneRes(); return r; }, e => { bDoneRes(); throw e; });
  const [r1, r2] = await Promise.all([pA, pB]);
  HK.onAgg = null; HK.onRead = null;
  return { r1, r2, st, ra };
}

// 每个并发场景的通用断言
async function common(tag, ids, res, opt) {
  const { r1, r2, st } = res;
  const rs = [r1, r2];
  if (opt.forced) ok(st.arrived.length === 2 && st.writtenAtPause, tag + '·防空过：两路都拦在批后再核那一刻，两张都已落库（' + st.arrived.length + ' 路）');
  ok(!(r1.ok && r2.ok), tag + '·不许两张都通过（超卖）');
  ok(rs.every(r => r.ok || isStockReturn(r)), tag + '·两张各自只有「通过」或「按库存退回」两种回话：' + rs.map(r => r.ok ? '通过' : (r.msg || '').slice(0, 24)).join(' / '));
  ok(avail() >= -0.0005, tag + '·收尾结存 − 已出 − 已锁 不为负（' + avail() + '）');
  const back = ids.filter((id, i) => !rs[i].ok), went = ids.filter((id, i) => rs[i].ok);
  ok(back.every(id => plan(id).status === 'pending' && liveOrdersOf(id).length === 0 && !plan(id).orderId && !(plan(id).orderIds || []).length),
    tag + '·退回的：计划回待审批、名下没有未作废的提货单、单号清空');
  ok(went.every(id => opt.lock ? plan(id).status === 'locked' : (plan(id).status === 'approved' && liveOrdersOf(id).length === (opt.multi ? 2 : 1))),
    tag + '·通过的：' + (opt.lock ? '已锁' : '已批准且提货单齐'));
  const msgs = rs.filter(r => !r.ok).map(r => r.msg || '');
  ok(msgs.length > 0 && msgs.every(m => /刷新再批/.test(m) && !/后批/.test(m)), tag + '·退回话术：说「刷新再批」、不承诺退哪张（现：' + (msgs[0] || '无').slice(0, 30) + '）');
  const vc = back.reduce((a, id) => a.concat(allOrdersOf(id).map(o => o.code)), []);
  const sc = sentCodes();
  ok(vc.every(c => !sc.some(s => s.indexOf(c) >= 0)), tag + '·退回的那张没发过「已通过」通知（作废在通知之前）');
  return { back, went };
}

(async () => {
  // ═══ A. 两张计划并发审批、可用只够一张（结存 20，12 + 11.5）═══
  console.log('\n【A1 普通单车 · 自然并发】');
  reset(20);
  { const ids = [await sub(12), await sub(11.5)]; const res = await race(ids, 'natural'); await common('A1', ids, res, {}); }

  console.log('\n【A2 普通单车 · 两张都落库后同时核 → 应两张都退回，刷新再批能过】');
  reset(20);
  { const ids = [await sub(12), await sub(11.5)]; const res = await race(ids, 'bothAfter'); const { back } = await common('A2', ids, res, { forced: true });
    ok(back.length === 2, 'A2·这种先后下两张都退回（合法）');
    const rr = await call('o-b', { action: 'reviewPlan', id: ids[0], pass: true });
    ok(rr.ok && liveOrdersOf(ids[0]).length === 1, 'A2·刷新再批：A 重批能过' + (rr.ok ? '' : '（' + (rr.msg || '').slice(0, 30) + '）'));
    const rb = await call('o-b2', { action: 'reviewPlan', id: ids[1], pass: true });
    ok(!rb.ok && isStockReturn(rb) && avail() >= -0.0005, 'A2·刷新再批：B 再批被库存闸拦（不超卖）');
    // L5（5do，D28 上线前必做）：超卖退回作废的那张提货单不许「申请恢复」
    const vo = allOrdersOf(ids[1]).concat(allOrdersOf(ids[0])).find(o => o.voided === true);
    ok(!!vo, 'L5·防空过：有一张超卖退回作废的提货单');
    ok(!!vo && vo.voidKind === 'oversold', 'L5·作废的单带系统作废标记 voidKind:oversold（不只写在 remark 里）');
    const nReq = (S.requests || []).length;
    const ru = vo ? await call('o-s', { action: 'applyRequest', type: 'unvoid', orderId: vo._id, reason: '想恢复' }) : { ok: true };
    ok(!ru.ok && (S.requests || []).length === nReq, 'L5·超卖退回作废的单申请恢复被拒、不生成申请（现：' + (ru.ok ? '受理了' : (ru.msg || '').slice(0, 24)) + '）');
  }

  console.log('\n【A3 普通单车 · 两张都落库，A 先核完、再放 B → 先批退回、后批通过（合法）】');
  reset(20);
  { const ids = [await sub(12), await sub(11.5)]; const res = await race(ids, 'aFirst'); const { back, went } = await common('A3', ids, res, { forced: true });
    ok(back.length === 1 && back[0] === ids[0] && went[0] === ids[1], 'A3·先核的 A 退回、后核的 B 通过（旧承诺「必退回后批」在这种先后下不成立）'); }

  console.log('\n【B 多车 × 多车 · 两张都落库后同时核】');
  reset(20);
  { const ids = [await sub(12, 'multi'), await sub(11.5, 'multi')]; const res = await race(ids, 'bothAfter'); await common('B', ids, res, { forced: true, multi: true }); }

  console.log('\n【C1 锁价 × 锁价 · 两张都锁上后同时核】');
  reset(20);
  { const ids = [await sub(12, 'lock'), await sub(11.5, 'lock')]; const res = await race(ids, 'bothAfter'); await common('C1', ids, res, { forced: true, lock: true }); }

  console.log('\n【C2 锁价 × 普通 · 自然并发】');
  reset(20);
  { const ids = [await sub(12, 'lock'), await sub(11.5)]; const res = await race(ids, 'natural');
    ok(!(res.r1.ok && res.r2.ok), 'C2·不许两张都通过'); ok(avail() >= -0.0005, 'C2·收尾不为负（' + avail() + '）'); }

  // ═══ F. 作废前四项核：A 那张在「批后再核」前已有事实 / 证明不了 → A 不许自动作废，转结果未明；干净的 B 照常退回 ═══
  const FACTS = [
    ['F1 已导出', o => { o.exported = true; o.exportBy = '库管'; o.exportTime = new Date(); }],
    ['F2 已通知', o => { o.noticeAt = new Date(); }],
    ['F3 已上传', o => { o.wenxiBills = [{ ver: 1, at: new Date(), by: '闻喜库', bill: ['cloud://lab/wenxi/x/1.jpg'] }]; o.wxStatus = 'uploaded'; }],
    ['F4 有现场事实', o => { o.verified = true; o.verifyBy = '库管'; o.verifyTime = new Date(); o.wbConfirmed = true; }],
    // 审核 09-26 定（5dx）⑦：已结算算现场事实，不能作废，转结果未明
    ['F7 已结算', o => { o.saleSettleStatus = 'settled'; o.saleSettleNo = 'XS-LAB-1'; }]
  ];
  for (const [tag, put] of FACTS) {
    console.log('\n【' + tag + '】');
    reset(20);
    const ids = [await sub(12), await sub(11.5)];
    let landed = false;
    const res = await race(ids, 'bothAfter', () => { const o = liveOrdersOf(ids[0])[0]; if (o) { put(o); o.rev = Number(o.rev || 0) + 1; landed = true; } }, { holdB: true });
    await fcheck(tag, ids, res, () => landed, { exported: /^F1/.test(tag) });
  }
  console.log('\n【F5 核的时候读单失败】');
  reset(20);
  { const ids = [await sub(12), await sub(11.5)];
    let landed = false;
    const res = await race(ids, 'bothAfter', () => { S.__throwOn = { orders: 'database request timeout' }; landed = true; });
    delete S.__throwOn;
    await fcheck('F5', ids, res, () => landed, { bothHeld: true }); }
  console.log('\n【F6 核完四项、作废落笔前单被改了（导出抢在中间）】');
  reset(20);
  { const ids = [await sub(12), await sub(11.5)];
    let landed = false;
    const res = await race(ids, 'bothAfter', () => {
      HK.inj = async (n, got, who) => {
        const o = liveOrdersOf(ids[0])[0];
        if (n === 'orders' && o && got.indexOf(String(o._id)) >= 0 && who === 'o-b' && !landed) { o.exported = true; o.exportTime = new Date(); o.rev = Number(o.rev || 0) + 1; landed = true; }
      };
    }, { holdB: true });
    HK.inj = null;
    await fcheck('F6', ids, res, () => landed, { exported: true }); }

  // ═══ R（审核 09-26 定（5dx）④）：证明不了之前先复核一次；另一张干净的已作废、已不超 → A 照常通过 ═══
  console.log('\n【R 复核：A 有现场事实证明不了，B 干净作废后 A 复核已不超 → 照常通过】');
  reset(20);
  { const ids = [await sub(12), await sub(11.5)];
    let landed = false;
    const res = await race(ids, 'bothAfter', () => { const o = liveOrdersOf(ids[0])[0]; if (o) { o.verified = true; o.verifyTime = new Date(); o.rev = Number(o.rev || 0) + 1; landed = true; } }, { aRecheckAfterB: true });
    const { r1, r2, ra } = res;
    const oa = allOrdersOf(ids[0]);
    ok(res.st.arrived.length === 2 && res.st.writtenAtPause && landed && res.st.aRecheck, 'R·防空过：两张都落库、注入打中、A 真做了复核（第 3 次读结存，等 B 返回后才读）（现：' + (res.st.aRecheck ? '复核了' : '没复核') + '）');
    ok(!r2.ok && isStockReturn(r2) && allOrdersOf(ids[1]).every(o => o.voided === true) && plan(ids[1]).status === 'pending', 'R·干净的 B 照常退回、单作废、计划回待审批');
    ok(r1.ok === true && oa.length === 1 && oa[0].voided !== true && plan(ids[0]).status === 'approved' && String(plan(ids[0]).orderId || '') === String(oa[0]._id),
      'R·A 复核已不超：照常通过、单不作废、计划已批准（现：' + (r1.ok ? '通过' : (r1.msg || '').slice(0, 24)) + '）');
    ok(!plan(ids[0]).ovHold && !(S.reqVerify || []).some(c => String(c.rootReqId) === ra.A), 'R·A 没挂 ovHold、没开核实件');
    ok(!!oa[0] && sentCodes().some(x => x.indexOf(oa[0].code) >= 0), 'R·A 照常发了「已通过」通知');
    ok(avail() >= -0.0005, 'R·收尾不为负（' + avail() + '）'); }

  // ═══ P（审核 09-26 定（5dx）⑤）：已批准计划改单加吨（applyPlanChange）并进 79 ═══
  // 结存 20：A 8 吨、B 8.5 吨先批准（剩 3.5）；两张改单各加 3 吨（A→11、B→11.5，单看都够、合起来超 2.5 吨）
  const P0 = [8, 8.5], P1 = [11, 11.5];
  async function approvedPair() {
    const ids = [await sub(P0[0]), await sub(P0[1])];
    for (const id of ids) { const r = await call('o-b', { action: 'reviewPlan', id: id, pass: true }); if (!r.ok) throw new Error('先批准失败：' + r.msg); }
    const qs = [];
    for (let i = 0; i < 2; i++) {
      const id = ids[i];
      const r = await call('o-s', { action: 'applyPlanChange', planId: id, type: 'edit', reason: '加吨', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: P1[i], quotePrice: 3300 }] } });
      if (!r.ok) throw new Error('改单申请失败：' + r.msg);
      qs.push(String(r.data.id));
    }
    return { ids, qs };
  }
  const reqOf = id => (S.requests || []).find(q => String(q._id) === String(id));
  const tonsOf = pid => liveOrdersOf(pid).reduce((a, o) => a + (o.items || []).reduce((b, it) => b + (+it.weight || 0), 0), 0);
  const review = (who, q, r0) => call(who, { action: 'reviewRequest', id: q, pass: true, seenRev: Number((reqOf(q) || {}).rev || 0), reqId: r0 || rid() });
  // gates：在第几次读结存时两路互等（1＝批前库存闸，2＝批后再核）；等不齐 3 秒放行并记下
  async function raceChange(qs, gates) {
    const st = { at: {}, pausedPending: false, timeout: [] };
    const gs = {};
    gates.forEach(n => { let rel; const p = new Promise(r => { rel = r; }); gs[n] = { p, rel, arr: [] }; });
    HK.onAgg = async function (who, nth) {
      const g = gs[nth]; if (!g || (who !== 'o-b' && who !== 'o-b2')) return;
      g.arr.push(who); st.at[nth] = g.arr.length;
      if (g.arr.length === 2) { if (nth === 1) st.pausedPending = qs.every(q => (reqOf(q) || {}).status === 'pending'); g.rel(); }
      await Promise.race([g.p, new Promise(r => setTimeout(() => { st.timeout.push(nth); r(); }, 3000))]);
    };
    const [r1, r2] = await Promise.all([review('o-b', qs[0]), review('o-b2', qs[1])]);
    HK.onAgg = null;
    return { r1, r2, st };
  }
  async function pcommon(tag, ids, qs, res) {
    const rs = [res.r1, res.r2];
    ok(!(rs[0].ok && rs[1].ok), tag + '·不许两张改单加吨都通过（超卖）（现：' + rs.map(r => r.ok ? '通过' : (r.msg || '').slice(0, 20)).join(' / ') + '）');
    ok(rs.every(r => r.ok || isStockReturn(r)), tag + '·每张只有「通过」或「按库存退回」两种回话');
    ok(avail() >= -0.0005, tag + '·收尾结存不为负（' + avail() + '）');
    const back = [0, 1].filter(i => !rs[i].ok);
    ok(back.every(i => Math.abs(tonsOf(ids[i]) - P0[i]) < 0.0005 && (reqOf(qs[i]) || {}).status === 'pending' && (plan(ids[i]).rows || []).every(r => Math.abs(+r.weight - P0[i]) < 0.0005)),
      tag + '·退回的：提货单、计划都回到改前吨数，申请仍待审批（可刷新再批）');
    ok([0, 1].filter(i => rs[i].ok).every(i => Math.abs(tonsOf(ids[i]) - P1[i]) < 0.0005 && (reqOf(qs[i]) || {}).status === 'approved'), tag + '·通过的：提货单是改后吨数、申请已批准');
    return back;
  }

  console.log('\n【P1 改单加吨 · 两路都过批前库存闸后、都落库再核 → 两张都通过必红；应两张都退回、刷新再批】');
  reset(20);
  { const { ids, qs } = await approvedPair();
    const res = await raceChange(qs, [1, 2]);
    ok(res.st.at[1] === 2 && res.st.pausedPending, 'P1·防空过：两路都拦在批前库存闸那一刻、两张申请都还待审批');
    ok(res.st.at[2] === 2, 'P1·防空过：两路都走到批后再核、两张都已落库（现：' + (res.st.at[2] || 0) + ' 路；没有批后再核就走不到）');
    const back = await pcommon('P1', ids, qs, res);
    const msgs = [res.r1, res.r2].filter(r => !r.ok).map(r => r.msg || '');
    ok(msgs.length > 0 && msgs.every(m => /刷新再批/.test(m) && !/后批/.test(m)), 'P1·退回话术同 79：说「刷新再批」');
    ok(back.length === 2, 'P1·这种先后下两张都退回（合法）');
    const ra2 = await review('o-b', qs[0]);
    ok(ra2.ok && Math.abs(tonsOf(ids[0]) - P1[0]) < 0.0005, 'P1·刷新再批：A 重批能过' + (ra2.ok ? '' : '（' + (ra2.msg || '').slice(0, 30) + '）'));
    const rb2 = await review('o-b2', qs[1]);
    ok(!rb2.ok && isStockReturn(rb2) && avail() >= -0.0005, 'P1·刷新再批：B 再批被库存闸拦（不超卖）'); }

  console.log('\n【P2 改单加吨 · 先后批（合法组合）：A 过、B 被库存闸拦】');
  reset(20);
  { const { ids, qs } = await approvedPair();
    const ra = await review('o-b', qs[0]);
    const rb = await review('o-b2', qs[1]);
    ok(ra.ok && Math.abs(tonsOf(ids[0]) - P1[0]) < 0.0005, 'P2·A 改单通过、提货单 11 吨' + (ra.ok ? '' : '（' + (ra.msg || '').slice(0, 30) + '）'));
    ok(!rb.ok && isStockReturn(rb) && Math.abs(tonsOf(ids[1]) - P0[1]) < 0.0005 && (reqOf(qs[1]) || {}).status === 'pending', 'P2·B 被库存闸拦、提货单还是 8.5 吨、申请仍待审批');
    ok(avail() >= -0.0005, 'P2·收尾不为负（' + avail() + '）'); }

  { const n0 = total; ok(n0 === 158, '断言总数 = 158（防少跑，本条不算）：实跑 ' + n0); }
  console.log('\n' + (red ? 'd339 共 ' + total + ' 条：' + pass + ' 过 ' + red + ' 红' : 'd339 全过（' + total + ' 条）'));
  process.exit(red ? 1 : 0);

  async function fcheck(tag, ids, res, landed, o2) {
    o2 = o2 || {};
    const { r1, r2, ra } = res;
    const oa = allOrdersOf(ids[0]);
    ok(res.st.arrived.length === 2 && res.st.writtenAtPause && landed(), tag + '·防空过：两张都落库、注入已打中');
    ok(oa.length === 1 && oa[0].voided !== true, tag + '·A 那张提货单没被自动作废');
    ok(plan(ids[0]).status === 'approved' && String(plan(ids[0]).orderId || '') === String((oa[0] || {})._id), tag + '·A 计划没被放回待审批（仍带着那张单）');
    // 审核 09-26 定（5dx）④：证明不了之前先复核一次；这里 B 被拦到 A 返回之后才作废，A 的复核读到的仍是超的，所以结论固定是转核实
    ok(r1.verify === true && !r1.ok, tag + '·A 复核仍超：回「等运维核实」（verify:true），不是「没批」（现：' + (r1.ok ? '通过' : (r1.unknown ? '结果未明' : (r1.verify ? '等运维核实' : (r1.msg || '').slice(0, 24)))) + '）');
    // 审核 09-26 定（5dx）②：服务端自动开运维核实件（原【待审核定】这条）
    await caseCheck(tag + '·A', ids[0], ra.A, 'o-b');
    // 审核 09-26 定（5dx）③：ovHold
    await holdCheck(tag + '·A', ids[0], ra.A, o2);
    if (o2.bothHeld) {
      ok(allOrdersOf(ids[1]).every(o => o.voided !== true), tag + '·B 同样读不到，也不许作废');
      ok((S.reqVerify || []).filter(c => String(c.rootReqId) === ra.B).length === 1 && !!(plan(ids[1]).ovHold), tag + '·B 也各自一件核实件、挂 ovHold');
    } else {
      ok(!r2.ok && isStockReturn(r2) && allOrdersOf(ids[1]).every(o => o.voided === true) && plan(ids[1]).status === 'pending', tag + '·对照：干净的 B 照常退回、单作废、计划回待审批');
    }
  }
  // 自动开的核实件：字段齐、同一单只一件（领导再点「转运维核实」不另开）
  async function caseCheck(tag, pid, r0, who) {
    const mine = () => (S.reqVerify || []).filter(c => String(c.rootReqId) === r0 || String(c.obj || '').indexOf(String(pid)) >= 0);
    const c = mine()[0] || {};
    ok(mine().length === 1 && c._id === 'rv_' + r0 && c.status === 'open' && c.action === 'reviewPlan' && c.actName === '审批计划' && c.openid === who
      && String(c.obj || '').indexOf(String(pid)) >= 0 && !!(c.trace && c.trace.state === 'partial') && !!c.summary && !!c.at,
      tag + ' 自动开了一件运维核实件、字段齐（rv_ 编号 / 审批计划 / 计划号 / partial）（现：' + mine().length + ' 件）');
    const root = (S.reqResults || []).find(x => String(x._id) === r0);
    ok(!!root && root.code === 'verify' && root.verifyCase === 'rv_' + r0, tag + ' 编号那条记成 verify、指向这一件（现：' + (root ? root.code : '无') + '）');
    const rv = await call(who, { action: 'reqVerifyOpen', id: r0 });
    ok(rv.ok && mine().length === 1, tag + ' 同一单只一件：领导再点「转运维核实」不另开（现：' + mine().length + ' 件）');
  }
  // ovHold：置上了；库管待导出不含（已导出的除外）；领导批准被拒；业务经理、客户看到「正在处理」
  async function holdCheck(tag, pid, r0, o2) {
    const p = plan(pid), oid = String(p.orderId || '');
    const h = p.ovHold;
    ok(!!h && String(h.rid) === r0 && Array.isArray(h.specs) && h.specs.indexOf(SPEC) >= 0 && !!h.at && Array.isArray(h.orderIds) && h.orderIds.indexOf(oid) >= 0,
      tag + ' 计划上置了 ovHold（at / rid / specs / orderIds 齐）');
    if (!o2.exported) {
      const kq = await call('o-k', { action: 'qPlans', status: 'approved', exported: false });
      const inList = kq.ok && (kq.data || []).some(x => String(x._id) === String(pid) || String(x._id) === oid);
      const live = plan(pid).status === 'approved' && liveOrdersOf(pid).some(o => o.exported !== true);   // 防空过：这张还是已批准、单没导出（不然本来就不在待导出）
      ok(live && kq.ok && Array.isArray(kq.data) && !inList, tag + ' 库管待导出不含这张（现：' + (!live ? '这张已不是已批准待导出，没测到' : (kq.ok ? (inList ? '在列' : '不在') : '没取到')) + '）');
    }
    const n0 = S.orders.length;
    const rb = await call('o-b2', { action: 'reviewPlan', id: pid, pass: true, reqId: rid() });
    ok(!rb.ok && plan(pid).status === 'approved' && String(plan(pid).orderId || '') === oid && S.orders.length === n0 && !!plan(pid).ovHold, tag + ' 领导再点批准被拒、单和 ovHold 都不变');
    const sq = await call('o-s', { action: 'qPlans', status: 'approved' });
    const sc = sq.ok && (sq.data || []).find(x => String(x._id) === String(pid));
    ok(!!sc && !!sc.st && sc.st.label === '正在处理', tag + ' 业务经理看到「正在处理」（现：' + (sc ? (sc.st && sc.st.label) : '列表里没有') + '）');
    // 当成客户公司提的计划，看客户那边的状态字（重新取：前面的调用会换掉库里的对象；看完还原）
    const pg = plan(pid), keep = { _openid: pg._openid, companyKey: pg.companyKey, byRole: pg.byRole };
    Object.assign(pg, { _openid: 'o-g', companyKey: 'lab-co', byRole: 'guest' });
    const gq = await call('o-g', { action: 'myPlans' });
    Object.assign(plan(pid), keep);
    const gc = gq.ok && (gq.data || []).find(x => String(x._id) === String(pid));
    ok(!!gc && !!gc.st && gc.st.label === '正在处理', tag + ' 客户看到「正在处理」（现：' + (gc ? (gc.st && gc.st.label) : '列表里没有') + '）');
  }
})().catch(e => { console.error(e); process.exit(2); });
