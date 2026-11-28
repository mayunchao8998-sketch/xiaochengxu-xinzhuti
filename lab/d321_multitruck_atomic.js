// d321 · 2026-09-26 设计草稿（代码 56 落地时从 docs/演练草稿-56多车原子 抄进 lab，断言没改；12-1 事件补 reqId: undefined 见该处）：审核 5y 第 56 条（Codex《全量复核与上线闸门》第 4 条）多车申请整单原子
// 规格：docs/规格-56-多车申请整单原子-20260925.md
// 2026-09-26 审核 5bm 定乙案：主记录 cust_stock_applies（writing → accepted / voided），车先写 applying（不占用、库管看不到、客户看到「没提交完」），
// 全车写齐、主记录转 accepted 以后车才转在办、通知只发一轮。断言按乙案对齐（原「两种做法断言相同」一句作废：② ⑨ ⑩ ⑪ 只有乙案才有）。
// 故障注入：② 第二车写入失败 ③ 第二车失败后可用被别的申请用掉（整单撤销）④ 全部车写完、通知前被杀 ⑤ 通知后、完成点落前失败
// ⑥ 通知后、完成点落后回包丢 / 结果没落上 ⑦ 同编号并发 ⑧ 换编号同内容。① 是护栏（正常两车）。
// 5bm 新增：⑨ 客户「整张撤回」⑩ 客户「接着提交」⑪ 运维核实页「整张撤回」⑫ 多车没带编号 / 主记录集合没建 ⑬ 多车预分配扣前车 ⑭ 通知每人结果不吞。
// 5bq（09-26）：顺序写死「先 accepted → 车转在办 → 发通知」，1-5 在第一条通知发出那一刻拍主记录和车的状态来证明；
// 新增 ⑮ 通知系统错（非拒收）：整张照样 accepted、车在办；同编号再来只补没发成的人、已发的不重发。
// 动作名 withdrawCustApply / resumeCustApply / reqVerifyWithdraw 是设计暂定（规格 §7.2），代码改名时这里跟着改。
// 故障桩在本文件里临时挂在 lab 桩的原型上（不改 lab/stubs），每段开头 reset。未实现的先红，照实报。
const path = require('path'), crypto = require('crypto');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const RID = s => 'r' + crypto.createHash('sha1').update('d321-' + s).digest('hex').slice(0, 32);
const SPEC = 'Φ14×9000', PT = 2.603;
const car = (t, p) => ({ truck: t, driver: '司机' + t.slice(-1), driverPhone: '1380000000' + t.slice(-1), rows: [{ spec: SPEC, pieces: p, weight: Number((p * PT).toFixed(3)) }] });
const APP = () => ({ direction: 'out', trucks: [car('晋测A0001', 10), car('晋测A0002', 10)] });
const ACTIVE = ['pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm'];

// ── 时钟：模拟「被杀的那次过了 60 秒」 ──
const realNow = Date.now; let skew = 0; Date.now = () => realNow() + skew;

