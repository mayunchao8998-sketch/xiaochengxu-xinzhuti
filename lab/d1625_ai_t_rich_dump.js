// d1625 · E13补 补样本重渲：d1540 的 harness＋带规格名／期限／版本2／距上次出库／三方案／执行结果的样本；输出同一 _data 目录（覆盖）。只读，不改产品码。
// 数据来源：真 cloudfunctions/aitrade（lab/aitrade/fixtures.js 的合成样本与内存库）经真 utils/aiTrade.js 读出，页面真本 onLoad/onShow 取 this.data，存 JSON，供 e5b_expand 展开 wxml。
// 只读：不改产品码，不连真云。跑法 node lab/d1625_ai_t_rich_dump.js  →  lab/render_out/ai_t/_data/*.json
const fs = require('fs'), path = require('path');
const F = require('./aitrade/fixtures');
const { mkPage } = require('./mpload');
const OUT = path.join(__dirname, 'render_out', 'ai_t', '_data');
fs.mkdirSync(OUT, { recursive: true });
process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef';
const M = n => require(path.join(F.FN_DIR, n));
const W = globalThis.wx;
let CUR = '', FAIL = false;
const store = W._store;
Object.assign(W, {
  getDeviceInfo: () => ({ benchmarkLevel: 50 }), getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, statusBarHeight: 20, safeArea: { bottom: 778 } }),
  stopPullDownRefresh() {}, getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20, benchmarkLevel: 50 }),
});
W.cloud.callFunction = async o => {
  if (FAIL) throw new Error('net');
  F.as(CUR);
  if (o.name === 'aitrade') return { result: await F.call(o.data) };
  return { result: { ok: false } };
};
globalThis.wx = new Proxy(W, { get: (t, k) => (k in t ? t[k] : function () {}) });
const SC3 = [
  { id: 'sell_now', quantityMilli: 80000, saleFen: 24800000, costFen: 24000000, fundingFen: 50000, grossFen: 800000, contributionFen: 700000 },
  { id: 'sell_alt', quantityMilli: 80000, saleFen: null, costFen: 24000000, fundingFen: 50000, grossFen: null, missing: ['altQuote'] },
  { id: 'hold', quantityMilli: 80000, fundingFen: 50000, cumulativeContributionFen: 100000 }];
