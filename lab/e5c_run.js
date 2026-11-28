// x_tapfuzz · 2026-09-17 上线前：每个岗位 × 每个页面 × wxml 里绑的每个方法，全点一遍
// 云调用直通真云函数（内存库），弹窗一律点「确定」、选图一律给一张，尽量往深处走。
// 只报「前端自己抛出来的异常」：同步 throw、没人接的 Promise 拒绝。服务端正常拒绝（ok:false）不算。
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const seedstock = require('./seedstock');
const api = load('cloudfunctions/api/index.js');
const { mkPage, ROOT } = require('./mpload');

let CUR = 'o-b';
const store = {};
const W = globalThis.wx;
Object.assign(W, {
  getStorageSync: k => (k in store ? store[k] : ''),
  setStorageSync: (k, v) => { store[k] = v; },
  removeStorageSync: k => { delete store[k]; },
  showModal: o => { o && o.success && o.success({ confirm: true, cancel: false, content: '测试' }); },
  showActionSheet: o => { o && o.success && o.success({ tapIndex: 0 }); },
  chooseMedia: o => { o && o.success && o.success({ tempFiles: [{ tempFilePath: '/tmp/a.jpg', size: 100 }] }); },
  // 压缩在演练中明确走失败回退：产品 upimg.js 会使用原图继续，不能让无回调空桩把上传按钮永远留在 busy。
  compressImage: o => { o && o.fail && o.fail({ errMsg: 'tapfuzz: use original image' }); },
  chooseImage: o => { o && o.success && o.success({ tempFilePaths: ['/tmp/a.jpg'], tempFiles: [{ path: '/tmp/a.jpg', size: 100 }] }); },
  // 2026-10-05 终版合并期望值改：wu 0b166603 选图后先 compressImage、再 getFileInfo 量大小（utils/upimg.js），桩补上两个回调（真机这两个接口必回 success/fail）
  compressImage: o => { o && o.success && o.success({ tempFilePath: o.src }); },
  getFileSystemManager: () => ({ getFileInfo: o => { o && o.success && o.success({ size: 100 }); } }),
  chooseMessageFile: o => { o && o.fail && o.fail({ errMsg: 'cancel' }); },
  requestSubscribeMessage: o => { o && o.success && o.success({}); },
  getAccountInfoSync: () => ({ miniProgram: { appId: 'wx120bc68c9dac2928', envVersion: 'release' } }),
  getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20, safeArea: { bottom: 778 } }),
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, selectAll: () => q, boundingClientRect: (cb) => { if (typeof cb === 'function') cb(null); return q; }, fields: () => q, node: () => q, scrollOffset: () => q, exec: (cb) => { if (typeof cb === 'function') cb([]); } }; return q; },
  getMenuButtonBoundingClientRect: () => ({ top: 24, bottom: 56, height: 32, left: 280, right: 367, width: 87 }),
});
W.cloud.uploadFile = async o => ({ fileID: 'cloud://x/' + (o.cloudPath || 'a.jpg') });
W.cloud.getTempFileURL = async o => ({ fileList: (o.fileList || []).map(f => ({ fileID: f, tempFileURL: 'https://x/' + f })) });
W.cloud.downloadFile = async () => ({ tempFilePath: '/tmp/a.xlsx' });
W.cloud.callFunction = async o => {
  as(CUR);
  if (o.name === 'api') return { result: await api.main(o.data || {}) };
  return { result: { ok: false, msg: '演练台没接 ' + o.name } };
};
// 没桩的 wx API：一律空函数，别让演练台的短板冒充页面的错
globalThis.wx = new Proxy(W, { get: (t, k) => (k in t ? t[k] : function () {}) });

// getCurrentPages（2026-09-20 补桩）：原来没有这个全局，凡是"能返回就返回、否则 reLaunch"的写法
// （invoice:goSettle、add:backToSettle）一点就抛 ReferenceError，被当成"桩的短板、非 bug"长期挂账。
// 挂账等于这几条路**一次都没被真点过**。现在给它一个真实的页面栈：栈里只有当前页，
// 于是走 else 那支（reLaunch），和真机上"从页签页进来、无栈可回"的最常见情形一致。
// 要验"有上一页"那支，把 TAPFUZZ_PREV 设成上一页的 route 再跑。
let CURROUTE = '';
globalThis.getCurrentPages = () => {
  const prev = process.env.TAPFUZZ_PREV;
  const stack = prev ? [{ route: prev }] : [];
  stack.push({ route: CURROUTE });
  return stack;
};

