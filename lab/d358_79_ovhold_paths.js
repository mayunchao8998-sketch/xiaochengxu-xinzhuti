// d358 · 2026-09-27 代码：第 79 条 d339 没覆盖的几条路（规格-79 §2.2 ②、§2.4、§2.5、§3.1、§4；审核 5dx）
// ① 导出推闻喜库前先写 noticeAt，写不上不推；② 运维判「已办成」清 ovHold（rid 对不上不清）、补发「已通过」且先写 noticeAt；
// ③ 改单加吨证明不了 → 计划挂 ovHold（planChange）、自动开件（审批改单）、申请留 undo；判「已办成」按改单申请清；④ 正常通过 / 退回后申请上 undo 清掉；
// ⑤ 计划作废落地随计划清 ovHold；⑥ L5 批准那一侧也拦（L5 上线前已提出来的恢复申请批不过）；⑦ 前端「没批」「已转运维核实」两个弹窗
const path = require('path'), fs = require('fs'), vm = require('vm'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const stub = require('wx-server-sdk');
const DB = stub.database();
const SPEC = 'Φ20×12000';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rid = () => 'r' + require('crypto').randomBytes(16).toString('hex');
const call = (who, ev) => { as(who); return api.main(ev); };
const say = r => !r ? 'undefined' : r.ok ? 'ok' : (r.verify ? '等运维核实' : r.unknown ? '结果未明' : '拒：' + r.msg);
// 批后再核那一刻（orders 聚合第 2 次）插一张别人的出库单，逼出超卖；inj 在插之前对本单做手脚（证明不了）
const HK = { nth: 0, at: 0, before: null };
const origCol = DB.collection;
DB.collection = function (nm) {
  const q = origCol.call(DB, nm);
  if (nm === 'orders') {
    const oa = q.aggregate;
    q.aggregate = function () {
      const steps = [], lz = {};
      ['match', 'unwind', 'group', 'limit', 'sort', 'skip'].forEach(k => { lz[k] = function () { steps.push([k, arguments]); return lz; }; });
      lz.end = async function () {
        // 2026-10-11 期望过期（用户令「未来出库单计入占用」，提交 1f51c50a）：reservedBySpec 多读一次 orders 聚合（未来出库占用，match 后直接 unwind；结存那条是两道 match 再 unwind）。
        //   原值：每次库存闸一次 orders 聚合，第 2 次＝批后再核；新值：只数结存聚合，占用那条放行不计数，节拍不变。断言没动。
        const isResv = steps.length > 1 && steps[1][0] === 'unwind';
        if (!isResv) HK.nth++;
        if (!isResv && HK.at && HK.nth === HK.at) { if (HK.before) HK.before(); S.orders.push({ _id: 'x' + HK.nth, code: 'CK-X', mode: 'out', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 15 }], totalWeight: 15 }); }
        let a = oa(); steps.forEach(s => { a = a[s[0]].apply(a, s[1]); }); return a.end();
      };
      return lz;
    };
  }
  return q;
};
function reset(stock) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  ['__throwOn', '__throwNth', '__hold', '__sent'].forEach(k => { delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'a2', _openid: 'o-a2', name: '运维二', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: stock, pieces: 0 }], totalWeight: stock }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
  HK.nth = 0; HK.at = 0; HK.before = null;
}
async function sub(w) {
  const r = await call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-23',
    truckNo: '晋A2' + String(Math.floor(Math.random() * 9000) + 1000), rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] });
  if (!r.ok) throw new Error('建计划失败：' + r.msg);
  return String(r.data.id);
}
const plan = id => S.plans.find(p => String(p._id) === String(id));
const ord = id => S.orders.find(o => String(o._id) === String(id));
const sent = code => (S.__sent || []).filter(x => JSON.stringify((x.arg && x.arg.data) || {}).indexOf(code) >= 0);
const reqOf = id => (S.requests || []).find(q => String(q._id) === String(id));
// 造一张转了核实的计划：批后核那一刻给它的单写上现场事实、再插别人一张 15 吨
async function heldPlan() {
  const pid = await sub(10);
  HK.nth = 0; HK.at = 2; HK.before = () => { const o = S.orders.find(x => x.planId === pid); o.verified = true; o.rev = Number(o.rev || 0) + 1; };
  const r0 = rid();
  const r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true, reqId: r0 });
  HK.at = 0;
  return { pid, r0, r };
}

