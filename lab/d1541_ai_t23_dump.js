// d1541 · 23 号换皮四页（aiask／profit／inventory／import）：演练桩数据渲染，供 e5b_expand 展开截图。只读，不改产品码。
// aiask 另喂两态：欢迎态（msgs 空）、对话态（用户句＋AI 答＋额度条）；其余三页取页面真本 onLoad 后的 data，云调用无回数据（读不到）→ 只能比版面骨架。
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const OUT = path.join(__dirname, 'render_out', 'ai_t', '_data'); fs.mkdirSync(OUT, { recursive: true });
const W = globalThis.wx;
Object.assign(W, { getDeviceInfo: () => ({ benchmarkLevel: 50 }), getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20, safeArea: { bottom: 778 } }), stopPullDownRefresh() {} });
globalThis.wx = new Proxy(W, { get: (t, k) => (k in t ? t[k] : function () {}) });
const me = { _openid: 'o-b', role: 'boss', name: '马超', status: 'active' };
const flush = () => new Promise(r => setTimeout(r, 60));
const save = (n, page, data) => fs.writeFileSync(path.join(OUT, n + '.json'), JSON.stringify({ role: 'boss', page, variant: n, data }, (k, v) => typeof v === 'function' ? undefined : v));
(async () => {
  for (const p of ['aiask', 'profit', 'inventory', 'import']) {
    W._store.role = 'boss'; W._store.me = me;
    let inst; try { inst = mkPage('pages/' + p + '/index.js', { call: async () => ({}), me, fetchMe: async () => me }); } catch (e) { console.log(p, '加载失败', e.message); continue; }
    inst.getTabBar = () => null;
    for (const h of ['onLoad', 'onShow', 'onReady']) { try { const r = inst[h] && inst[h].call(inst, {}); if (r && r.then) await Promise.race([r, flush()]); } catch (e) { console.log(p, h, e.message); } }
    await flush();
    save('p23_' + p, 'pages/' + p + '/index', Object.assign({}, inst.data, p === 'aiask' ? { on: true, ready: true } : {}));
    if (p === 'aiask') {
      const d = Object.assign({}, inst.data, { on: true, ready: true, msgs: [{ id: 'u1', role: 'user', text: '现在库存还有多少？' }, { id: 'a1', role: 'ai', text: '当前可售 80.000 吨。' }], leftCalls: 2 });
      save('p23_aiask_chat', 'pages/aiask/index', d);
    }
    console.log(p, 'ok');
  }
  process.exit(0);
})();
