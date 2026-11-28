// d1627 · E13补 补样本：23 号 aiask（欢迎态带快捷问题与建议入口、对话态用户气泡用页面真字段 who:'me'）＋ profit／inventory／import 正常态（页面真本接 api 真本，同 d744 做法）。输出 render_out/ai_t/_data/p23n_*.json。只读，不改产品码。
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
const OUT = path.join(__dirname, 'render_out', 'ai_t', '_data'); fs.mkdirSync(OUT, { recursive: true });
const flush = () => new Promise(r => setTimeout(r, 80));
const save = (n, page, data) => fs.writeFileSync(path.join(OUT, n + '.json'), JSON.stringify({ role: 'boss', page, variant: n, data }, (k, v) => typeof v === 'function' ? undefined : v));
const E = '电商分公司';
const U = { bT: { _id: 'bT', _openid: 'o-bTop', name: '总经理', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导', company: '演练公司' } };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__sent = [];
  S.users = Object.values(U).map(u => Object.assign({}, u));
  S.orders = [
    { _id: 'in1', code: 'RK-0925', mode: 'in', voided: false, date: '2026-09-25', party: '建龙', orgUnit: E, warehouse: '晋城库', items: [{ spec: 'Φ25×12000', weight: 40, pieces: 16, price: 3050, settled: true, costPrice: 3050, costAmount: 122000 }], totalWeight: 40, settleStatus: 'settled' },
    { _id: 'in2', code: 'RK-0928', mode: 'in', voided: false, date: '2026-09-28', party: '建龙', orgUnit: E, warehouse: '晋城库', items: [{ spec: 'Φ25×12000', weight: 40, pieces: 16, price: 3050, settled: true, costPrice: 3050, costAmount: 122000 }], totalWeight: 40, settleStatus: 'settled' }];
  S.prices = []; S.requests = []; S.oplogs = []; S.counters = []; S.plans = [];
}
const base = async (a, d) => { as(U.bT._openid); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x || !x.ok) throw new Error((x && x.msg) || '失败'); return x.data; };
(async () => {
  const W = globalThis.wx;
  Object.assign(W, { getDeviceInfo: () => ({ benchmarkLevel: 50 }), getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20, safeArea: { bottom: 778 } }), stopPullDownRefresh() {} });
  globalThis.wx = new Proxy(W, { get: (t, k) => (k in t ? t[k] : function () {}) });
  const me = Object.assign({}, U.bT);
  // aiask：欢迎态（快捷问题三条＋建议入口）、对话态（用户气泡 who:'me'，AI 答 who:'ai'）
  { W._store.role = 'boss'; W._store.me = me;
    const inst = mkPage('pages/aiask/index.js', { call: async () => ({}), me, fetchMe: async () => me }); inst.getTabBar = () => null;
    for (const h of ['onLoad', 'onShow']) { try { const r = inst[h] && inst[h].call(inst, {}); if (r && r.then) await Promise.race([r, flush()]); } catch (e) { } }
    await flush();
    const q = [{ key: 'week', label: '本周经营', sub: '进货、销售和毛利', ask: '本周经营怎么样' }, { key: 'stock', label: '今日库存', sub: '各规格在库吨数', ask: '今日库存' }, { key: 'arrive', label: '今日到货', sub: '今天到了几车、多少吨', ask: '今日到货' }];
    // 审核 10-19：P80 起问 AI 页默认落「今天先办」段，欢迎态／对话态在「问 AI」段，这里钉 seg:'ask'（原样不钉时生成的是今天先办段，d1635／1636／1639／2034 读到的不是欢迎态）
    const d0 = Object.assign({}, inst.data, { seg: 'ask', on: true, ready: true, quicks: q, welcome: q, chips: q.slice(0, 4), greet: { title: '我是山晋国贸智能体', sub: '' } });
    save('p23n_aiask_welcome', 'pages/aiask/index', d0);
    save('p23n_aiask_chat', 'pages/aiask/index', Object.assign({}, d0, { msgs: [{ id: 'u1', who: 'me', text: '今日库存', idk: 'x' }, { id: 'a1', who: 'ai', kind: 'answer', text: '今日库存如下。', idk: 'x', done: true }], leftCalls: 2 }));
    console.log('aiask ok keys=' + Object.keys(inst.data).length);
  }
  // profit 正常态：规格 Φ25×12000、报价 3150、吨数 40
  { seed(); const pg = mkPage('pages/profit/index.js', { call: base, alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me }); pg.getTabBar = () => null;
    W._store.user_role = 'boss'; pg.onLoad && pg.onLoad({}); pg.onShow && pg.onShow(); await flush(); await flush(); await flush();
    const idx = pg.data.specNames.findIndex(n => /Φ25/.test(n) && /12/.test(n)); pg.onSpec({ detail: { value: idx } }); await flush();
    pg.onPrice({ detail: { value: '3150' } }); pg.onTons({ detail: { value: '40' } }); await flush();
    save('p23n_profit', 'pages/profit/index', pg.data);
    console.log('profit si=' + pg.data.si + ' one=' + JSON.stringify(pg.data.one || null).slice(0, 160)); pg.onHide && pg.onHide(); }
  // inventory 主页、import 选择文件
  for (const p of ['inventory', 'import']) { seed(); W._store.user_role = 'boss'; W._store.role = 'boss';
    let inst; try { inst = mkPage('pages/' + p + '/index.js', { call: base, alert: () => {}, askNotice: async () => true, me, fetchMe: async () => me }); } catch (e) { console.log(p, '加载失败', e.message); continue; }
    inst.getTabBar = () => null;
    for (const h of ['onLoad', 'onShow', 'onReady']) { try { const r = inst[h] && inst[h].call(inst, {}); if (r && r.then) await Promise.race([r, flush()]); } catch (e) { console.log(p, h, e.message); } }
    await flush(); await flush(); await flush();
    save('p23n_' + p, 'pages/' + p + '/index', inst.data);
    console.log(p, 'ok', Object.keys(inst.data).filter(k => /error|readFail|loading|hasStock|rows|total/.test(k)).map(k => k + '=' + JSON.stringify(inst.data[k]).slice(0, 60)).join(' '));
    inst.onHide && inst.onHide(); }
  process.exit(0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