(async () => {
  console.log('\n【d358】79 ovHold 与 noticeAt 的其余几条路');
  // ① 导出前写 noticeAt
  reset(50);
  let pid = await sub(10);
  let r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  let o = ord(plan(pid).orderId);
  ok(r.ok && !!o.noticeAt && sent(o.code).length >= 1, '★ 79-1 批准通过：发「已通过」前先给单写了 noticeAt');
  const na0 = o.noticeAt;
  delete o.noticeAt;
  r = await call('o-k', { action: 'markPlanExported', id: String(o._id), truck: '晋LA0446', driver: '袁测' });
  o = ord(plan(pid).orderId);
  const wx = (S.__sent || []).filter(x => x.arg && x.arg.touser === 'o-w');
  ok(r.ok && o.exported === true && !!o.noticeAt && wx.length === 1, '★ 79-2 导出推闻喜库：先写 noticeAt（和 wxStatus 同一笔）再推（' + say(r) + '，推了 ' + wx.length + ' 条）');
  reset(50);
  pid = await sub(10);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  o = ord(plan(pid).orderId);
  const P0 = Object.getPrototypeOf(origCol.call(DB, '__p'));
  const docU = P0.doc;
  P0.doc = function (id) { const d = docU.call(this, id); if (this.name === 'orders' && String(id) === String(o._id)) { const u0 = d.update; d.update = async function (x) { if (x && x.data && x.data.noticeAt) { const e = new Error('timeout (d358)'); e.errCode = -501001; throw e; } return u0.call(d, x); }; } return d; };
  S.__sent = [];
  r = await call('o-k', { action: 'markPlanExported', id: String(o._id), truck: '晋LA0446', driver: '袁测' });
  P0.doc = docU;
  ok(!(S.__sent || []).some(x => x.arg && x.arg.touser === 'o-w'), '79-3 noticeAt 写不上：不推闻喜库（' + say(r) + '）');

  // ② 判「已办成」清 ovHold、补发「已通过」
  reset(20);
  let h = await heldPlan();
  ok(h.r.verify === true && !!plan(h.pid).ovHold && plan(h.pid).ovHold.kind === 'reviewPlan', '（前提）批后核超了、单有现场事实：挂 ovHold、等运维核实（' + say(h.r) + '）');
  const oid = String(plan(h.pid).orderId), code = ord(oid).code;
  ok(!sent(code).length, '（前提）转核实时没发「已通过」');
  // rid 对不上的件判了也不清
  const other = rid();
  S.reqResults.push({ _id: other, openid: 'o-b', action: 'reviewPlan', obj: h.pid, code: 'verify', at: new Date(), atMs: Date.now() });
  S.reqVerify.push({ _id: 'rv_' + other, rootReqId: other, openid: 'o-b', action: 'reviewPlan', actName: '审批计划', obj: h.pid, status: 'open', trace: { state: 'partial' } });
  r = await call('o-a', { action: 'reqVerifyDecide', caseId: 'rv_' + other, verdict: 'done', why: '核过' });
  ok(r.ok && !!plan(h.pid).ovHold, '79-4 别的编号的件判「已办成」：ovHold 对不上，不清（' + say(r) + '）');
  delete ord(oid).noticeAt;
  r = await call('o-a', { action: 'reqVerifyDecide', caseId: 'rv_' + h.r0, verdict: 'done', why: '库存核过没超' });
  ok(r.ok && !plan(h.pid).ovHold && plan(h.pid).status === 'approved' && !!ord(oid).noticeAt && sent(code).length >= 1, '★ 79-5 本件判「已办成」：ovHold 清掉、先写 noticeAt 再补发「已通过」（' + say(r) + '）');
  ok(S.oplogs.some(x => x.kind === 'ovHold' && x.cleared === 'reqVerifyDecide'), '79-6 清 ovHold 记审计（谁清的、按哪一处）');
  const kq = await call('o-k', { action: 'qPlans', status: 'approved', exported: false });
  ok(kq.ok && kq.data.some(x => String(x._id) === h.pid), '79-7 清掉以后回到库管待导出');

  // ⑤ 计划作废落地随计划清 ovHold
  reset(20);
  h = await heldPlan();
  r = await call('o-s', { action: 'applyPlanChange', planId: h.pid, type: 'void', reason: '不要了' });
  const vq = r.ok ? String(r.data.id) : '';
  r = await call('o-b', { action: 'reviewRequest', id: vq, pass: true, seenRev: Number((reqOf(vq) || {}).rev || 0), reqId: rid() });
  ok(r.ok && plan(h.pid).status === 'canceled' && !plan(h.pid).ovHold, '★ 79-8 挂着 ovHold 的计划作废落地：ovHold 一起清（' + say(r) + '）');

  // ⑥ L5 批准那一侧
  reset(20);
  pid = await sub(10);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  o = ord(plan(pid).orderId);
  o.voided = true;   // 先当成老作废单（没有 voidKind）
  r = await call('o-s', { action: 'applyRequest', type: 'unvoid', orderId: String(o._id), reason: '老作废单想恢复' });
  const uq = r.ok ? String(r.data.id) : '';
  ok(r.ok && !!reqOf(uq), '79-10 没有 voidKind 的老作废单：申请恢复照老规矩受理（' + say(r) + '）');
  o.voidKind = 'oversold';   // 这张申请提出来以后才认成超卖作废（等同 L5 上线前已提出来的）
  r = await call('o-b', { action: 'reviewRequest', id: uq, pass: true, seenRev: Number((reqOf(uq) || {}).rev || 0), reqId: rid() });
  ok(!r.ok && /不能恢复/.test(r.msg || '') && ord(o._id).voided === true && reqOf(uq).status === 'pending', '★ 79-9 L5 上线前已提出来的恢复申请：批也批不过，单照旧作废（' + say(r) + '）');

  // ③ ④ 改单加吨
  reset(20);
  pid = await sub(8);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  r = await call('o-s', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '加吨', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, quotePrice: 3300 }] } });
  let q = String(r.data.id);
  HK.nth = 0;
  r = await call('o-b', { action: 'reviewRequest', id: q, pass: true, seenRev: Number(reqOf(q).rev || 0), reqId: rid() });
  ok(r.ok && reqOf(q).status === 'approved' && (reqOf(q).undo === null || reqOf(q).undo === undefined), '★ 79-11 改单加吨没超：照常通过，申请上的改前快照清掉（' + say(r) + '）');
  reset(20);
  pid = await sub(8);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  r = await call('o-s', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '加吨', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, quotePrice: 3300 }] } });
  q = String(r.data.id);
  HK.nth = 0; HK.at = 2; HK.before = null;   // 批后核那一刻插别人一张 15 吨，超了；单干净 → 回退
  r = await call('o-b', { action: 'reviewRequest', id: q, pass: true, seenRev: Number(reqOf(q).rev || 0), reqId: rid() });
  HK.at = 0;
  o = ord(plan(pid).orderId);
  ok(!r.ok && /刷新再批/.test(r.msg || '') && reqOf(q).status === 'pending' && !reqOf(q).undo && Math.abs(o.totalWeight - 8) < 0.0005 && (plan(pid).rows || []).every(x => Math.abs(x.weight - 8) < 0.0005),
    '★ 79-12 改单加吨批后核超了、单干净：回退到改前 8 吨、申请回待审批、快照清掉（' + say(r) + '）');
  reset(20);
  pid = await sub(8);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  r = await call('o-s', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '加吨', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, quotePrice: 3300 }] } });
  q = String(r.data.id);
  const r1 = rid();
  HK.nth = 0; HK.at = 2; HK.before = () => { const x = S.orders.find(y => y.planId === pid); x.wenxiBills = [{ ver: 1, at: new Date(), bill: ['cloud://lab/wenxi/x/1.jpg'] }]; x.rev = Number(x.rev || 0) + 1; };
  r = await call('o-b', { action: 'reviewRequest', id: q, pass: true, seenRev: Number(reqOf(q).rev || 0), reqId: r1 });
  HK.at = 0;
  o = ord(plan(pid).orderId);
  const hv = plan(pid).ovHold || {}, cs = (S.reqVerify || []).find(c => c._id === 'rv_' + r1) || {};
  ok(r.verify === true && hv.kind === 'planChange' && hv.reqId === q && hv.rid === r1 && Math.abs(o.totalWeight - 10) < 0.0005 && reqOf(q).status === 'approved' && !!reqOf(q).undo,
    '★ 79-13 改单加吨批后核超了、单已上传证明不了：改单照已落的算，计划挂 ovHold（planChange）、申请留快照、等运维核实（' + say(r) + '）');
  ok(cs.action === 'reviewRequest' && cs.actName && cs.trace && cs.trace.state === 'partial' && (S.reqResults.find(x => x._id === r1) || {}).code === 'verify', '79-14 自动开了一件「审批改单」核实件、编号记 verify');
  ok(S.oplogs.some(x => x.kind === 'ovHold' && x.planId === pid), '79-15 审计 kind ovHold');
  { const ls = await call('o-s', { action: 'listRequests', status: 'approved' }), lb = await call('o-b', { action: 'listRequests', status: 'approved' });
    const hit = x => x.ok && (x.data || []).some(q2 => String(q2._id) === q);
    ok(hit(ls) && hit(lb) && !JSON.stringify(ls.data).includes('"undo"') && !JSON.stringify(lb.data).includes('"undo"'), '★ 79-21 申请列表（提的人、领导）都看得到这条，但改前快照 undo 不下发'); }
  r = await call('o-a', { action: 'reqVerifyDecide', caseId: 'rv_' + r1, verdict: 'done', why: '核过' });
  ok(r.ok && !plan(pid).ovHold, '★ 79-16 改单那件判「已办成」：按改单申请 id 对上，ovHold 清掉（' + say(r) + '）');

  // ⑧ 作废那一笔条件写失败（接 lk17 第二种情形「回滚也失败」：79 起作废按 rev 条件写，旧注入打不中，改在这里测）
  reset(20);
  pid = await sub(10);
  const Pw = Object.getPrototypeOf(origCol.call(DB, '__w'));
  const upd0 = Pw.update;
  Pw.update = async function (x) { if (this.name === 'orders' && x && x.data && x.data.voided === true) { const e = new Error('timeout (d358 作废)'); e.errCode = -501001; throw e; } return upd0.call(this, x); };
  const r20 = rid();
  HK.nth = 0; HK.at = 2; HK.before = null;
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true, reqId: r20 });
  HK.at = 0; Pw.update = upd0;
  const rec20 = S.reqResults.find(x => x._id === r20) || {};
  ok(r.verify === true && rec20.code === 'verify' && rec20.code !== 'rejected' && plan(pid).status === 'approved' && !!plan(pid).ovHold && S.orders.filter(x => x.planId === pid && !x.voided).length === 1,
    '★ 79-20 作废那一笔写失败：不记成拒绝，转运维核实（编号 ' + rec20.code + '）、计划不回待审批、单留着（' + say(r) + '）');

  // ⑨ 清 ovHold 第 3 处（口径审查）：挂着 ovHold 的计划，留着的单经作废申请作废完，随最后一张清掉；计划状态这条路不动（照旧 approved）
  reset(20);
  h = await heldPlan();
  const hid = String(plan(h.pid).orderId);
  r = await call('o-s', { action: 'applyRequest', type: 'void', orderId: hid, reason: '超卖那张作废' });
  const vq2 = r.ok ? String(r.data.id) : '';
  r = await call('o-b', { action: 'reviewRequest', id: vq2, pass: true, seenRev: Number((reqOf(vq2) || {}).rev || 0), reqId: rid() });
  ok(r.ok && ord(hid).voided === true && !plan(h.pid).ovHold && plan(h.pid).status === 'approved' && S.oplogs.some(x => x.kind === 'ovHold' && x.cleared === 'orderVoid'),
    '★ 79-22 留着的单经作废申请作废完：ovHold 清掉、审计记 orderVoid；计划状态这条路本来不动，照旧 approved（' + say(r) + '）');
  // ⑩「运维另按 ovHold 列没开件的」不做的证据（口径审查）：不带编号的批准一律走不到批后核——旧前端开关开回「请更新」、关回「系统维护中」，新前端回「缺编号」
  for (const [tag, gate, ev] of [['旧前端·开关开·不带 seenRev', true, { _fv: undefined, reqId: undefined }], ['旧前端·开关开·带 seenRev', true, { _fv: undefined, reqId: undefined, seenRev: 0 }],
    ['旧前端·开关关·不带 seenRev', false, { _fv: undefined, reqId: undefined }], ['旧前端·开关关·带 seenRev', false, { _fv: undefined, reqId: undefined, seenRev: 0 }],
    ['新前端·不带编号', true, { _fv: 2, reqId: undefined }], ['新前端·不带编号·开关关', false, { _fv: 2, reqId: undefined }]]) {
    reset(20);
    S.switches = [{ _id: 'newGate', open: gate }];
    const p0 = await sub(10);
    HK.nth = 0; HK.at = 2; HK.before = () => { const x = S.orders.find(y => y.planId === p0); if (x) { x.verified = true; x.rev = Number(x.rev || 0) + 1; } };
    r = await call('o-b', Object.assign({ action: 'reviewPlan', id: p0, pass: true }, ev));
    HK.at = 0;
    ok(!r.ok && /请更新小程序后再试|系统维护中|缺编号/.test(r.msg || '') && !plan(p0).ovHold && plan(p0).status === 'pending' && !S.orders.some(x => x.planId === p0),
      '79-23 ' + tag + '：回「' + (r.msg || '') + '」，走不到批后核、不挂 ovHold、不建单');
  }

  // ⑦ 前端两个弹窗
  const modals = [];
  let reloaded = 0, flowErr = null;
  const stubs = { 'api.js': { call: async () => ({}), dropCache() {}, alert(t, e) { modals.push({ title: t, content: String(e && e.message) }); }, askNotice: () => Promise.resolve(), modal: o2 => { modals.push(o2); if (o2.success) o2.success({ confirm: true }); } },
    'submitFlow.js': { submitFlow: async () => { throw flowErr; } },
    'lossgate.js': { lossSubmit: async () => { throw flowErr; } } };   // G08：planActs 批准改走 lossgate（里面仍是 submitFlow），这里同样抛 flowErr
  const file = path.join(__dirname, '../miniprogram/utils/planActs.js');
  const m = new Module(file, null);
  const fn = vm.runInThisContext(Module.wrap(fs.readFileSync(file, 'utf8')), { filename: file });
  global.wx = global.wx || { showToast() {} };
  fn.call(m.exports, m.exports, id => stubs[path.basename(id)] || require(id), m, file, path.dirname(file));
  const PA = m.exports;
  const host = { busy() {}, isBusy: () => false, ok() {}, reload() { reloaded++; } };
  const P = { _id: 'p1', schemeCode: 'JH-202609-001', w: 12, rev: 3 };
  flowErr = new Error('和别的单同时批，库存超了，可能两张都退回，刷新再批：Φ20×12000 超出 3.500 吨');
  modals.length = 0; PA.approve(P, host); await new Promise(res => setTimeout(res, 20));
  const mm = modals[modals.length - 1] || {};
  ok(mm.title === '没批' && mm.content === 'JH-202609-001｜库存超了，可能两张都退回｜刷新再批' && mm.confirmText === '知道了' && mm.showCancel === false && reloaded === 1, '★ 79-17 领导前端：刷新再批 → 弹「没批」一行三段、知道了、点了刷新（' + mm.title + '｜' + mm.content + '）');
  flowErr = new Error('这一次在等运维核实');
  modals.length = 0; PA.approve(P, host); await new Promise(res => setTimeout(res, 20));
  const m2 = modals[modals.length - 1] || {};
  ok(m2.title === '已转运维核实' && m2.content === '审批计划｜结果未明｜等运维核实', '79-18 领导前端：转了核实 → 「已转运维核实」（' + m2.title + '）');
  flowErr = new Error('库存不够，批不了：Φ20 差 1 吨');
  modals.length = 0; PA.approve(Object.assign({}, P, { mode: 'out' }), host); await new Promise(res => setTimeout(res, 20));
  ok(!modals.some(x => x.title === '没批'), '79-19 普通「库存不够」照旧走退回那条（不弹「没批」）');
  console.log(bad ? '❌ d358 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）' : '✅ d358 全部通过（' + n + ' 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
