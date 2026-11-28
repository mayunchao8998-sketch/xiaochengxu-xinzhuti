// N15 演练共用：假集合（where/orderBy/limit/get/add/doc.update/remove）
module.exports = function fakeColl() {
  const rows = []; let seq = 0;
  const match = (r, w) => Object.keys(w).every(k => r[k] === w[k]);
  const q = (w, ord, lim) => ({
    where: w2 => q(Object.assign({}, w, w2), ord, lim), orderBy: (f, d) => q(w, [f, d], lim), limit: n => q(w, ord, n),
    get: async () => { let r = rows.filter(x => match(x, w)); if (ord) r = r.slice().sort((a, b) => (ord[1] === 'desc' ? b[ord[0]] - a[ord[0]] : a[ord[0]] - b[ord[0]])); return { data: r.slice(0, lim || 100).map(x => JSON.parse(JSON.stringify(x))) }; }
  });
  return { rows, where: w => q(w), add: async ({ data }) => { rows.push(Object.assign({ _id: 'r' + (++seq) }, JSON.parse(JSON.stringify(data)))); return { _id: 'r' + seq }; },
    doc: id => ({ update: async ({ data }) => { Object.assign(rows.find(x => x._id === id), data); }, remove: async () => { rows.splice(rows.findIndex(x => x._id === id), 1); } }) };
};
// 页面沙盒：求值页面源码抓 Page(...)；stubs 以 require 路径的末两段匹配
module.exports.loadPage = function loadPage(file, stubs, wxo, srcOverride) {
  const ROLE_NAME_REAL = require('../miniprogram/utils/role.js').ROLE_NAME;
  const fs = require('fs'), path = require('path');
  const src = typeof srcOverride === 'string' ? srcOverride : fs.readFileSync(path.join(__dirname, '..', file), 'utf8');   // 问953：反证演练直接传改过的源码，不再往 miniprogram 里写临时文件（它在冻结目录里会被算进哈希）
  let pg = null; const calls = { go: [], toast: [], title: [], ask: [], nav: [] };
  const base = {
    '../../utils/ai.js': { askFull: (a, d) => { calls.ask.push([a, d]); return Promise.resolve(stubs.ask ? stubs.ask(a, d) : { ok: false }); }, config: () => Promise.resolve({ on: true }) },
    '../../../utils/ai.js': { askFull: (a, d) => { calls.ask.push([a, d]); return Promise.resolve(stubs.ask ? stubs.ask(a, d) : { ok: false }); } },
    '../../utils/go.js': { go: (...a) => calls.go.push(a) }, '../../../utils/go.js': { go: (...a) => calls.go.push(a) },
    '../../utils/role.js': { getRole: () => stubs.role || 'boss', ROLE_NAME: ROLE_NAME_REAL }, '../../../utils/role.js': { getRole: () => stubs.role || 'boss', ROLE_NAME: ROLE_NAME_REAL },   // 问385-26 起页面读 ROLE_NAME，桩要与真页面同形（取真表，不另抄一份）
    '../../utils/lite.js': { lite: () => !!stubs.lite }, '../../../utils/lite.js': { lite: () => !!stubs.lite },
    '../../utils/draft.js': { aiKey: () => 'k1' },
    '../../utils/micguard.js': { watchPrivacy() {}, ensure: d => d && d(), goSetting() {}, toast() {}, HINT_HOLD: '按住说话' }   // 问871：页面 onLoad 调 MIC.watchPrivacy，桩给空操作
  };
  const req = p => {
    if (base[p]) return base[p];
    try { return require(path.join(__dirname, '..', path.dirname(file), p)); } catch (e) { return new Proxy(function () {}, { get: () => () => ({}), apply: () => ({}) }); }
  };
  const wx = Object.assign({ getStorageSync: () => '', setStorageSync() {}, removeStorageSync() {}, showToast: o => calls.toast.push(o.title), setNavigationBarTitle: o => calls.title.push(o.title),
    setNavigationBarColor() {}, navigateBack() {}, getSystemInfoSync: () => ({ windowHeight: 800 }), getWindowInfo: () => ({ windowHeight: 800 }), pageScrollTo() {}, cloud: {},
    getAppBaseInfo: () => ({}), getDeviceInfo: () => ({}), canIUse: () => false }, wxo || {});
  new Function('Page', 'wx', 'require', 'getApp', src)(o => { pg = o; }, wx, req, () => ({ globalData: {} }));
  pg.data = JSON.parse(JSON.stringify(pg.data || {}));
  pg.setData = (o, cb) => { Object.keys(o).forEach(k => { pg.data[k] = o[k]; }); if (cb) cb(); };
  return { pg, calls };
};