// ── 故障桩（本文件内，挂在桩的 Query 原型上） ──
const F = {};
function resetF() { Object.assign(F, { car2Fail: 0, car2Fired: 0, hangSend: 0, hangHit: null, okFail: 0, okFired: 0, failSendTo: '', failSendFired: 0, errSendTo: '', errSendLeft: 0, errSendFired: 0, snapK: '', snapAt: null }); skew = 0; }
const P = Object.getPrototypeOf(stub.database().collection('x'));
const isCarCreate = (name, d) => name === 'customer_stock_jobs' && d && Number(d.carSeq) >= 1 && d.applyCode;
function carFault(name, d) {
  if (F.car2Fail > 0 && isCarCreate(name, d) && Number(d.carSeq) === 2) { F.car2Fail--; F.car2Fired++; const e = new Error('database request timeout (d321 第二车)'); e.errCode = -501001; throw e; }
}
const add0 = P.add;
P.add = async function (o) { carFault(this.name, o && o.data); return add0.call(this, o); };
const doc0 = P.doc;
P.doc = function (id) {
  const d = doc0.call(this, id), name = this.name;
  const set0 = d.set;
  d.set = async function (o) { carFault(name, o && o.data); return set0.call(d, o); };
  return d;
};
const upd0 = P.update;
P.update = async function (o) {
  // ⑥-2：完成点（done）已落之后，把最后落 code:'ok' 的那一下弄失败一次（reqEnd 里被吞，占位留在 pending + done）
  if (F.okFail > 0 && this.name === 'reqResults' && o && o.data && o.data.code === 'ok') { F.okFail--; F.okFired++; throw new Error('d321 结果没落上'); }
  return upd0.call(this, o);
};
// 5bm：原来这里临时包了一层 DBS._runTx（事务回调抛错整体回滚）。乙案多车不走事务，本演练不再需要，已拿掉；
// lab 桩本身照审核 5bm 另改（规格 §7.3），不在 d321 里兜。
// 通知：换成自己的 openapi——记条数；F.hangSend 时第一条挂住不返回（= 云函数在这里被杀）
const sent = [];
stub.openapi = new Proxy({}, { get(_t, ns) { return new Proxy({}, { get(_t2, fn) {
  return (arg) => {
    if (String(ns) === 'subscribeMessage' && F.hangSend > 0) { F.hangSend--; return new Promise(() => { if (F.hangHit) F.hangHit(); }); }
    if (String(ns) === 'subscribeMessage' && F.failSendTo && arg && arg.touser === F.failSendTo) { F.failSendFired++; const e = new Error('user refuse to accept the msg (d321)'); e.errCode = 43101; return Promise.reject(e); }
    // 5bq ⑮：系统错（超时 / 系统繁忙，不是用户拒收），只错一次
    if (String(ns) === 'subscribeMessage' && F.errSendLeft > 0 && arg && arg.touser === F.errSendTo) { F.errSendLeft--; F.errSendFired++; const e = new Error('system error (d321 通知系统错)'); e.errCode = -1; return Promise.reject(e); }
    // 5bq 1-5：第一条通知发出的那一刻，拍一下主记录和这张的车处在什么状态（证明顺序：先 accepted → 车在办 → 才发）
    if (String(ns) === 'subscribeMessage' && F.snapK && !F.snapAt) F.snapAt = { st: (mst(F.snapK) || {}).state || '无主记录', cars: carsOf(F.snapK).map(j => j.status) };
    sent.push({ api: String(ns) + '.' + String(fn), arg: arg });
    return Promise.resolve({ errCode: 0 });
  };
} }); } });
const noticesOf = code => sent.filter(x => /subscribeMessage/.test(x.api) && code && JSON.stringify((x.arg && x.arg.data) || {}).indexOf(code) >= 0);
const perRecipient = code => { const m = {}; noticesOf(code).forEach(x => { m[x.arg.touser] = (m[x.arg.touser] || 0) + 1; }); return m; };
const oneRound = code => { const m = perRecipient(code), ks = Object.keys(m); return ks.length >= 1 && ks.every(k => m[k] === 1); };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('h', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [{ _id: 'L321-seed', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SPEC, pieces: 40, weight: 104.12 }];   // 清单 206（审核 205 核后顺手）：台账种子写显式 _id（真库每行都有），LAB_NO_FILL_IDS=1 也要全过
  S.customer_stock_jobs = []; S.cust_stock_applies = []; S.reqVerify = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
  S.__crashAfterWrite = null; S.__throwOn = null; S.__missing = [];
  sent.length = 0; resetF();
}
const call = async (who, ev) => { as(who); return api.main(ev); };
const rec = k => S.reqResults.find(x => x._id === k) || {};
const carsOf = k => S.customer_stock_jobs.filter(j => j.reqId === k || (Array.isArray(j.reqTrail) && j.reqTrail[0] === k));
const activeOf = k => carsOf(k).filter(j => ACTIVE.indexOf(j.status) >= 0);
const activeAll = () => S.customer_stock_jobs.filter(j => ACTIVE.indexOf(j.status) >= 0);
async function reservedPcs() { const r = await call('o-g', { action: 'custStockList' }); const b = r.ok && r.data.balance && r.data.balance[SPEC]; return b ? Number(b.reservedPieces || 0) : NaN; }
// 5bm 改：库管列表里这张的车一条都不许有（不论状态，applying 也算），原来只数在办态
async function keeperSees(k) { const r = await call('o-k', { action: 'custStockList' }); const ids = carsOf(k).map(j => String(j._id)); return r.ok ? (r.data.jobs || []).filter(j => ids.indexOf(String(j._id)) >= 0).length : -1; }
async function guestSees(k) { const r = await call('o-g', { action: 'custStockList' }); const ids = carsOf(k).map(j => String(j._id)); return r.ok ? (r.data.jobs || []).filter(j => ids.indexOf(String(j._id)) >= 0) : null; }
async function qr(k) { const r = await call('o-g', { action: 'qReqResult', id: k }); return (r && r.data) || {}; }
const say = r => r.ok ? ('ok ' + ((r.data && (r.data.applyCode || r.data.code)) || '')) : (r.unknown ? '结果未明' : r.pending ? '正在处理' : ('拒：' + r.msg));
// 整张完整：恰好 2 车在办、序号 1/2、同一申请号、每车 vehicleId 各不同、每行有 lineId、carTotal=2
function whole(k) {
  const a = activeOf(k).sort((x, y) => x.carSeq - y.carSeq);
  return a.length === 2 && a[0].carSeq === 1 && a[1].carSeq === 2 && a.every(j => j.carTotal === 2 && j.applyCode === a[0].applyCode)
    && a[0].vehicleId && a[1].vehicleId && a[0].vehicleId !== a[1].vehicleId && a.every(j => (j.rows || []).length && j.rows.every(x => x.lineId))
    && a[0].truck === '晋测A0001' && a[1].truck === '晋测A0002';
}
const mst = k => (S.cust_stock_applies || []).find(x => x._id === 'csa_' + k) || null;
const applyingOf = k => carsOf(k).filter(j => j.status === 'applying');
const applyingAll = () => S.customer_stock_jobs.filter(j => j.status === 'applying');
const stText = j => JSON.stringify((j && j.st) || '');
const codeOf = k => (activeOf(k)[0] || carsOf(k)[0] || mst(k) || {}).applyCode || '';
const tick = () => new Promise(r => setImmediate(r));

