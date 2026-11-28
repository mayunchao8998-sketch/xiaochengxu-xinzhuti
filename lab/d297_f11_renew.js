// d297 · 返修 13（审核 5c-2、5d-13）：结果未明的出路——「查看这张单现在的状态」「再交一次」，全在共用层（utils/api.js、submitFlow、服务端 reqBegin）
// 服务端：再交一次 = 新编号 + renewOf 旧编号，先核旧的那次（办成了回原结果、写了一半仍结果未明、一点痕迹没有才按新编号办）
// 前端：点「再交一次」记「旧编号 → 新编号」，页面再用旧编号提交（submitFlow 留的、wxtask 自己留的都一样）自动换新编号、内容不动
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 20));
const RID = s => 'r' + require('crypto').createHash('sha1').update(String(s)).digest('hex').slice(0, 32);
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('boss', 'boss', { orgUnit: '公司领导' }), U('keeper', 'keeper'), U('admin', 'admin')];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.reqResults = [];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
  S.__crashAfterWrite = null; S.__throwOn = null;
}
const rec = k => S.reqResults.find(x => x._id === k) || {};
const nb = () => (S.millstock[0].fundBatches || []).length;
const FUND = { date: '2026-09-24', amount: 500000 };
(async () => {
  console.log('\n【d297】结果未明 → 查状态 → 再交一次');

  console.log('\n一 · 服务端：再交一次先核旧的那次');
  seed();
  const K1 = RID('renew-1'), K2 = RID('renew-2');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  as('o-boss'); let r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K1 }, FUND));
  S.__crashAfterWrite = null;
  ok(!r.ok && r.unknown && nb() === 2, '1-1 钱类写完崩：结果未明，库里已多 1 批');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K2, renewOf: K1 }, FUND));
  // 2026-09-25 返修 39：不办、只回话的新编号落一条别名（原来断言「K2 不留记录」正是审查员复现的根子）
  ok(!r.ok && r.unknown && nb() === 2 && rec(K2).code === 'alias' && rec(K2).aliasOf === K1, '★ 1-2 钱类同一份内容换新编号再交（旧的那次写了一半）：仍结果未明、不重复入账（仍 2 批）；新编号记成旧编号的别名');
  // 返修 39 审查员原复现：K2 回「结果未明」→ 再点一次再交一次，K3 renewOf K2
  const K2b = RID('renew-2b');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K2b, renewOf: K2 }, FUND));
  ok(!r.ok && r.unknown && nb() === 2 && rec(K2b).aliasOf === K1, '★ 39-1 连点两次「再交一次」（K3 renewOf K2，K2 是别名）：顺着链查到 K1，仍结果未明，预付只入一次（' + nb() + ' 批）');
  as('o-boss'); r = await api.main({ action: 'qReqResult', id: K2b });
  ok(r.ok && r.data.found && r.data.status === 'unknown', '39-2 查别名编号的结果：按根那条回（结果未明）');

  seed();
  const K3 = RID('renew-3'), K4 = RID('renew-4');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K3 }, FUND));
  ok(r.ok && nb() === 2, '1-3 先正常办成一次（2 批）');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K4, renewOf: K3 }, FUND));
  ok(r.ok && r.again && nb() === 2, '★ 1-4 旧的那次其实办成了：再交一次回原结果，不再办（仍 2 批）');

  seed();
  const K5 = RID('renew-5'), K6 = RID('renew-6');
  // 旧编号占了位、一点痕迹没留（请求到了但没写库就断了），超过 60 秒
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K5 }, FUND));
  const dg = rec(K5).digest; S.reqResults.length = 0; S.millstock[0].fundBatches.length = 1; ['reqId', 'lastReqId', 'doneReqId'].forEach(f => delete S.millstock[0][f]);
  S.reqResults.push({ _id: K5, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: dg, seenRev: null, code: 'pending', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000 });
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K5 }, FUND));
  ok(!r.ok && r.unknown && nb() === 1, '1-5 同一编号再点：结果未明（没有逐动作证明，不回「没有受理」）');
  // 2026-09-25 审核 5v 第 50 条（Codex 第九轮第 3 项）翻口径：旧的一点痕迹没有，再交一次和普通重试同一标准——addFundBatch 不在 REQ_VOID_OK，回结果未明，不自动 void 重办
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K6, renewOf: K5 }, FUND));
  ok(!r.ok && r.unknown && nb() === 1 && rec(K5).code === 'pending' && rec(K6).aliasOf === K5, '★ 1-6（50 翻）旧的一点痕迹没有：再交一次也回结果未明（不在 REQ_VOID_OK），不重办（仍 1 批），旧编号不记 void，新编号记别名');
  // 50 反证那条：旧请求的副作用（入了一批）在 lookup 扫不到的地方完成了——新编号不得再入账
  S.millstock[0].fundBatches.push({ id: 'FBlate', date: FUND.date, amount: FUND.amount });
  const K6n = RID('renew-6n');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K6n, renewOf: K5 }, FUND));
  ok(!r.ok && r.unknown && nb() === 2, '★ 50-1 旧请求的副作用在 lookup 没扫到的地方完成（已入 1 批、单上没编号痕迹）：新编号再交仍结果未明，不再入账（仍 2 批）');
  // 已经判过 void（没受理、没人接着办——如 REQ_VOID_OK 那条路判的）照旧能接着办：链、别名、抢占这几条仍要盯
  seed();
  S.reqResults.push({ _id: K5, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: dg, seenRev: null, code: 'void', msg: '没有受理，请重新提交', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K6, renewOf: K5 }, FUND));
  ok(r.ok && nb() === 2 && rec(K5).code === 'void' && rec(K5).renewedTo === K6, '1-6b 旧编号已判过 void：换新编号办成（2 批），旧编号 renewedTo 新编号');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K6, renewOf: K5 }, FUND));
  ok(r.ok && r.again && nb() === 2, '1-7 新编号再交（页面又点了一次）：回原结果，不重复入账');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K5 }, FUND));
  // 2026-09-25 D28（审核 5l，随返修 39 修）：旧编号 void 且已由新编号办成——回新编号那条的结果（原来回「没有受理」，引人再交）
  ok(r.ok && r.again && nb() === 2, '1-8 旧编号再来：不办，回新编号办成的结果（' + (r.msg || 'ok') + '）');
  const K6b = RID('renew-6b');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K6b, renewOf: K5 }, FUND));
  ok(r.ok && r.again && nb() === 2 && rec(K6b).aliasOf === K6, '★ 39-3 旧编号已 void 且有 renewedTo，又拿它 renewOf：按 renewedTo 那条回，不再放行（仍 2 批）');
  seed();
  const K9 = RID('renew-never'), K10 = RID('renew-10'), K11 = RID('renew-11');
  // 2026-09-25 审核 5v 第 50 条翻口径：旧编号服务端没见过，也不自动重办（原来补 void、按新编号办）
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K10, renewOf: K9 }, FUND));
  ok(!r.ok && r.unknown && nb() === 1 && !S.reqResults.some(x => x._id === K9) && rec(K10).aliasOf === K9, '39-4（50 翻）旧编号服务端没见过：结果未明，不办（仍 1 批），不补 void，新编号记别名');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K11, renewOf: K9 }, FUND));
  ok(!r.ok && r.unknown && nb() === 1, '★ 39-5（50 翻）又拿那个没见过的旧编号 renewOf：仍结果未明，不办');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: RID('renew-12'), renewOf: K10 }, FUND));
  ok(!r.ok && r.unknown && nb() === 1, '39-5b 顺着别名 K10 → K9 再交：仍结果未明');
  // 50：别名落不上也失败关闭——旧的那次其实办成了，新编号的别名写不进去：不回「办成」，回结果未明（不当链已安全）
  seed();
  const KA = RID('alias-a'), KB = RID('alias-b');
  as('o-boss'); await api.main(Object.assign({ action: 'addFundBatch', reqId: KA }, FUND));
  S.__failAdd = { reqResults: 'alias' };
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: KB, renewOf: KA }, FUND));
  S.__failAdd = null;
  ok(!r.ok && r.unknown && nb() === 2 && !S.reqResults.some(x => x._id === KB), '★ 50-2 别名落不上：回结果未明（不回办成），不重办（仍 2 批）');

  // 2026-09-25 返修 38（审核 5k）：上线前按不加盐算法记的老编号，30 天内再交按旧算法认
  seed();
  const KO = RID('old-fmt');
  const cr = require('crypto'), stj = v => Array.isArray(v) ? '[' + v.map(stj).join(',') + ']' : (v && typeof v === 'object' ? '{' + Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => JSON.stringify(k) + ':' + stj(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v));
  const oldDg = cr.createHash('sha256').update(stj(Object.assign({ action: 'addFundBatch' }, FUND))).digest('hex').slice(0, 40);
  S.millstock[0].fundBatches.push({ id: 'FBX', date: FUND.date, amount: FUND.amount });
  S.reqResults.push({ _id: KO, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: oldDg, seenRev: null, code: 'ok', data: { again: false }, at: new Date(Date.now() - 86400000), atMs: Date.now() - 86400000 });
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: KO }, FUND));
  ok(r.ok && r.again && nb() === 2, '★ 38-1 上线前的老编号（不加盐摘要）再交：认得是同一次，回放原结果，不「编号冲突」、不重复入账');
  S.reqResults[0].atMs = Date.now() - 31 * 86400000; S.reqResults[0].at = new Date(S.reqResults[0].atMs);
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: KO }, FUND));
  ok(!r.ok && nb() === 2, '38-2 超过 30 天的老编号不再兼容（' + r.msg + '）');
  S.reqResults[0].atMs = Date.now() - 86400000; S.reqResults[0].dv = 2;
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: KO }, FUND));
  ok(!r.ok && nb() === 2, '38-3 新格式记录（dv:2）不走旧算法');
  // 2026-09-25 5m D28：38 车牌那一半——老记录的对象里是车牌原文，也要认
  seed();
  const KT = RID('old-truck'), EV = { action: 'applyRetake', id: 'O-x', truck: '晋测·A0001', reason: '车尾糊了' };
  S.reqResults.push({ _id: KT, openid: 'o-boss', action: 'applyRetake', obj: 'O-x|晋测·A0001', digest: cr.createHash('sha256').update(stj(EV)).digest('hex').slice(0, 40), seenRev: null, code: 'rejected', msg: '老的那次的原话', at: new Date(Date.now() - 86400000), atMs: Date.now() - 86400000 });
  as('o-boss'); r = await api.main(Object.assign({ reqId: KT }, EV));
  ok(!r.ok && r.msg === '老的那次的原话', '38-4 老编号、对象里是车牌原文：认得是同一次，回放原话（' + r.msg + '）');

  // 2026-09-25 审核 5ad 50c（隔离审查员 iso_f11 B / F）：别人碰上一次读库出错落了别名，再交时顺着链回放——根不是本人就结果未明，不回放对方结果
  seed(); S.users.push(U('boss2', 'boss', { orgUnit: '公司领导' }));
  const V1 = RID('victim-1'), A2 = RID('attacker-2');
  as('o-boss'); await api.main(Object.assign({ action: 'addFundBatch', reqId: V1 }, FUND));
  S.__throwOn = { reqResults: 'database request timeout' };
  as('o-boss2'); await api.main(Object.assign({ action: 'addFundBatch', reqId: A2, renewOf: V1 }, { date: '2026-09-25', amount: 1 }));
  S.__throwOn = null;
  as('o-boss2'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: A2, renewOf: V1 }, { date: '2026-09-25', amount: 1 }));
  as('o-boss2'); const r2c = await api.main(Object.assign({ action: 'addFundBatch', reqId: A2 }, { date: '2026-09-25', amount: 1 }));
  ok(rec(A2).aliasOf === V1 && !r2c.ok && r2c.unknown && !/fundLimit|batch|FB/.test(JSON.stringify(r2c)) && nb() === 2, '★ 50c 别人的编号挂成别名后再交：根不是本人 → 结果未明，不回放对方结果、不入账（' + JSON.stringify(r2c).slice(0, 80) + '）');
  ok((S.oplogs || []).some(l => l.kind === 'reqAudit' && /别名链的根不是本人/.test(l.why || '')), '50c 记一条审计');

  // 2026-09-25 审核 5v 第 50 条：集合不存在时钱类必须拒；完成标记命中 0 条不算完成
  seed(); S.__missing = ['reqResults']; delete S.reqResults;
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: RID('miss-1') }, FUND));
  S.__missing = []; S.reqResults = [];
  ok(!r.ok && nb() === 1, '★ 50-3 reqResults 集合不存在：addFundBatch 拒，不入账（仍 1 批）（' + r.msg + '）');
  seed(); S.__zeroDone = true;
  const KZ = RID('zero-done');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: KZ }, FUND));
  S.__zeroDone = false;
  ok(!r.ok && r.unknown && rec(KZ).done !== true && rec(KZ).code === 'error', '★ 50-4 写完成标记命中 0 条：不算完成（不落 done，回结果未明）（' + (r.msg || 'ok') + ' / ' + rec(KZ).code + '）');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: KZ }, FUND));
  ok(!r.ok && r.unknown && nb() === 2, '50-5 同编号再来：结果未明（写了一半），不重办（仍 2 批）');

  // 2026-09-25 返修 44（审核 5l 第三轮）：第 39 条剩的三条分支
  console.log('\n一之二 · 第 39 条剩下的分支（返修 44）');
  seed();
  const L1 = RID('b44-1'), L2 = RID('b44-2'), L3 = RID('b44-3');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  as('o-boss'); await api.main(Object.assign({ action: 'addFundBatch', reqId: L1 }, FUND));
  S.__crashAfterWrite = null;
  S.__throwOn = { reqResults: 'database request timeout' };
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: L2, renewOf: L1 }, FUND));
  S.__throwOn = null;
  ok(!r.ok && r.unknown && rec(L2).code === 'alias' && rec(L2).aliasOf === L1, '44-1a 查链出错：结果未明，新编号也落了别名');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: L3, renewOf: L2 }, FUND));
  ok(!r.ok && nb() === 2, '★ 44-1 读出错以后接着再交一次：仍只入一次（' + nb() + ' 批）');
  seed();
  const M1 = RID('b44-m1'), M2 = RID('b44-m2'), M3 = RID('b44-m3'), M4 = RID('b44-m4');
  as('o-boss'); await api.main(Object.assign({ action: 'addFundBatch', reqId: M1 }, FUND));
  const dgM = rec(M1).digest; S.reqResults.length = 0; S.millstock[0].fundBatches.length = 1; ['reqId', 'lastReqId', 'doneReqId'].forEach(f => delete S.millstock[0][f]);
  // 2026-09-25 审核 5v 第 50 条：pending 无痕迹不再放行，抢占这条改用已判 void 的旧编号来盯
  S.reqResults.push({ _id: M1, openid: 'o-boss', action: 'addFundBatch', obj: '', digest: dgM, seenRev: null, code: 'void', msg: '没有受理，请重新提交', at: new Date(Date.now() - 61000), atMs: Date.now() - 61000, dv: 2 });
  as('o-boss'); const [ra, rb] = await Promise.all([api.main(Object.assign({ action: 'addFundBatch', reqId: M2, renewOf: M1 }, FUND)), api.main(Object.assign({ action: 'addFundBatch', reqId: M3, renewOf: M1 }, FUND))]);
  const loser = ra.ok ? M3 : M2;
  ok([ra, rb].filter(x => x.ok).length === 1 && nb() === 2 && rec(loser).code === 'alias', '44-2a 两个同时 renewOf 同一个旧编号：只办成一个，抢输的落了别名（' + [ra, rb].map(x => x.ok ? 'ok' : x.msg).join(' / ') + '）');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: M4, renewOf: loser }, FUND));
  ok(r.ok && r.again && nb() === 2, '★ 44-2 抢输以后接着再交一次：回办成那次的结果，仍只入一次（' + nb() + ' 批）');

  seed();
  const K7 = RID('renew-7'), K8 = RID('renew-8');
  S.__crashAfterWrite = { action: 'addFundBatch' };
  as('o-boss'); await api.main(Object.assign({ action: 'addFundBatch', reqId: K7 }, FUND));
  S.__crashAfterWrite = null;
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K8, renewOf: K7 }, FUND, { amount: 600000 }));
  ok(!r.ok && /冲突/.test(r.msg) && nb() === 2, '1-9 反证：再交一次内容变了（换了金额）→ 编号冲突，不办');
  as('o-keeper'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: RID('renew-9'), renewOf: K7 }, FUND));
  ok(!r.ok && nb() === 2, '1-10 反证：别人拿我的旧编号当 renewOf → 不办');

  console.log('\n二 · 前端共用层：结果未明两条出路，再交一次换新编号、内容不动');
  const sent = [];
  let mode = 'fail';
  let sheet = null, modals = [];
  global.wx = Object.assign(global.wx || {}, {
    cloud: { init() {}, callFunction: async (o) => {
      const d = o.data || {};
      sent.push(JSON.parse(JSON.stringify(d)));
      if (d.action === 'qReqResult') return { result: { ok: true, data: { found: false } } };
      if (mode === 'fail') throw Object.assign(new Error('cloud.callFunction:fail network'), { errCode: -1 });
      return { result: { ok: true, data: { _id: 'FB9' } } };
    } },
    getRandomValues: o => o.success({ randomValues: require('crypto').randomBytes(o.length) }),
    showActionSheet: o => { sheet = o; }, showModal: o => { modals.push(o); }, showToast() {}, showLoading() {}, hideLoading() {},
    getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, getAccountInfoSync: () => ({ miniProgram: { appId: 'x' } })
  });
  global.getApp = global.getApp || (() => ({ globalData: {} }));
  const MP = path.join(__dirname, '..', 'miniprogram');
  Object.keys(require.cache).forEach(k => { if (k.indexOf(path.join(MP, 'utils')) === 0) delete require.cache[k]; });
  const A = require(path.join(MP, 'utils', 'api.js'));
  const { submitFlow } = require(path.join(MP, 'utils', 'submitFlow.js'));
  let e1 = null;
  await submitFlow('addFundBatch', FUND).catch(e => { e1 = e; });
  const first = sent.filter(x => x.action === 'addFundBatch').pop() || {};
  ok(e1 && e1.unknown && first.reqId, '2-1 断网：结果未明（err.unknown），带着编号');
  A.alert('提交失败', e1);
  // 2026-09-25 审核 5ak 50b：原两条保留，加第三条「转运维核实」（规格 §1.1）
  ok(sheet && sheet.itemList.join('/') === '查看这张单现在的状态/再交一次/转运维核实', '2-2 结果未明弹出路：「查看这张单现在的状态」「再交一次」（50b 起第三条「转运维核实」）（' + (sheet && sheet.itemList.join('/')) + '）');
  sheet.success({ tapIndex: 0 }); await flush(); await flush();
  ok(sent.some(x => x.action === 'qReqResult' && x.id === first.reqId) && sheet, '2-3 查状态：拿原编号去查；查不到再给两条出路');
  // 2026-09-25 返修 33（审核 5k，更正 5j 第 2 条）：点「再交一次」共用层当场重发，结果照三态弹出来
  mode = 'ok'; modals = [];
  const n0 = sent.filter(x => x.action === 'addFundBatch').length;
  sheet.success({ tapIndex: 1 }); await flush(); await flush();
  const second = sent.filter(x => x.action === 'addFundBatch').pop() || {};
  ok(sent.filter(x => x.action === 'addFundBatch').length === n0 + 1 && second.reqId && second.reqId !== first.reqId && second.renewOf === first.reqId && second.amount === FUND.amount && second.date === FUND.date && modals.some(m => m.title === '已提交上'),
    '★ 2-4 点「再交一次」：当场发出新编号 + renewOf 旧编号，内容一字不动，弹「已提交上」');
  const d2 = await submitFlow('addFundBatch', FUND).catch(e => e);
  const third = sent.filter(x => x.action === 'addFundBatch').pop() || {};
  ok(d2 && !d2.message && third.reqId === second.reqId && third.renewOf === first.reqId, '2-4b 页面之后再点原来的提交：还是那个新编号（服务端只回放结果、不重复办）');

  // wxtask 冻结页：自己留着 _reqId、用 api.submit 发、结果未明传标题字串——共用层同样接住
  sent.length = 0; mode = 'fail'; sheet = null;
  const OLD = RID('wx-old');
  const s1 = await A.submit('uploadWenxiBill', { reqId: OLD, id: 'cs_1', bill: ['b'] });
  ok(s1.unknown, '2-5 闻喜库上传结果未明（api.submit 回 unknown）');
  A.alert('还没确认是否提交上', '');
  ok(sheet && sheet.itemList[1] === '再交一次', '2-6 wxtask 传的是标题字串，共用层照样给两条出路');
  mode = 'ok'; modals = [];
  sheet.success({ tapIndex: 1 }); await flush(); await flush();
  const w2 = sent.filter(x => x.action === 'uploadWenxiBill').pop() || {};
  ok(w2.reqId && w2.reqId !== OLD && w2.renewOf === OLD && JSON.stringify(w2.bill) === '["b"]' && modals.some(m => m.title === '已提交上'), '★ 2-7 wxtask 点「再交一次」：共用层当场换新编号发出去、带 renewOf，照片不动（页面一字不改）');
  mode = 'fail'; sheet = null; modals = [];
  const OLD2 = RID('wx-old2');
  await A.submit('uploadWenxiBill', { reqId: OLD2, id: 'cs_2', bill: ['c'] });
  A.alert('还没确认是否提交上', ''); sheet.success({ tapIndex: 1 }); await flush(); await flush();
  const w2b = sent.filter(x => x.action === 'uploadWenxiBill').pop() || {};
  ok(w2b.renewOf === OLD2 && sheet && sheet.itemList[1] === '再交一次', '2-7c 重发又没回音：还是「还没确认是否提交上」两条出路（不说成失败）');
  mode = 'ok';
  await A.submit('uploadWenxiBill', { reqId: OLD, id: 'cs_1', bill: ['b'] });
  const w3 = sent.filter(x => x.action === 'uploadWenxiBill').pop() || {};
  ok(w3.reqId === w2.reqId && w3.renewOf === OLD, '2-7b 同一页再用旧编号点一次：还是那个新编号（不会每点一次换一个，服务端按新编号回原结果）');
  // 2026-09-25 返修 44：链上第二次「再交一次」，renewOf 带本地链的根（最早那个编号），不是上一环
  mode = 'fail'; sheet = null;
  const OLD3 = RID('wx-old3');
  await A.submit('uploadWenxiBill', { reqId: OLD3, id: 'cs_3', bill: ['d'] });
  A.alert('还没确认是否提交上', ''); sheet.success({ tapIndex: 1 }); await flush(); await flush();
  const n1 = sent.filter(x => x.action === 'uploadWenxiBill').pop() || {};
  sheet.success({ tapIndex: 1 }); await flush(); await flush();   // 重发又没回音：共用层自己弹的是新编号那张两条出路，再点一次
  const n2 = sent.filter(x => x.action === 'uploadWenxiBill').pop() || {};
  ok(n1.renewOf === OLD3 && n2.reqId !== n1.reqId && n2.renewOf === OLD3, '★ 44-3 连着两次再交一次：第二次 renewOf 还是链的根（' + String(n2.renewOf).slice(0, 8) + '）');
  mode = 'ok';
  const WX = fs.readFileSync(path.join(MP, 'pages/wxtask/index.js'), 'utf8');
  ok(/submitReq\('uploadWenxiBill'/.test(WX) && /alert\('还没确认是否提交上', ''\)/.test(WX), '2-8 wxtask 走的正是这两处共用层入口（api.submit、api.alert）');

  console.log(bad ? '\n❌ d297 有 ' + bad + ' 处不对' : '\n✅ d297 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