const cand = over => Object.assign({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|25|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { specName: 'HRB400E Φ25', deadline: '2026-10-08', trigger: { availableMilli: 80000, oldestDays: 62, daysSinceOutbound: 21, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: SC3,
  needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'quote', role: 'purchase', userId: 'U-P1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }, { taskKind: 'diagnose', role: 'admin' }] }, over || {});
async function seed(withData) {
  F.fresh();
  if (!withData) return;
  const ctx = { cfg: F.S.ai_trade_config[0], users: F.S.users };
  await M('store.js').upsertCase(cand(), ctx);
  await M('store.js').upsertCase(cand({ material: { i: 1, v: 2 } }), ctx);   // 版本 2
  await M('store.js').upsertCase(cand({ type: 'STOCK_CHECK', scopeKey: 'role:keeper', material: { i: 3 }, needs: [{ taskKind: 'verify', role: 'keeper', userId: 'U-K1' }] }), ctx);
  await M('store.js').upsertCase(cand({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', material: { i: 2 }, facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] }), ctx);
  await M('store.js').upsertCase(cand({ scopeKey: 'unit:集采分公司', material: { i: 4 }, needs: [{ taskKind: 'verify', role: 'boss', userId: 'U-B3' }] }), ctx);
}
const WHO = { boss: 'B0', unitboss: 'B3', sales: 'S1', purchase: 'P1', keeper: 'K1', guest: 'G1a', admin: 'A1' };
const roleOf = k => k === 'unitboss' ? 'boss' : k;
const flush = () => new Promise(r => setTimeout(r, 30));
async function mk(page, who, q) {
  CUR = 'oT-' + WHO[who]; FAIL = false;
  for (const k of Object.keys(store)) delete store[k];
  const me = F.S.users.find(u => u._openid === CUR);
  store.role = roleOf(who); store.me = me;
  const inst = mkPage('pages/aitrade/' + page + '.js', { call: async () => ({}), me, fetchMe: async () => me });
  inst.getTabBar = () => null;
  if (inst.onLoad) inst.onLoad(q || {});
  return inst;
}
// 微信 wxml 里 null.x 取值为 undefined 不抛；e5b_expand 用 with+eval 会抛并让整条表达式失效，所以把 data 里为 null 的 rb／d 对象字段换成 {}（只影响渲染取值，不改判断结果）
const save = (name, role, page, inst, extra) => { const dd = Object.assign({}, inst.data, extra || {}); if (dd.rb === null) dd.rb = {}; fs.writeFileSync(path.join(OUT, name + '.json'), JSON.stringify({ role, page: 'pages/aitrade/' + page, variant: name, data: dd }, (k, v) => typeof v === 'function' ? undefined : v)); };
if (require.main !== module) { module.exports = { F, M, mk, seed, cand, flush, WHO, store, setFail: v => { FAIL = v; }, setCur: v => { CUR = v; } }; return; }   // 供 d1620～d1623 演练复用同一套样本
(async () => {
  const log = [];
  // 列表
  for (const who of Object.keys(WHO)) {
    await seed(true);
    const inst = await mk('list', who);
    if (inst.onShow) inst.onShow(); await flush(); await flush();
    save('list_' + who, who, 'list', inst); log.push('list_' + who + ' state=' + inst.data.state + ' items=' + (inst.data.items || []).length);
  }
  // 列表：空、读失败、旧数据、结果未明、lite
  await seed(false); { const i = await mk('list', 'boss'); i.onShow(); await flush(); await flush(); save('list_boss_empty', 'boss', 'list', i); log.push('list_boss_empty state=' + i.data.state); }
  await seed(true); { const i = await mk('list', 'boss'); FAIL = true; i.onShow(); await flush(); await flush(); save('list_boss_fail', 'boss', 'list', i); log.push('list_boss_fail state=' + i.data.state); }
  await seed(true); { const i = await mk('list', 'boss'); i.onShow(); await flush(); await flush(); FAIL = true; i.reload && i.reload(); await flush(); await flush(); save('list_boss_stale', 'boss', 'list', i); log.push('list_boss_stale staleAt=' + i.data.staleAt); }
  await seed(true); { const i = await mk('list', 'boss'); i.onShow(); await flush(); await flush(); const it = i.data.items.map(x => Object.assign({}, x)); if (it[0]) it[0].unk = true; save('list_boss_unk', 'boss', 'list', i, { items: it }); }
  await seed(true); { const i = await mk('list', 'boss'); i.onShow(); await flush(); await flush(); save('list_boss_lite', 'boss', 'list', i, { lite: true }); }
  // 详情
  for (const who of Object.keys(WHO)) {
    await seed(true);
    CUR = 'oT-' + WHO[who]; F.as(CUR);
    const l = await F.call({ action: 'tradeList', tab: who === 'boss' || who === 'unitboss' ? 'mine' : undefined });
    let tid = null;
    const items = (l && l.data && l.data.items) || [];
    const tasks = F.S.ai_trade_tasks.filter(t => t.userId === 'U-' + WHO[who]);
    const pick = tasks.find(t => who !== 'keeper' || true);
    tid = (items[0] && items[0].taskId) || (pick && pick._id);
    if (!tid) { log.push('detail_' + who + ' 无任务'); continue; }
    const inst = await mk('detail', who, { taskId: tid });
    inst.onShow(); await flush(); await flush(); await flush();
    save('detail_' + who, who, 'detail', inst); log.push('detail_' + who + ' state=' + inst.data.state + ' task=' + tid);
    if (who === 'boss') { const i2 = await mk('detail', who, { taskId: tid }); FAIL = true; i2.onShow(); await flush(); await flush(); save('detail_boss_fail', who, 'detail', i2); log.push('detail_boss_fail state=' + i2.data.state);
      const i3 = await mk('detail', who, { taskId: 'nope' }); i3.onShow(); await flush(); await flush(); save('detail_boss_gone', who, 'detail', i3); log.push('detail_boss_gone state=' + i3.data.state);
      const i4 = await mk('detail', who, { taskId: tid }); i4.onShow(); await flush(); await flush(); save('detail_boss_lite', who, 'detail', i4, { lite: true }); }
  }
  // 设置
  for (const who of ['boss', 'sales', 'guest', 'admin']) {
    await seed(true); const i = await mk('settings', who); i.onShow(); await flush(); await flush(); await flush();
    save('settings_' + who, who, 'settings', i); log.push('settings_' + who + ' state=' + i.data.state);
  }
  await seed(true); { const i = await mk('settings', 'admin'); FAIL = true; i.onShow(); await flush(); await flush(); save('settings_admin_fail', 'admin', 'settings', i); log.push('settings_admin_fail state=' + i.data.state); }
  console.log(log.join('\n')); console.log('done'); process.exit(0);
})().catch(e => { console.log('ERR', e && e.stack || e); process.exit(1); });