const errs = [];
process.on('unhandledRejection', e => { errs.push({ where: CURWHERE, msg: 'Promise 没接住：' + (e && e.message || e), stack: String(e && e.stack || '').split('\n').slice(1, 3).join(' | ') }); });
let CURWHERE = '';

const ROLES = { guest: 'o-g', sales: 'o-s', keeper: 'o-k', purchase: 'o-p', boss: 'o-b', admin: 'o-a', wenxi: 'o-w' };
async function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '立昂采购', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司', phone: '13800000001' },
    { _id: 's', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phone: '13800000002' },
    { _id: 'k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' },
    { _id: 'p', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active' },
    { _id: 'b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' },
    { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' },
    { _id: 'w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    { _id: 'n', _openid: 'o-n', name: '新人', role: 'sales', status: 'pending' }
  ];
  S.orders = [seedstock.order(),
    { _id: 'in2', code: 'RK-2', mode: 'in', date: '2026-09-09', voided: false, verified: false, party: '山西建龙实业', truck: '晋M1',
      items: [{ spec: 'Φ12×9000', grade: 'HRB400E', pieces: 10, weight: 26 }], totalWeight: 26, settleStatus: 'none', invoiceStatus: 'none', logs: [] }];
  S.prices = [{ _id: 'pr1', date: '2026-09-01', spread: 103, items: [12, 14, 16, 18, 20, 22, 25, 28, 32].map(d => ({ diameter: d, category: '螺纹钢', mill: 3200 })) }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.config = [];
  const c = async (o, ev) => { as(o); const r = await api.main(ev); if (!r.ok) console.log('  (seed) ' + ev.action + '：' + r.msg); return r; };
  const truck = p => ({ truckNo: '晋LC4355', driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427 + (p % 100) / 1000, quotePrice: p }] });
  // 各阶段留一张：客户待认领 / 待审批 / 已批待导出 / 已导出待闻喜库 / 已传待确认 / 已结算
  await c('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂二期', address: '闻喜县', trucks: [truck(3250)] });
  let r = await c('o-g', { action: 'submitPlan', salesManager: '杨晓锋', projectName: '立昂三期', address: '闻喜县', trucks: [truck(3260)] });
  await c('o-s', { action: 'confirmPlan', planId: r.data.id, projectName: '立昂三期', address: '闻喜县', salesManager: '杨晓锋', trucks: [truck(3260)] });
  const ids = [];
  for (let i = 0; i < 4; i++) {
    r = await c('o-s', { action: 'submitPlan', salesManager: '杨晓锋', customerName: '山西立昂钢铁有限公司', projectName: 'P' + i, address: '闻喜', trucks: [truck(3300 + i)] });
    const rv = await c('o-b', { action: 'reviewPlan', id: r.data.id, pass: true });
    ids.push(rv.data.orderId || (rv.data.orderIds || [])[0]);
  }
  await c('o-k', { action: 'markPlanExported', id: ids[1] });
  await c('o-k', { action: 'markPlanExported', id: ids[2] });
  await c('o-k', { action: 'markPlanExported', id: ids[3] });
  const up = { truck: '晋LC4355', bill: ['cloud://b'], stamp: ['cloud://s'], head: ['cloud://h'], tail: ['cloud://t'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] };
  await c('o-w', Object.assign({ action: 'uploadWenxiBill', id: ids[2] }, up));
  await c('o-w', Object.assign({ action: 'uploadWenxiBill', id: ids[3] }, up));
  await c('o-k', { action: 'keeperConfirmBill', id: ids[3] });
  await c('o-s', { action: 'issueSaleBill', id: ids[3], rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3303 }] });
  await c('o-s', { action: 'applyRequest', orderId: ids[1], type: 'void', reason: '演练' });
  return { orderId: ids[0], planId: (S.plans[0] || {})._id, reqId: (S.requests[0] || {})._id };
}
function realCall(a, d) {
  // 走真 utils/api.js 的 call（含失败时 reject 的口径），但它被 mpload 桩掉了，这里自己按同口径实现
  as(CUR);
  const fk = FAKE.api && FAKE.api[a];   // e5c5：case.fake.api[action] 也要在页面直连这条路上生效
  return (fk !== undefined ? Promise.resolve(typeof fk === 'function' ? fk(d) : fk) : api.main(Object.assign({ action: a }, d || {}))).then(res => {
    if (!res.ok) return Promise.reject(new Error(res.msg || '操作失败'));
    return res.data;
  });
}

