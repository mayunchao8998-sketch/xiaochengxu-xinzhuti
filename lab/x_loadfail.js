// x_loadfail · 2026-09-17：云调用全失败 / 全成功时，页面的「加载中」会不会一直转
const fs = require('fs'), path = require('path');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage, ROOT } = require('./mpload');
const store = {};
const W = globalThis.wx;
Object.assign(W, { getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  createSelectorQuery: () => { const q = { in: () => q, select: () => q, selectAll: () => q, boundingClientRect: () => q, fields: () => q, node: () => q, exec: cb => cb && cb([]) }; return q; } });
let MODE = 'fail';
W.cloud.callFunction = async o => { if (MODE === 'fail') throw new Error('network fail'); as('o-u'); return { result: await api.main(o.data || {}) }; };
globalThis.wx = new Proxy(W, { get: (t, k) => (k in t ? t[k] : function () {}) });
process.on('unhandledRejection', () => {});
const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
const ROLES = ['guest', 'sales', 'keeper', 'purchase', 'boss', 'admin', 'wenxi'];
(async () => {
  const out = [];
  for (const mode of ['fail', 'ok']) for (const role of ROLES) {
    MODE = mode;
    S.users = [{ _id: 'u', _openid: 'o-u', name: '测', role, status: 'active', company: '立昂' }];
    S.orders = []; S.plans = []; S.requests = []; S.prices = []; S.config = [];
    store.user_role = role;
    for (const p of require('./apppages.js')(app)) {   // 含分包（09-28）
      const call = mode === 'fail' ? (() => Promise.reject(new Error('网络不好'))) : ((a, d) => { as('o-u'); return api.main(Object.assign({ action: a }, d || {})).then(r => r.ok ? r.data : Promise.reject(new Error(r.msg))); });
      let inst;
      try { inst = mkPage(p + '.js', { call, loadPriced: mode === 'fail' ? (() => Promise.reject(new Error('x'))) : undefined }); } catch (e) { continue; }
      inst.getTabBar = () => null;
      try { if (inst.onLoad) await Promise.resolve(inst.onLoad({})).catch(() => {}); if (inst.onShow) await Promise.resolve(inst.onShow()).catch(() => {}); } catch (e) { out.push(mode + ' ' + role + ' ' + p + ' 抛出 ' + e.message); continue; }
      await new Promise(r => setTimeout(r, 1500));
      const stuck = Object.keys(inst.data).filter(k => /^(loading|tdLoad|\w*Loading)$/.test(k) && inst.data[k] === true);
      if (stuck.length) out.push(mode + ' ' + role + ' ' + p + ' 一直转：' + stuck.join('、'));
    }
  }
  console.log(out.length ? out.join('\n') : '没有一直转的页面');
  process.exit(0);
})();
