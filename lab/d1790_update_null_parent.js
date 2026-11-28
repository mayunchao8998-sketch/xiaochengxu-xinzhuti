// d1790 · 2026-10-12 api 同类「父字段为 null 再写对象」修复（接 aitrade e63a08c2）
// 真机 doc()/where().update({data}) 把嵌套普通对象拍平成点路径 $set，父字段现值为 null 时报 -502001 Cannot create field。
// 桩开 __FLATTEN 后同样报错；本演练走真实动作入口：先把字段写成 null（真实路径或真实遗留形状），再走写对象的动作，断言写成了对象、没有静默吞错。
// 每组断言名「G<n>」对应交回清单第 n 组；G10 = orders.warehouseBill（盖章单被清成 null 后库管重传）；G11 = 同字段闻喜库重传（actUploadWenxiBill）。
const path = require('path');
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
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
const errs = [];
const ce = console.error; console.error = function () { const s = [].slice.call(arguments).join(' '); errs.push(s); if (process.env.D1790_V) ce(' [err] ' + s.slice(0, 260)); };
const nullErr = () => errs.filter(s => /Cannot create field|502001/.test(s)).length;
stub.__FLATTEN = true;

(async () => {
  console.log('\n【d1790】api：父字段为 null 再写对象');
  // G0 前提：桩确实会报（防止开关失效让演练空过）
  { reset(10); S.users.push({ _id: 'p', _openid: 'o-p', name: '甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司', away: null });
    let e0 = null; try { await DB.collection('users').doc('p').update({ data: { away: { from: 'x' } } }); } catch (err) { e0 = err; }
    ok(!!e0 && /Cannot create field/.test(e0.message), 'G0 前提：桩开 __FLATTEN 后，父字段为 null 再写对象会报 Cannot create field（' + (e0 && e0.message) + '）'); }

  // G1 setAway：away 被 endAway 写成 null 后再设（问1004-61 审核裁：休假代办只有运维能设，故发起人由领导改运维 o-a；领导被拒由 d7197、d7268 钉，这里再加一条同口径断言）
  console.log('\nG1 休假代办');
  reset(10);
  S.users.push({ _id: 'v', _openid: 'o-v', name: '代办', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
  const T0 = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), T9 = new Date(Date.now() + 8 * 3600000 + 6 * 86400000).toISOString().slice(0, 10);
  let r = await call('o-b', { action: 'setAway', id: 's', from: T0, to: T9, cover: 'v' });
  ok(r.ok === false && S.users.find(u => u._id === 's').away === undefined, 'G1x 领导设代办被拒、away 不动（问1004-61，实得 ' + say(r) + '）');
  r = await call('o-a', { action: 'setAway', id: 's', from: T0, to: T9, cover: 'v' });
  ok(r.ok && isObj(S.users.find(u => u._id === 's').away), 'G1a 首次设代办：away 写成对象（' + say(r) + '）');
  r = await call('o-a', { action: 'endAway', id: 's' });
  ok(r.ok && S.users.find(u => u._id === 's').away === null, 'G1b 结束休假：away 写成 null（' + say(r) + '）');
  r = await call('o-a', { action: 'setAway', id: 's', from: T0, to: T9, cover: 'v' });
  ok(r.ok && isObj(S.users.find(u => u._id === 's').away) && S.users.find(u => u._id === 's').away.cover === 'o-v', '★ G1c 结束后再设代办：away 写成对象（' + say(r) + '）');

  // G2 forceRetire：计划上的 tempGrant 被 reassignOne 写成 null 后，同一张单再被接管（原人换了人又被强制停用）
  console.log('\nG2 强制停用写临时接管');
  reset(10);
  S.users.push({ _id: 'r', _openid: 'o-r', name: '待停', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' });
  S.plans = [{ _id: 'P1', schemeCode: 'JH-1', _openid: 'o-r', salesOpenid: 'o-r', orgUnit: '贸易分公司', status: 'pending', rows: [], trucks: [], logs: [], tempGrant: null, rev: 1 }];
  S.orders.push({ _id: 'O9', mode: 'out', code: 'SJ-9', salesOpenid: 'o-r', orgUnit: '贸易分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [], tempGrant: null, rev: 1 });
  r = await call('o-b', { action: 'forceRetire', id: 'r', reason: '失联' });
  ok(r.ok && isObj(plan('P1').tempGrant) && plan('P1').tempGrant.to === 'o-b', '★ G2a 计划 tempGrant 原为 null：写成对象（' + say(r) + '）');
  ok(isObj(ord('O9').tempGrant) && ord('O9').tempGrant.to === 'o-b', '★ G2b 出库单 tempGrant 原为 null：写成对象');
  ok(!(S.pendingReassign || []).length, 'G2c 没有因写入报错落进 pendingReassign 队列（' + (S.pendingReassign || []).length + ' 条）');

  // G3 holdOverSold：ovHold 被清成 null 后（计划回待审批的形状）再次批后核超
  console.log('\nG3 批后核超挂 ovHold');
  reset(20);
  let pid = await sub(10);
  plan(pid).ovHold = null;
  HK.nth = 0; HK.at = 2; HK.before = () => { const o = S.orders.find(x => x.planId === pid); o.verified = true; o.rev = Number(o.rev || 0) + 1; };
  errs.length = 0;
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true, reqId: rid() });
  HK.at = 0;
  ok(r.verify === true && isObj(plan(pid).ovHold) && plan(pid).ovHold.kind === 'reviewPlan', '★ G3a ovHold 原为 null：挂成对象（' + say(r) + '）');
  ok(nullErr() === 0, 'G3b 没有被外层 catch 吞掉的 Cannot create field 日志（' + nullErr() + ' 条）');

  // G4 改单批准写 request.undo：被回退后 undo 为 null，再批
  console.log('\nG4 改单批准写 undo');
  reset(20);
  pid = await sub(8);
  await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  r = await call('o-s', { action: 'applyPlanChange', planId: pid, type: 'edit', reason: '加吨', changes: { rows: [{ cat: '螺纹钢', spec: SPEC, weight: 10, quotePrice: 3300 }] } });
  const q = String(r.data.id);
  HK.nth = 0; HK.at = 2; HK.before = null;
  r = await call('o-b', { action: 'reviewRequest', id: q, pass: true, seenRev: Number(reqOf(q).rev || 0), reqId: rid() });
  HK.at = 0;
  ok(!r.ok && reqOf(q).status === 'pending' && reqOf(q).undo === null, '（前提）第一次批后核超、单干净：回退，申请回待审批、undo 为 null（' + say(r) + '）');
  S.orders = S.orders.filter(x => x._id !== 'x2');   // 去掉制造超卖的别人那张
  S.orders = S.orders.filter(x => x.code !== 'CK-X');
  r = await call('o-b', { action: 'reviewRequest', id: q, pass: true, seenRev: Number(reqOf(q).rev || 0), reqId: rid() });
  ok(r.ok && reqOf(q).status === 'approved' && Math.abs(ord(plan(pid).orderId).totalWeight - 10) < 0.0005, '★ G4 undo 原为 null 的申请再批：事务写成功、改单落地（' + say(r) + '）');

  // G5～G8 客户存货改单 / 暂停：同一条真实链路依次把 changeReturned、changePending、pauseAgreed、paused 先写成 null 再写对象
  console.log('\nG5～G8 客户存货改单、暂停');
  const CA = '山西测试甲钢铁有限公司', SP = 'Φ20×12';
  reset(10);
  S.users.push({ _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true });
  S.users.push({ _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: CA, companyKey: CA, companyRole: 'owner' });
  S.customer_stock_jobs = [{ _id: 'c1', code: 'KH-c1', customerOpenid: 'o-g', companyKey: CA, company: CA, direction: 'out', status: 'wenxi_pending', exported: true, truck: '晋测·A0001',
    rows: [{ spec: SP, pieces: 30, weight: 12 }], notices: [{ ver: 1, status: 'active' }], wenxiBills: [{ ver: 1, current: true, truck: '晋测·A0001', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], rows: [{ spec: SP, pieces: 20, weight: 8 }], by: '闻喜库', at: new Date() }], logs: [], rev: 1 }];
  S.customer_stock_ledger = [{ companyKey: CA, customerOpenid: 'o-g', direction: 'in', spec: SP, pieces: 200, weight: 80 }];
  const J = () => S.customer_stock_jobs.find(j => j._id === 'c1');
  r = await call('o-g', { action: 'requestCustPause', id: 'c1', reason: '工地停电' });
  ok(r.ok && isObj(J().changePending) && J().changeReturned === null, '（前提）客户申请暂停：changePending 写成对象，changeReturned 写成 null（' + say(r) + '）');
  errs.length = 0;
  r = await call('o-k', { action: 'reviewCustChange', id: 'c1', pass: false, note: '先别停', seenRev: J().rev });
  ok(r.ok && J().changePending === null && isObj(J().changeReturned) && J().changeReturned.note === '先别停', '★ G6 changeReturned 原为 null：退回时写成对象（' + say(r) + '）');
  r = await call('o-g', { action: 'requestCustPause', id: 'c1', reason: '工地停电' });
  ok(r.ok && isObj(J().changePending) && J().changePending.kind === 'pause', '★ G5 changePending 原为 null：再次申请写成对象（' + say(r) + '）');
  r = await call('o-k', { action: 'reviewCustChange', id: 'c1', pass: true, seenRev: J().rev });
  ok(r.ok && isObj(J().pauseAgreed), '（前提）库管同意暂停：pauseAgreed 写成对象（' + say(r) + '）');
  r = await call('o-k', { action: 'pauseOnSite', id: 'c1', how: '电话', who: '闻喜库 · 赵刚', seenRev: J().rev });
  ok(r.ok && isObj(J().paused), '（前提）现场已暂停：paused 写成对象（' + say(r) + '）');
  r = await call('o-k', { action: 'resumeOnSite', id: 'c1', how: '电话', who: '闻喜库 · 赵刚', reason: '电来了', seenRev: J().rev });
  ok(r.ok && J().paused === null && J().pauseAgreed === null, '（前提）现场恢复：paused、pauseAgreed 都写成 null（' + say(r) + '）');
  r = await call('o-g', { action: 'requestCustPause', id: 'c1', reason: '又停电' });
  r = await call('o-k', { action: 'reviewCustChange', id: 'c1', pass: true, seenRev: J().rev });
  ok(r.ok && isObj(J().pauseAgreed) && J().pauseAgreed.by === '库管', '★ G7 pauseAgreed 原为 null：再次同意暂停写成对象（' + say(r) + '）');
  r = await call('o-k', { action: 'pauseOnSite', id: 'c1', how: '微信', who: '闻喜库 · 赵刚', seenRev: J().rev });
  ok(r.ok && isObj(J().paused) && J().paused.how === '微信', '★ G8 paused 原为 null：再次现场已暂停写成对象（' + say(r) + '）');
  // G7s / G8s 独立构造（不依赖上面的链路是否走通）：库里 pauseAgreed、paused 已是 null（恢复后遗留形状），直接走同意暂停、现场已暂停
  { const base = { customerOpenid: 'o-g', companyKey: CA, company: CA, direction: 'out', status: 'wenxi_pending', exported: true, truck: '晋测·A0002', rows: [{ spec: SP, pieces: 30, weight: 12 }], notices: [{ ver: 1, status: 'active' }], wenxiBills: [], logs: [], rev: 1, pauseAgreed: null, paused: null };
    S.customer_stock_jobs.push(Object.assign({ _id: 'c2', code: 'KH-c2', changePending: { kind: 'pause', at: new Date(), by: '客户', reason: '停电' } }, base),
      Object.assign({ _id: 'c3', code: 'KH-c3', pauseAgreed: null, paused: null }, base, { truck: '晋测·A0003' }));
    S.customer_stock_jobs.find(j => j._id === 'c3').pauseAgreed = null;
    const J2 = id => S.customer_stock_jobs.find(j => j._id === id);
    r = await call('o-k', { action: 'reviewCustChange', id: 'c2', pass: true, seenRev: J2('c2').rev });
    ok(r.ok && isObj(J2('c2').pauseAgreed), '★ G7s pauseAgreed 库里为 null：同意暂停写成对象（' + say(r) + '）');
    J2('c3').pauseAgreed = { by: '库管', at: new Date(), reason: '停电' };
    r = await call('o-k', { action: 'pauseOnSite', id: 'c3', how: '电话', who: '闻喜库 · 赵刚', seenRev: J2('c3').rev });
    ok(r.ok && isObj(J2('c3').paused), '★ G8s paused 库里为 null：现场已暂停写成对象（' + say(r) + '）'); }
  ok(nullErr() === 0, 'G5～G8 过程中没有 Cannot create field 日志');

  // G9 reqVerifyDecide 判「已办成」：reqResults 记录被清理定时转成墓碑（data、orig 为 null）
  console.log('\nG9 核实件判已办成');
  reset(10);
  const rk = rid();
  S.reqResults.push({ _id: rk, openid: 'o-b', action: 'reviewPlan', obj: 'PX', code: 'verify', tomb: true, data: null, orig: null, msg: '', at: new Date(), atMs: Date.now() });
  S.reqVerify.push({ _id: 'rv_' + rk, rootReqId: rk, openid: 'o-b', action: 'reviewPlan', actName: '审批计划', obj: 'PX', status: 'open', trace: { state: 'partial' } });
  r = await call('o-a', { action: 'reqVerifyDecide', caseId: 'rv_' + rk, verdict: 'done', why: '核过' });
  const rr = S.reqResults.find(x => x._id === rk) || {};
  ok(r.ok && rr.code === 'ok' && isObj(rr.data) && rr.data.recovered === true && isObj(rr.orig), '★ G9a 墓碑记录判「已办成」：data、orig 写成对象（' + say(r) + '）');

  // G9b reqcore：reqResults 记录被清理定时转墓碑（data、orig 为 null）后，同键再来——恢复回放（270 行）与重跑落结果（384 行）
  console.log('\nG9b reqResults 墓碑记录回放 / 重跑');
  const RK = s2 => 'r' + require('crypto').createHash('sha1').update(s2).digest('hex').slice(0, 32);
  const IN = (rk) => ({ action: 'submitCustStock', direction: 'in', truck: '晋A90001', driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 20 }], reqId: rk });
  reset(10);
  S.users.push({ _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: CA, companyKey: CA, companyRole: 'owner' });
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = [];
  const k1 = RK('d1790-a');
  r = await call('o-g', IN(k1));
  const tomb = id => { const x = S.reqResults.find(y => y._id === id); x.tomb = true; x.data = null; x.orig = null; x.msg = ''; return x; };
  { const x = tomb(k1); x.code = 'pending'; x.atMs = 1; x.at = new Date(1); }   // 完成点还在（done:true），回话内容已清
  errs.length = 0;
  r = await call('o-g', IN(k1));
  { const x = S.reqResults.find(y => y._id === k1) || {};
    ok(r.ok && r.again === true && x.code === 'ok' && isObj(x.data) && x.data.recovered === true, '★ G9b-1 墓碑记录恢复回放（270 行）：结果记成 ok、data 写成对象（' + say(r) + '，记录 ' + x.code + '）'); }
  reset(10);
  S.users.push({ _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: CA, companyKey: CA, companyRole: 'owner' });
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = [];
  const k2 = RK('d1790-b');
  r = await call('o-g', IN(k2));
  { const x = tomb(k2); x.code = 'error'; delete x.done; delete x.doneCols; x.atMs = 1; x.at = new Date(1); }
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = S.counters.filter(c => !/^cslock_/.test(String(c._id)));   // 业务单没落下（error 的典型）
  errs.length = 0;
  r = await call('o-g', IN(k2));
  { const x = S.reqResults.find(y => y._id === k2) || {};
    ok(r.ok && x.code === 'ok' && isObj(x.data) && S.customer_stock_jobs.length === 1, '★ G9b-2 墓碑记录同键重跑（384 行）：结果落成 ok、data 写成对象（' + say(r) + '，记录 ' + x.code + '）');
    ok(errs.filter(s2 => /Cannot create field|结果没记上/.test(s2)).length === 0, 'G9b-3 重跑过程没有「结果没记上」日志（' + errs.filter(s2 => /结果没记上/.test(s2)).length + ' 条）'); }

  // G10 orders.warehouseBill：明细变了被清成 null 后，库管重传盖章单
  console.log('\nG10 库管传盖章单');
  reset(10);
  S.orders.push({ _id: 'O1', code: 'CK-1', mode: 'out', date: '2026-09-23', voided: false, exported: true, saleSettleStatus: 'none', salesOpenid: 'o-s', orgUnit: '贸易分公司', truck: '晋M1',
    items: [{ spec: SPEC, weight: 12, pieces: 0, truck: '晋M1' }], totalWeight: 12, warehouseBill: null, warehouseBills: [], logs: [], rev: 1 });
  r = await call('o-k', { action: 'uploadWarehouseBill', id: 'O1', truck: '晋M1', files: ['cloud://x'], rows: [{ spec: SPEC, weight: 12, pieces: 0 }] });
  ok(r.ok && isObj(ord('O1').warehouseBill) && ord('O1').warehouseBills.length === 1, '★ G10 warehouseBill 原为 null：库管上传写成对象（' + say(r) + '）');

  // G11 orders.warehouseBill：明细变了被清成 null 后，闻喜库传提货凭证（actUploadWenxiBill，事务内 update；桩事务同样走 __FLATTEN）
  console.log('\nG11 闻喜库传提货凭证');
  reset(10);
  S.orders.push({ _id: 'O2', code: 'CK-2', mode: 'out', date: '2026-09-23', voided: false, exported: true, wbRequired: true, wxStatus: 'pending', saleSettleStatus: 'none', salesOpenid: 'o-s', orgUnit: '贸易分公司', truck: '晋M12345',
    items: [{ spec: 'Φ12×9000', weight: 20, pieces: 10, truck: '晋M12345', salePrice: 0 }], totalWeight: 20, totalPieces: 10, warehouseBill: null, warehouseBills: [], logs: [], rev: 1 });
  errs.length = 0;
  r = await call('o-w', { action: 'uploadWenxiBill', id: 'O2', truck: '晋M12345', bill: ['a'], stamp: ['b'], head: ['c'], tail: ['d'], pieces: [{ spec: 'Φ12×9000', pieces: 10 }] });
  ok(r.ok && isObj(ord('O2').warehouseBill) && ord('O2').warehouseBill.fromWenxi === true && ord('O2').warehouseBills.length === 1 && ord('O2').wxStatus === 'kconfirm', '★ G11 warehouseBill 原为 null：闻喜库上传写成对象（' + say(r) + '）');

  console.log(bad ? '\n❌ d1790 有 ' + bad + ' 处不对' : '\n✅ d1790 全部通过');
  process.exit(bad ? 1 : 0);
})();
