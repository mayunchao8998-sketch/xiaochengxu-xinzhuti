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

// 从 wxml 抽「方法 → data-* 键」
function bindings(wxmlFile) {
  const s = fs.existsSync(wxmlFile) ? fs.readFileSync(wxmlFile, 'utf8') : '';
  const out = {};
  for (const m of s.matchAll(/<[a-zA-Z-]+\b([^>]*)>/g)) {
    const attrs = m[1];
    const ds = {};
    for (const d of attrs.matchAll(/\bdata-([a-zA-Z0-9-]+)="([^"]*)"/g)) {
      const key = d[1].replace(/-([a-z])/g, (_, x) => x.toUpperCase());
      ds[key] = /\{\{/.test(d[2]) ? null : d[2];
    }
    for (const b of attrs.matchAll(/\b(?:bind|catch|mut-bind|capture-bind|capture-catch):?([a-z]+)="([A-Za-z_$][\w$]*)"/g)) {
      (out[b[2]] = out[b[2]] || { evs: new Set(), ds: [] }).evs.add(b[1]);
      out[b[2]].ds.push(ds);
    }
  }
  return out;
}

function guess(key, ids, page) {
  const k = key.toLowerCase();
  if (/^(i|idx|index|n|ti|ri|ci|row|col|pos|at)$/.test(k) || /index$|idx$/.test(k)) return 0;
  if (/plan/.test(k)) return ids.planId;
  if (/req/.test(k)) return ids.reqId;
  if (/^(id|oid|orderid|_id)$/.test(k)) return /plan/.test(page) ? ids.planId : ids.orderId;
  if (/openid|uid|user/.test(k)) return 'o-n';
  if (/url|src|path/.test(k)) return 'cloud://x/a.jpg';
  if (/urls/.test(k)) return ['cloud://x/a.jpg'];
  if (/date|from|to|start|end/.test(k)) return '2026-09-10';
  if (/spec/.test(k)) return 'Φ14×9000';
  return 'x';
}

// 「忙」标记：点完、云调用也回来了，还停在 true，按钮就永远点不动
const busyKeys = d => Object.keys(d || {}).filter(k => d[k] === true && /^(submitting|busy|saving|uploading|posting|sending|working|exporting|importing|parsing|applying|signing|payUploading|\w+Busy|\w+ing)$/.test(k) && !/^(loading|refreshing)/.test(k));
const flush = () => new Promise(r => setTimeout(r, 5));
// 有的回调在演练台里永远不回（wx API 空桩），等 300ms 就放过，别把整轮卡死
const settle = p => Promise.race([p, new Promise(r => setTimeout(() => r('__hang'), 300))]);
const keep = setInterval(() => {}, 1000);

(async () => {
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const pages = require('./apppages.js')(app).concat(['custom-tab-bar/index']);   // 含分包（09-28）
  let taps = 0;
  for (const role of Object.keys(ROLES)) {
    let ids = await seed();
    CUR = ROLES[role];
    for (const k of Object.keys(store)) delete store[k];
    store.role = role; store.user_role = role;
    // 登录态缓存（user.js 用）：尽量给全
    const me = S.users.find(u => u._openid === CUR);
    store.me = me; store.userCache = me; store.cachedMe = me;
    for (const p of pages) {
      ids = await seed();   // 每页重铺数据：前一页点的「驳回/作废」不许影响下一页
      const rel = p + '.js';
      let inst;
      CURWHERE = role + ' ' + p + ' 加载';
      CURROUTE = p;   // getCurrentPages 的栈顶＝当前页（见文件头那段桩）
      try { inst = mkPage(rel, { call: realCall }); }
      catch (e) { errs.push({ where: CURWHERE, msg: e.message }); continue; }
      inst.getTabBar = () => null;
      for (const h of ['onLoad', 'onShow', 'onReady']) {
        if (typeof inst[h] !== 'function') continue;
        CURWHERE = role + ' ' + p + ' ' + h;
        try { const r = inst[h].call(inst, { id: ids.orderId, planId: ids.planId, pool: '1' }); if (r && r.then) await settle(r.catch(e => errs.push({ where: CURWHERE, msg: e.message }))); }
        catch (e) { errs.push({ where: CURWHERE, msg: e.message, stack: String(e.stack).split('\n').slice(1, 3).join(' | ') }); }
      }
      await flush(); await flush();
      const bs = bindings(path.join(ROOT, p + '.wxml'));
      for (const name of Object.keys(bs)) {
        if (typeof inst[name] !== 'function') continue;   // 组件事件、wxs 回调
        if (/logout/i.test(name)) continue;                // 退出登录会把后面全拦掉，单独有 d70 测
        for (const dsRaw of bs[name].ds.slice(0, 3)) {
          const ds = {};
          for (const key of Object.keys(dsRaw)) ds[key] = dsRaw[key] != null ? dsRaw[key] : guess(key, ids, p);
          const ev = { type: 'tap', currentTarget: { dataset: ds, id: '' }, target: { dataset: ds, id: '' },
            detail: { value: /input|blur|confirm/.test([...bs[name].evs].join()) ? '12' : (bs[name].evs.has('change') ? 0 : ''), x: 0, y: 0 },
            touches: [{ clientX: 0, clientY: 0, pageX: 0, pageY: 0 }], changedTouches: [{ clientX: 0, clientY: 0, pageX: 0, pageY: 0 }] };
          CURWHERE = role + ' ' + p + ' ' + name + '(' + JSON.stringify(ds) + ')';
          taps++;
          const before = busyKeys(inst.data);
          try { const r = inst[name].call(inst, ev); if (r && r.then) await settle(r.catch(e => errs.push({ where: CURWHERE, msg: e.message }))); }
          catch (e) { errs.push({ where: CURWHERE, msg: e.message, stack: String(e.stack).split('\n').slice(1, 3).join(' | ') }); }
          await new Promise(r => setTimeout(r, 60));
          const stuck = busyKeys(inst.data).filter(k => before.indexOf(k) < 0);
          if (stuck.length) errs.push({ where: CURWHERE, msg: '点完之后「忙」标记没放：' + stuck.join('、') });
        }
      }
    }
  }
  await new Promise(r => setTimeout(r, 200));
  const seen = new Set();
  const uniq = errs.filter(e => { const k = e.where.split(' ').slice(0, 3).join(' ') + '|' + e.msg; if (seen.has(k)) return false; seen.add(k); return true; });
  console.log('点了 ' + taps + ' 次；异常 ' + errs.length + ' 条，去重 ' + uniq.length + ' 条');
  uniq.forEach(e => console.log('✗ ' + e.where + '\n    ' + e.msg + (e.stack ? '\n    ' + e.stack : '')));
  process.exit(errs.length ? 1 : 0);   // 2026-09-26 审核 X19 第 81 条：有异常非零退出（runall 聚合退出码）
})();

function realCall(a, d) {
  // 走真 utils/api.js 的 call（含失败时 reject 的口径），但它被 mpload 桩掉了，这里自己按同口径实现
  as(CUR);
  return api.main(Object.assign({ action: a }, d || {})).then(res => {
    if (!res.ok) return Promise.reject(new Error(res.msg || '操作失败'));
    return res.data;
  });
}
