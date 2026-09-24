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
  ok(!r.ok && r.unknown && nb() === 2 && !S.reqResults.some(x => x._id === K2), '★ 1-2 钱类同一份内容换新编号再交（旧的那次写了一半）：仍结果未明、不重复入账（仍 2 批）');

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
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K6, renewOf: K5 }, FUND));
  ok(r.ok && nb() === 2 && rec(K5).code === 'void' && rec(K5).renewedTo === K6, '★ 1-6 旧的一点痕迹没有：换新编号办成（2 批），旧编号记 void、renewedTo 新编号');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K6, renewOf: K5 }, FUND));
  ok(r.ok && r.again && nb() === 2, '1-7 新编号再交（页面又点了一次）：回原结果，不重复入账');
  as('o-boss'); r = await api.main(Object.assign({ action: 'addFundBatch', reqId: K5 }, FUND));
  ok(!r.ok && nb() === 2, '1-8 旧编号再来：不办（' + r.msg + '）');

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
  ok(sheet && sheet.itemList.join('/') === '查看这张单现在的状态/再交一次', '2-2 结果未明弹两条出路：「查看这张单现在的状态」「再交一次」（' + (sheet && sheet.itemList.join('/')) + '）');
  sheet.success({ tapIndex: 0 }); await flush(); await flush();
  ok(sent.some(x => x.action === 'qReqResult' && x.id === first.reqId) && sheet, '2-3 查状态：拿原编号去查；查不到再给两条出路');
  sheet.success({ tapIndex: 1 }); await flush();
  mode = 'ok';
  const d2 = await submitFlow('addFundBatch', FUND).catch(e => e);
  const second = sent.filter(x => x.action === 'addFundBatch').pop() || {};
  ok(d2 && !d2.message && second.reqId && second.reqId !== first.reqId && second.renewOf === first.reqId && second.amount === FUND.amount && second.date === FUND.date,
    '★ 2-4 点「再交一次」后页面照原样再点：发出去的是新编号 + renewOf 旧编号，内容一字不动');

  // wxtask 冻结页：自己留着 _reqId、用 api.submit 发、结果未明传标题字串——共用层同样接住
  sent.length = 0; mode = 'fail'; sheet = null;
  const OLD = RID('wx-old');
  const s1 = await A.submit('uploadWenxiBill', { reqId: OLD, id: 'cs_1', bill: ['b'] });
  ok(s1.unknown, '2-5 闻喜库上传结果未明（api.submit 回 unknown）');
  A.alert('还没确认是否提交上', '');
  ok(sheet && sheet.itemList[1] === '再交一次', '2-6 wxtask 传的是标题字串，共用层照样给两条出路');
  sheet.success({ tapIndex: 1 }); await flush();
  mode = 'ok';
  await A.submit('uploadWenxiBill', { reqId: OLD, id: 'cs_1', bill: ['b'] });
  const w2 = sent.filter(x => x.action === 'uploadWenxiBill').pop() || {};
  ok(w2.reqId && w2.reqId !== OLD && w2.renewOf === OLD && JSON.stringify(w2.bill) === '["b"]', '★ 2-7 wxtask 再用旧编号提交：共用层换成新编号发出去、带 renewOf，照片不动（页面一字不改）');
  await A.submit('uploadWenxiBill', { reqId: OLD, id: 'cs_1', bill: ['b'] });
  const w3 = sent.filter(x => x.action === 'uploadWenxiBill').pop() || {};
  ok(w3.reqId === w2.reqId && w3.renewOf === OLD, '2-7b 同一页再用旧编号点一次：还是那个新编号（不会每点一次换一个，服务端按新编号回原结果）');
  const WX = fs.readFileSync(path.join(MP, 'pages/wxtask/index.js'), 'utf8');
  ok(/submitReq\('uploadWenxiBill'/.test(WX) && /alert\('还没确认是否提交上', ''\)/.test(WX), '2-8 wxtask 走的正是这两处共用层入口（api.submit、api.alert）');

  console.log(bad ? '\n❌ d297 有 ' + bad + ' 处不对' : '\n✅ d297 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