(async () => {
  console.log('\n【d321】56 多车申请整单原子');

  console.log('\n① 护栏：正常两车');
  seed();
  const K1 = RID('base');
  F.snapK = K1;
  let r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K1 }, APP()));
  const c1 = codeOf(K1);
  ok(r.ok && whole(K1) && rec(K1).done === true && rec(K1).code === 'ok', '1-1 两车一次办成：两车齐、完成点落（' + say(r) + '）——为什么：护栏，防下面的红是桩坏了');
  ok(r.ok && (r.data.applyCode === c1 || r.data.code === c1) && Number(r.data.cars || (r.data.ids || []).length) === 2, '1-2 回话带整张申请号和车数——为什么：客户结果句「哪一张」要申请号 + 几车');
  ok(await reservedPcs() === 20 && oneRound(c1), '1-3 占用 20 件；通知每人恰一条——为什么：整张一次占、一次通知');
  ok(await keeperSees(K1) === 2 && ((await guestSees(K1)) || []).length === 2, '1-3b（护栏，5bm 新）库管、客户列表都能看到这两车——防下面「看不到」空过');
  ok(!!mst(K1) && mst(K1).state === 'accepted' && mst(K1).noticeDone === true && applyingOf(K1).length === 0, '1-3c（5bm 新）主记录 accepted、通知处理完，没有留在 applying 的车（主记录 ' + (mst(K1) ? mst(K1).state : '无') + '）——为什么：审核 09-26 定乙案，整张已受理只看主记录');
  const s1 = F.snapAt;
  ok(!!s1 && s1.st === 'accepted' && s1.cars.length === 2 && s1.cars.every(x => ACTIVE.indexOf(x) >= 0), '1-5（5bq 新）第一条通知发出那一刻：主记录已 accepted、两车都已转在办（' + (s1 ? s1.st + ' / ' + s1.cars.join(',') : '没发通知') + '）——为什么：审核 09-26 定顺序「先 accepted → 车转在办 → 发通知」，车不在办时库管点通知进去看不到东西');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K1 }, APP()));
  ok(r.ok && (r.data.applyCode === c1 || r.data.code === c1) && activeOf(K1).length === 2 && oneRound(c1), '1-4 同编号再交：回原申请号，不多建、不重发通知（' + say(r) + '）');

  console.log('\n② 第二车写入失败');
  seed();
  const K2 = RID('car2');
  F.car2Fail = 1;
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  ok(F.car2Fired === 1, '2-0（前提）第二车那一写确实失败了一次——防空过');
  ok(!r.ok, '2-1 回话不是成功（' + say(r) + '）——为什么：第二车没写上，整张没受理');
  ok(rec(K2).done !== true && rec(K2).code !== 'ok', '2-2 完成点没落（code=' + rec(K2).code + '）');
  ok(activeOf(K2).length === 0, '2-3 ★ 库里没有在办的孤车（在办 ' + activeOf(K2).length + ' 车）——为什么：Codex「不留孤车」；未受理的车不许进任何在办状态');
  // 5bm 改：原 2-3 只要求「没有在办的」，甲案下库里一车都没有也算过；乙案口径是第一车留着、状态 applying、主记录 writing
  ok(carsOf(K2).length === 1 && applyingOf(K2).length === 1 && !!mst(K2) && mst(K2).state === 'writing', '2-3b ★（5bm 新）第一车在、状态 applying；主记录 writing（' + carsOf(K2).map(j => j.status).join(',') + ' / ' + (mst(K2) ? mst(K2).state : '无主记录') + '）——为什么：审核 09-26 定乙案，半张留着等续写或整张撤回');
  ok(await reservedPcs() === 0, '2-4 ★ 可用没被占（占用 ' + (await reservedPcs()) + ' 件）——为什么：applying 不占用');
  ok(await keeperSees(K2) === 0, '2-5 ★ 库管列表里看不到这张的任何一车（applying 也不许出现）——为什么：没受理的车不能被导出、转闻喜库');
  // 2026-09-26 审核 5ct 56b：库管、运维的「车辆记录」里也不出没提交完的车（原来列得出、点进去却是「无权限或不存在」）；客户自己看得到
  { const ids2 = carsOf(K2).map(j => String(j._id));
    const vk = await call('o-k', { action: 'qVehicle', truck: '晋测A0001' }), va = await call('o-a', { action: 'qVehicle', truck: '晋测A0001' }), vg = await call('o-g', { action: 'qVehicle', truck: '晋测A0001' });
    const has = r => JSON.stringify((r && r.data) || {}).indexOf(ids2[0] || '#') >= 0;
    ok(!!ids2[0] && vk.ok && va.ok && !has(vk) && !has(va) && vg.ok && has(vg), '2-5b（56b）库管、运维车辆记录里没有这张没提交完的车，客户自己看得到');
    const aiData = require('./load').load('cloudfunctions/ai/data.js');
    const code2 = (carsOf(K2)[0] || {}).code || '#';
    const tk = await aiData.vehicleTrips(S.users.find(u => u._id === 'u-k'), '晋测A0001', '2000-01-01', '2999-12-31');
    ok(!JSON.stringify(tk).includes(code2), '2-5c（56b）AI 车辆趟次对库管也不出没提交完的车'); }
  const g2 = await guestSees(K2);
  // 5bm 改：原 2-6「要么没有、要么 applying」，乙案下必须看得到、且标「没提交完」
  ok(g2 && g2.length === 1 && g2[0].status === 'applying' && stText(g2[0]).indexOf('没提交完') >= 0, '2-6 ★ 客户列表里这张明示「没提交完」（' + (g2 ? g2.map(j => j.status + ' ' + stText(j).slice(0, 30)).join(',') || '无' : '读失败') + '）——为什么：审核 09-26 定，客户要看见明确结果，不能看着像办了一车，也不能看不见');
  ok(noticesOf(codeOf(K2)).length === 0 && sent.length === 0, '2-7 没发任何通知——为什么：通知只在整张完成后发');
  const q2 = await qr(K2);
  ok(q2.status !== 'done', '2-8 客户查这次提交：不是「已办成」（' + (q2.status || '无') + '）');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  ok(r.ok && whole(K2), '2-9 ★ 同编号再交：补齐成完整两车才回成功（' + say(r) + '，在办 ' + activeOf(K2).length + ' 车）——为什么：原来第一车命中就回「已办成」，只有一车');
  ok(carsOf(K2).length === 2, '2-10 同编号续写不重建已有的车（库里这张共 ' + carsOf(K2).length + ' 条）——为什么：续写只补缺的');
  ok(await reservedPcs() === 20, '2-11 占用恰 20 件（不是 10、不是 30）——为什么：不重复占用');
  const c2 = codeOf(K2);
  ok(rec(K2).done === true && oneRound(c2), '2-12 完成点落了；通知每人恰一条（' + JSON.stringify(perRecipient(c2)) + '）');
  ok(!!mst(K2) && mst(K2).state === 'accepted' && mst(K2).noticeDone === true && applyingOf(K2).length === 0 && await keeperSees(K2) === 2, '2-12b（5bm 新）续写补齐后主记录才 accepted、车全转在办、库管看得到两车——为什么：审核 09-26 定乙案的完成点');
  ok((await qr(K2)).status === 'done' && whole(K2), '2-13 客户查这次提交：已办成，且库里确是完整两车——为什么：「已办成」只能在整张齐了以后出现');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K2 }, APP()));
  ok(r.ok && carsOf(K2).length === 2 && oneRound(c2), '2-14 第三次同编号：回放，不再动库、不再通知');

  console.log('\n③ 第二车失败后可用被别的申请用掉 → 整单撤销');
  seed();
  const K3 = RID('cancel'), K3y = RID('cancel-y');
  F.car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K3 }, APP()));
  ok(F.car2Fired === 1, '3-0（前提）第二车失败了');
  const ry = await call('o-g', { action: 'submitCustStock', reqId: K3y, direction: 'out', truck: '晋测A0009', driver: '司机9', driverPhone: '13800000009', rows: [{ spec: SPEC, pieces: 22, weight: Number((22 * PT).toFixed(3)) }] });
  ok(ry.ok, '3-1（前提）另一张 22 件的出库办成了（' + say(ry) + '）');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K3 }, APP()));
  ok(!r.ok && !r.unknown && !r.pending && /可用/.test(r.msg || ''), '3-2 ★ 原编号再交：明确「没提交上」，话里说可用不足（' + say(r) + '）——为什么：续写前重核整张，不够就整单撤，不能回成功');
  ok(activeOf(K3).length === 0, '3-3 ★ 这张一车都不在办（在办 ' + activeOf(K3).length + '）——为什么：整单撤销，不留孤车');
  ok(carsOf(K3).length >= 1 && carsOf(K3).every(j => j.status === 'canceled') && !!mst(K3) && mst(K3).state === 'voided', '3-3b ★（5bm 新）已写的车全 canceled、主记录 voided（' + carsOf(K3).map(j => j.status).join(',') + ' / ' + (mst(K3) ? mst(K3).state : '无') + '）——为什么：没有残留 applying，客户不会一直看到「没提交完」');
  ok(await reservedPcs() === 22, '3-4 ★ 占用只剩另一张的 22 件（' + (await reservedPcs()) + '）——为什么：撤掉的释放占用');
  ok(noticesOf(codeOf(K3)).length === 0, '3-5 撤掉的这张没发过通知');
  const q3 = await qr(K3);
  ok(q3.status === 'rejected', '3-6 客户查这次提交：没办成（' + (q3.status || '无') + '）——为什么：结果明确，客户知道要重交');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K3 }, APP()));
  ok(!r.ok && activeOf(K3).length === 0, '3-7 再交同编号：回同一个拒绝，不复活（' + say(r) + '）');

  console.log('\n④ 全部车写完、通知前被杀（完成点落前）');
  seed();
  const K4 = RID('before-notice');
  F.hangSend = 1;
  const hung = new Promise(res => { F.hangHit = res; });
  as('o-g'); api.main(Object.assign({ action: 'submitCustStock', reqId: K4 }, APP()));   // 不 await：这次卡死在第一条通知上
  const reached = await Promise.race([hung.then(() => true), new Promise(res => setTimeout(() => res(false), 1500))]);
  ok(reached, '4-0（前提）确实卡在通知这一步——防空过');
  ok(sent.length === 0 && rec(K4).done !== true, '4-1 卡住时：一条通知没发、完成点没落（code=' + rec(K4).code + '）');
  skew = 61000;   // 那次已经死了：过 60 秒
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K4 }, APP()));
  const c4 = codeOf(K4);
  ok(r.ok && whole(K4) && carsOf(K4).length === 2, '4-2 同编号再交：成功，仍两车不多建（' + say(r) + '）');
  ok(oneRound(c4), '4-3 ★ 通知补发了、每人恰一条（' + JSON.stringify(perRecipient(c4)) + '）——为什么：不漏发；原来重跑命中已建的车直接回，通知永远丢了');
  ok(rec(K4).done === true && await reservedPcs() === 20, '4-4 完成点落了；占用 20 件');

  console.log('\n⑤ 通知后失败（完成点落前）');
  seed();
  const K5 = RID('after-notice');
  S.__crashAfterWrite = { action: 'submitCustStock' };
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K5 }, APP()));
  S.__crashAfterWrite = null;
  const c5 = codeOf(K5);
  ok(!r.ok && r.unknown && whole(K5) && oneRound(c5) && rec(K5).done !== true, '5-1（前提）车齐、通知已发、完成点没落 → 结果未明（' + say(r) + '）');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K5 }, APP()));
  ok(r.ok && carsOf(K5).length === 2 && oneRound(c5), '5-2 同编号再交：成功、不多建、不重发通知（' + JSON.stringify(perRecipient(c5)) + '）——为什么：不重发');
  ok(rec(K5).done === true && (await qr(K5)).status === 'done' && await reservedPcs() === 20, '5-3 完成点落了；客户查到已办成；占用 20 件');

  console.log('\n⑥ 通知后失败（完成点落后）');
  seed();
  const K6 = RID('after-done');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K6 }, APP()));
  const c6 = codeOf(K6);
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K6 }, APP()));   // 回包丢了，前端同编号再来
  ok(r.ok && (r.data.applyCode === c6 || r.data.code === c6) && carsOf(K6).length === 2 && oneRound(c6), '6-1 回包丢了再来：回原申请号、不多建、不重发（' + say(r) + '）');
  seed();
  const K6b = RID('after-done-b');
  F.okFail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K6b }, APP()));
  const c6b = codeOf(K6b);
  ok(F.okFired === 1 && rec(K6b).done === true && rec(K6b).code === 'pending', '6-2（前提）完成点已落、结果那一下没落上（code=' + rec(K6b).code + '）');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K6b }, APP()));
  ok(!r.ok && r.pending && carsOf(K6b).length === 2, '6-3 60 秒内再来：正在处理，不重办（' + say(r) + '）');
  skew = 61000;
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K6b }, APP()));
  const no6 = r.ok ? String((r.data && (r.data.applyCode || r.data.code)) || '') : '';
  ok(r.ok && carsOf(K6b).length === 2 && oneRound(c6b), '6-4 过 60 秒再来：按完成点回成功，不多建、不重发（' + say(r) + '）');
  ok(!!c6b && no6 === c6b && Number(r.data.cars || 0) === 2, '6-5 补回的成功回整张申请号和车数（' + (no6 || '无；orig.no=' + ((r.data && r.data.orig && r.data.orig.no) || '')) + '）——为什么：结果句「哪一张」是整张，不是其中一车的按车单号');

  console.log('\n⑦ 同编号并发两次');
  seed();
  const K7 = RID('conc');
  const [ra, rb] = await Promise.all([call('o-g', Object.assign({ action: 'submitCustStock', reqId: K7 }, APP())), call('o-g', Object.assign({ action: 'submitCustStock', reqId: K7 }, APP()))]);
  const c7 = codeOf(K7);
  ok(carsOf(K7).length === 2 && whole(K7) && oneRound(c7) && [ra, rb].filter(x => x.ok).length >= 1 && [ra, rb].every(x => x.ok || x.pending), '7-1 只一张两车、通知一轮；另一个回成功或正在处理（' + say(ra) + ' / ' + say(rb) + '）');
  ok(!S.counters.some(c => c.kind === 'csLock'), '7-2 锁都放了');

  console.log('\n⑧ 换编号、同内容');
  seed();
  const K8 = RID('same-1'), K8b = RID('same-2');
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K8 }, APP()));
  const c8 = codeOf(K8);
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K8b }, APP()));
  ok(!r.ok && carsOf(K8b).length === 0 && activeAll().length === 2 && oneRound(c8), '8-1 办成后换编号同内容：拒，不重建、不多通知（' + say(r) + '）——为什么：车在办规则挡住');
  seed();
  const K8c = RID('same-3'), K8d = RID('same-4');
  F.car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K8c }, APP()));
  const rn = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K8d }, APP()));   // 页面重开，换了编号
  const ro = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K8c }, APP()));   // 旧编号迟到的再交
  const act = activeAll();
  const byTruck = t => act.filter(j => j.truck === t).length;
  const owners = Array.from(new Set(act.map(j => j.reqId)));
  ok(act.length === 2 && byTruck('晋测A0001') === 1 && byTruck('晋测A0002') === 1 && owners.length === 1, '8-2 ★ 第二车失败后换编号重交、旧编号又来：最后恰一张两车在办，每辆车只一条（新 ' + say(rn) + ' / 旧 ' + say(ro) + '，在办 ' + act.length + '）——为什么：不重复占车、不留半张');
  const win = owners[0];
  const cw = act[0] ? act[0].applyCode : '';
  ok(!!win && rec(win).done === true && [rn, ro].filter(x => x.ok).length === 1 && oneRound(cw), '8-3 办成的那个编号落了完成点、只有它回成功、通知一轮');
  ok(await reservedPcs() === 20, '8-4 占用恰 20 件');
  ok(applyingAll().length === 0 && carsOf(K8c).length >= 1 && carsOf(K8c).every(j => j.status === 'canceled') && !!mst(K8c) && mst(K8c).state === 'voided', '8-5（5bm 新）旧编号那张整张撤掉：车全 canceled、主记录 voided、库里没有 applying 残车（旧车 ' + carsOf(K8c).map(j => j.status).join(',') + '）');

  console.log('\n⑨ 客户在卡片上「整张撤回」（审核 09-26 定）');
  seed();
  const K9 = RID('withdraw');
  F.car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K9 }, APP()));
  const c9 = codeOf(K9);
  ok(F.car2Fired === 1 && applyingOf(K9).length === 1 && !!c9, '9-0（前提）第二车失败、第一车 applying、拿得到申请号（' + (c9 || '无') + '）——防空过');
  r = await call('o-h', { action: 'withdrawCustApply', applyCode: c9 });
  const r9k = await call('o-k', { action: 'withdrawCustApply', applyCode: c9 });
  ok(!r.ok && !r9k.ok && applyingOf(K9).length === 1 && mst(K9) && mst(K9).state === 'writing', '9-1 别的公司客户、库管都撤不了，原样不动（' + say(r) + ' / ' + say(r9k) + '）——为什么：隔离 1.4，只有本公司客户能撤');
  r = await call('o-g', { action: 'withdrawCustApply', applyCode: c9 });
  ok(r.ok, '9-2 本公司客户整张撤回成功（' + say(r) + '）');
  ok(activeOf(K9).length === 0 && applyingOf(K9).length === 0 && carsOf(K9).length === 1 && carsOf(K9).every(j => j.status === 'canceled') && mst(K9) && mst(K9).state === 'voided', '9-3 ★ 撤完无残车：车全 canceled、主记录 voided');
  ok(await reservedPcs() === 0 && sent.length === 0, '9-4 无占用、没发通知');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K9 }, APP()));
  ok(!r.ok && activeOf(K9).length === 0 && (await qr(K9)).status !== 'done', '9-5 同编号再交不复活，客户查到的不是已办成（' + say(r) + '）');
  r = await call('o-g', { action: 'resumeCustApply', applyCode: c9 });
  ok(!r.ok && activeOf(K9).length === 0, '9-6 撤回后再点「接着提交」也不复活（' + say(r) + '）');

  console.log('\n⑩ 客户在卡片上「接着提交」（审核 09-26 定）');
  seed();
  const K10 = RID('resume');
  F.car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K10 }, APP()));
  const c10 = codeOf(K10);
  ok(F.car2Fired === 1 && applyingOf(K10).length === 1 && !!c10, '10-0（前提）第二车失败、第一车 applying');
  r = await call('o-h', { action: 'resumeCustApply', applyCode: c10 });
  ok(!r.ok && applyingOf(K10).length === 1 && activeOf(K10).length === 0, '10-1 别的公司客户点不动（' + say(r) + '）');
  r = await call('o-g', { action: 'resumeCustApply', applyCode: c10 });
  ok(r.ok && whole(K10) && carsOf(K10).length === 2 && applyingOf(K10).length === 0, '10-2 ★ 本人「接着提交」：补齐两车、不重建第一车、没有 applying 残留（' + say(r) + '）——为什么：前端重开页面后手里没有原编号，服务端按主记录续写');
  ok(rec(K10).done === true && mst(K10) && mst(K10).state === 'accepted' && oneRound(c10) && await reservedPcs() === 20, '10-3 完成点落在原编号上、主记录 accepted、通知一轮、占 20 件');

  console.log('\n⑪ 运维核实页「整张撤回」（审核 09-26 定：撤完再判「没办」）');
  seed();
  const K11 = RID('ops-withdraw');
  F.car2Fail = 1;
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K11 }, APP()));
  r = await call('o-g', { action: 'reqVerifyOpen', id: K11 });
  ok(F.car2Fired === 1 && r.ok && rec(K11).code === 'verify', '11-0（前提）半张转了运维核实（' + say(r) + '，code=' + rec(K11).code + '）');
  let lv = await call('o-a', { action: 'qReqVerify' });
  let it = lv.ok ? (lv.data.list || [])[0] : null;
  ok(!!it && it.trace && it.trace.state === 'partial' && it.canVoid === false, '11-1（前提）核实页看到这件是半张，不给「没办」（' + (it ? it.trace.state + ' canVoid=' + it.canVoid : '无件') + '）');
  ok(!!it && it.canWithdraw === true, '11-2 这件多一个「整张撤回」（canWithdraw=' + (it ? it.canWithdraw : '无件') + '）');
  r = await call('o-a', { action: 'reqVerifyDecide', caseId: it ? it._id : '', verdict: 'void', why: '半张' });
  ok(!r.ok && applyingOf(K11).length === 1, '11-3（前提，50b 原规则）撤回前判「没办」被拒（' + say(r) + '）');
  const r11g = await call('o-g', { action: 'reqVerifyWithdraw', caseId: it ? it._id : '', why: '半张' });
  const r11k = await call('o-k', { action: 'reqVerifyWithdraw', caseId: it ? it._id : '', why: '半张' });
  ok(!r11g.ok && !r11k.ok && applyingOf(K11).length === 1, '11-4 客户、库管调不了运维的「整张撤回」（' + say(r11g) + ' / ' + say(r11k) + '）');
  r = await call('o-a', { action: 'reqVerifyWithdraw', caseId: it ? it._id : '', why: '半张，客户确认不要了' });
  ok(r.ok && carsOf(K11).length === 1 && carsOf(K11).every(j => j.status === 'canceled') && mst(K11) && mst(K11).state === 'voided' && rec(K11).code === 'verify', '11-5 ★ 运维整张撤回：车全 canceled、主记录 voided，件还开着等判（' + say(r) + '）');
  lv = await call('o-a', { action: 'qReqVerify' });
  it = lv.ok ? (lv.data.list || [])[0] : null;
  ok(!!it && it.canVoid === true && it.trace && it.trace.state === 'none', '11-6 撤完痕迹不算半张，给「没办」（' + (it ? it.trace.state : '无件') + '）');
  r = await call('o-a', { action: 'reqVerifyDecide', caseId: it ? it._id : '', verdict: 'void', why: '已整张撤回' });
  ok(r.ok && rec(K11).code === 'void' && (await qr(K11)).status === 'rejected' && await reservedPcs() === 0 && applyingAll().length === 0, '11-7 判「没办」成功；客户查到没办成；无占用、无残车（' + say(r) + '）');

  console.log('\n⑫ 多车没带编号 / 主记录集合没建（审核 09-26 定）');
  seed();
  // 2026-09-26 代码落地：lab/load.js 对 REQ_MUST 动作没写 reqId 键就自动补一个（50d），草稿原样调测不到「没带编号」——显式写 reqId: undefined（load.js 认这个写法、不代补）。断言一字没动，已报审核
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: undefined }, APP()));
  ok(!r.ok && /编号/.test(r.msg || '') && S.customer_stock_jobs.length === 0 && sent.length === 0, '12-1 多车没带编号：拒、话里说缺编号、一车不写（' + say(r) + '）');
  seed();
  S.__missing = ['cust_stock_applies'];
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: RID('missing') }, APP()));
  ok(!r.ok && /暂时办不了/.test(r.msg || '') && S.customer_stock_jobs.length === 0, '12-2 主记录集合没建：多车失败关闭、回「暂时办不了」、一车不写（' + say(r) + '）');
  r = await call('o-g', { action: 'submitCustStock', reqId: RID('missing-1car'), direction: 'out', truck: '晋测A0009', driver: '司机9', driverPhone: '13800000009', rows: [{ spec: SPEC, pieces: 5, weight: Number((5 * PT).toFixed(3)) }] });
  ok(r.ok, '12-3 单车提交不受影响（' + say(r) + '）');
  S.__missing = [];

  console.log('\n⑬ 多车预分配扣前车已分的量');
  seed();
  S.customer_stock_ledger = [
    { _id: 'L321-13a', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SPEC, pieces: 15, weight: Number((15 * PT).toFixed(3)), batch: 'KH-RK-20260901-001-1', date: '2026-09-01' },
    { _id: 'L321-13b', companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: SPEC, pieces: 25, weight: Number((25 * PT).toFixed(3)), batch: 'KH-RK-20260902-001-1', date: '2026-09-02' }];
  const K13 = RID('alloc');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K13 }, APP()));
  const b1 = activeOf(K13).reduce((a, j) => a + (j.alloc || []).filter(x => x.batch === 'KH-RK-20260901-001-1').reduce((s2, x) => s2 + Number(x.pieces || 0), 0), 0);
  ok(r.ok && whole(K13) && activeOf(K13).every(j => (j.alloc || []).length >= 1), '13-0（前提）两车办成、每车都有预分配');
  ok(b1 === 15, '13-1 ★ 头一批 15 件，两车合计只分 15 件（分了 ' + b1 + '）——为什么：第二车要扣第一车已分的量，不然一批被分两遍');

  console.log('\n⑭ 通知每人结果不吞');
  seed();
  const K14 = RID('notice-fail');
  F.failSendTo = 'o-k';
  S.__crashAfterWrite = { action: 'submitCustStock' };
  await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K14 }, APP()));
  S.__crashAfterWrite = null;
  const m14 = mst(K14) || {};
  ok(F.failSendFired === 1, '14-0（前提）发给库管那条确实失败了一次');
  ok((m14.noticeFail || []).indexOf('o-k') >= 0 && (m14.noticeTo || []).indexOf('o-k') < 0 && (m14.noticeTo || []).length >= 1 && m14.noticeDone === true, '14-1 ★ 主记录分得清谁发成、谁没发成（成 ' + JSON.stringify(m14.noticeTo || null) + ' / 败 ' + JSON.stringify(m14.noticeFail || null) + '）——为什么：sendApproveNotice 要回每人的结果');
  const before14 = noticesOf(codeOf(K14)).length;
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K14 }, APP()));
  ok(r.ok && rec(K14).done === true && noticesOf(codeOf(K14)).length === before14 && F.failSendFired === 1, '14-2 同编号再交：落完成点，发成的不重发、发败的不重试（' + say(r) + '）');

  console.log('\n⑮ 通知系统错（不是拒收）：整张照样受理，下一次只补没发成的人（审核 09-26 定，5bq）');
  seed();
  const K15 = RID('notice-syserr');
  F.errSendTo = 'o-a'; F.errSendLeft = 1;   // 出库收件人是库管 o-k 和运维 o-a；运维那条系统错一次
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K15 }, APP()));
  const c15 = codeOf(K15);
  ok(F.errSendFired === 1 && (perRecipient(c15)['o-k'] || 0) === 1 && !perRecipient(c15)['o-a'], '15-0（前提）运维那条通知确实系统错了一次、库管那条发成了（' + JSON.stringify(perRecipient(c15)) + '）——防空过');
  ok(!!mst(K15) && mst(K15).state === 'accepted' && whole(K15) && applyingOf(K15).length === 0 && await reservedPcs() === 20 && (r.ok || r.unknown || r.pending),
    '15-1 ★ 通知失败不挡受理：主记录 accepted、两车在办、占 20 件，回话不是「没提交上」（' + say(r) + ' / 主记录 ' + (mst(K15) ? mst(K15).state : '无') + '）——为什么：审核 09-26 定，通知是事后动作，发不出不能挡整张受理');
  const g15 = await guestSees(K15);
  ok(await keeperSees(K15) === 2 && !!g15 && g15.length === 2 && g15.every(j => j.status !== 'applying'), '15-2 库管看得到两车；客户看到的两车不是「没提交完」——为什么：已受理就是已受理');
  ok(!!mst(K15) && (mst(K15).noticeTo || []).indexOf('o-k') >= 0 && (mst(K15).noticeTo || []).indexOf('o-a') < 0, '15-3 主记录只记了发成的库管，没记运维（成 ' + JSON.stringify(mst(K15) ? mst(K15).noticeTo || null : null) + '）——为什么：补发靠 noticeTo 认谁没发成');
  skew = 61000;
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K15 }, APP()));
  const m15 = perRecipient(c15);
  ok(r.ok && (m15['o-a'] || 0) === 1 && (m15['o-k'] || 0) === 1 && carsOf(K15).length === 2, '15-4 ★ 同编号再来：只补运维那一条，库管不重发，不多建（' + say(r) + ' ' + JSON.stringify(m15) + '）——为什么：补发不重复');
  ok(rec(K15).done === true && !!mst(K15) && mst(K15).noticeDone === true && ['o-k', 'o-a'].every(x => (mst(K15).noticeTo || []).indexOf(x) >= 0), '15-5 补完落完成点；主记录两人都记上、noticeDone');
  r = await call('o-g', Object.assign({ action: 'submitCustStock', reqId: K15 }, APP()));
  const m15b = perRecipient(c15);
  ok(r.ok && m15b['o-k'] === 1 && m15b['o-a'] === 1 && carsOf(K15).length === 2, '15-6 再来一次：只回放，谁都不再发（' + JSON.stringify(perRecipient(c15)) + '）');

  console.log('\n共 ' + n + ' 条断言，' + (n - bad) + ' 过 ' + bad + ' 红');
  console.log(bad ? '❌ d321 有 ' + bad + ' 处不对' : '✅ d321 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