// ===== E5c：逐帧演练。读 render_out/e5c_cases.js（导出 {cases:[{id,role,page,query,ai,settle,pre,steps,ov}]}），每帧：重播种 → 切岗 → 跑页面 onLoad/onShow → steps → ov 覆盖 → 存 _c5/<id>.json
// 云函数：ai / settle / export / aitrade 走**真云函数代码**（内存库）；模型（llm）用桩，FAKE_ 数据只出在模型环节与 case 里的 fake 回调。
const path2 = require('path');
const llm = require(path2.join(ROOT, '..', 'cloudfunctions', 'ai', 'llm.js'));
const { load: ld } = require('./load');
let aiCF, settleCF, exportCF, aitradeCF;
try { aiCF = ld('cloudfunctions/ai/index.js'); } catch (e) { console.log('ai 没载起来', e.message); }
try { settleCF = ld('cloudfunctions/settle/index.js'); } catch (e) { console.log('settle 没载起来', e.message); }
try { exportCF = ld('cloudfunctions/export/index.js'); } catch (e) { console.log('export 没载起来', e.message); }
try { aitradeCF = ld('cloudfunctions/aitrade/index.js'); } catch (e) { console.log('aitrade 没载起来', e.message); }
let FAKE = {};   // case 级：{ ai:{action:fn|obj}, settle:{...}, model: fn }
llm._setModel(async p => (FAKE.model ? FAKE.model(p) : { text: 'FAKE_模型回答', messages: (p.messages || []).concat([{ role: 'assistant', content: 'FAKE_模型回答' }]), usage: { total_tokens: 30 } }));
W.cloud.callFunction = async o => {
  as(CUR);
  const d = o.data || {};
  const f = FAKE[o.name] && FAKE[o.name][d.action];
  if (f !== undefined) return { result: typeof f === 'function' ? await f(d) : f };
  const cf = { api, ai: aiCF, settle: settleCF, export: exportCF, aitrade: aitradeCF }[o.name];
  if (!cf) return { result: { ok: false, msg: '演练台没接 ' + o.name } };
  try { return { result: await cf.main(d, {}) }; } catch (e) { return { result: { ok: false, msg: 'CF抛错：' + e.message } }; }
};
const flush = () => new Promise(r => setTimeout(r, 5));
const settle = p => Promise.race([p, new Promise(r => setTimeout(() => r('__hang'), 600))]);
setInterval(() => {}, 1000);
const OUT = path.join(__dirname, 'render_out', '_c5'); fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const { cases } = require('./render_out/e5c_cases.js');
  const only = process.argv[2] ? process.argv[2].split(',') : null;
  for (const c of cases) {
    if (only && !only.some(o => c.id === o || c.id.startsWith(o + '-'))) continue;
    const ids = await seed();
    const outs = S.orders.filter(o => o.mode === 'out');
    ids.o1 = (outs[1] || {})._id; ids.o2 = (outs[2] || {})._id; ids.o3 = (outs[3] || {})._id; ids.orderId = (outs[0] || {})._id || ids.orderId;
    FAKE = c.fake || {};
    if (c.pre) await c.pre(ids, S, as);
    const role = c.role || 'boss'; CUR = ROLES[role];
    for (const k of Object.keys(store)) delete store[k];
    store.role = role; store.user_role = role;
    const me = S.users.find(u => u._openid === CUR);
    Object.assign(store, { me, userCache: me, cachedMe: me });
    CURROUTE = c.page;
    const inst = mkPage(c.page + '.js', { call: realCall, me, fetchMe: async () => me });
    inst.getTabBar = () => null;
    const q = typeof c.query === 'function' ? c.query(ids, S) : (c.query || {});
    const errs = [];
    for (const h of ['onLoad', 'onShow', 'onReady']) {
      if (typeof inst[h] !== 'function') continue;
      try { const r = inst[h].call(inst, q); if (r && r.then) await settle(r.catch(e => errs.push(h + ':' + e.message))); } catch (e) { errs.push(h + ':' + e.message); }
    }
    await flush(); await new Promise(r => setTimeout(r, c.wait || 150));
    if (c.steps) { try { await c.steps(inst, ids, S); } catch (e) { errs.push('steps:' + e.message); } await new Promise(r => setTimeout(r, c.wait2 || 150)); }
    if (c.ov) Object.assign(inst.data, typeof c.ov === 'function' ? c.ov(inst.data, ids, S) : c.ov);
    fs.writeFileSync(path.join(OUT, c.id + '.json'), JSON.stringify({ id: c.id, role, page: c.page, errs, cov: c.cov, data: inst.data }, (k, v) => typeof v === 'function' ? undefined : v));
    console.log(c.id, errs.length ? '！' + errs.join(' | ') : 'ok');
  }
  process.exit(0);
})();
