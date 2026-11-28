// d870 · 2026-10-04 夜 克隆派活：页面小件／X3／D28 收尾／V1-4 客户端（第 2、3 件）
// ① todoLocate 进 SESSION_KEYS（退出登录清）
// ② X3 底栏角标：qTodo / qCompanyStaff 读失败置未知、角标不出（不显示 0、不留旧数）；读成功恢复
// ③ myplan「缓存中」：铺快照「正在更新…」、拉新成功清、拉新失败且旧内容还在「缓存中」
// ④ inventory 旧数据帧：读成功过再失败 → 内容留着、「数据截至 MM-DD HH:mm」、不出读取失败帧；从没成功过 → 读取失败帧
// ⑤ __fn 白名单：只许 settle，别的值不发云函数
// ⑥ todonav 委托 go.js：连点不重复压栈、失败提示不带内部地址、换岗位视角的定位钥匙作废
// ⑦ submitFlow：结果未明超过 30 分钟仍用原编号
// 反证：D870_MUT=编号 时在载入源码前做对应改写，对应条必须红（主进程逐个起子进程核）
// 用法：node lab/d870_night_small_items.js
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const MP = path.join(__dirname, '..', 'miniprogram');
const MUTS = {
  M1: ['utils/user.js', "'boardMPrev', 'todoLocate', 'proxy_as'];", "'boardMPrev', 'proxy_as'];"],
  M2: ['custom-tab-bar/index.js', "this._todoAt = 0; if (getRole() === role && acctOf() === who) this.setData({ todoUnknown: true });", 'this._todoAt = 0;'],   // 终版合并：catch 加了迟到回包守卫（4d40cb25 d723），锚点跟着改
  M3: ['custom-tab-bar/index.wxml', "todo > 0 && !todoUnknown}}\">{{todo >", "todo > 0}}\">{{todo >"],
  M4: ['pages/myplan/index.js', "staleTip: (this.data.plans || []).length ? '缓存中' : ''", "staleTip: ''"],
  M5: ['pages/inventory/index.js', "if (key && this._okAt && this._okKey === key) { this.setData(", "if (0) { this.setData("],
  M6: ['utils/api.js', "FN_OK.indexOf(data.__fn) < 0) return", "FN_OK.indexOf(data.__fn) < -1) return"],
  M7: ['utils/todonav.js', "  if (_busy()) return false;", ''],
  M8: ['utils/go.js', "content: hideUrl ? ", "content: false ? "],
  M9: ['utils/todolocate.js', "if (v && v.who && v.who !== _who())", "if (0)"],
  // 2026-10-05 终版合并期望值改：wsf 20a639a0 把过期判断改成三元（结果未明按 UNK_KEEP），反证锚点跟着换
  M10: ['utils/submitFlow.js', "(kept[x].unk ? now - kept[x].at > UNK_KEEP : now - kept[x].at > TTL)", "(now - kept[x].at > TTL)"],
};
const MUT = process.env.D870_MUT || '';
function src(rel) {
  let s = fs.readFileSync(path.join(MP, rel), 'utf8');
  const m = MUTS[MUT];
  if (m && m[0] === rel) { if (s.indexOf(m[1]) < 0) throw new Error('反证找不到原文：' + m[1]); s = s.split(m[1]).join(m[2]); }
  return s;
}
let bad = 0, n = 0;
const ok = (id, c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const noopP = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : noopP()), apply: () => undefined });
// 载入一个模块：stubs 按 require 字符串的尾巴匹配；没登记的给一个什么都不做的代理
function load(rel, stubs, globals) {
  const box = Object.assign({ module: { exports: {} }, console, setTimeout, clearTimeout, Promise, Date, JSON, Math, Object, Array, String, Number, Error, RegExp, isFinite },
    globals || {});
  box.exports = box.module.exports;
  box.require = id => { for (const k of Object.keys(stubs || {})) if (id.endsWith(k)) return stubs[k]; return noopP(); };
  vm.runInNewContext(src(rel), box, { filename: rel });
  return box;
}
const tick = () => new Promise(r => setTimeout(r, 5));
const mkWx = (store) => ({
  getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  showToast: () => {}, stopPullDownRefresh: () => {}, showModal: () => {}, hideLoading: () => {}
});
function inst(def) {   // 简易 Page / Component 实例
  const o = Object.assign({}, def, def.methods || {});
  o.data = JSON.parse(JSON.stringify(def.data || {}));
  o.setData = function (d, cb) { Object.assign(this.data, d); if (cb) cb(); };
  return o;
}

(async () => {
  console.log('\n【d870】10-04 夜 页面小件 / X3 / D28 收尾 / V1-4 客户端');

  // ① SESSION_KEYS
  const us = src('utils/user.js');
  const sk = (us.match(/const SESSION_KEYS = (\[[^\]]*\])/) || [])[1] || '[]';
  ok('n1', JSON.parse(sk.replace(/'/g, '"')).indexOf('todoLocate') >= 0, 'SESSION_KEYS 含 todoLocate（退出登录清待办定位钥匙）');

  // ② X3
  {
    let mode = 'fail'; const tw = src('custom-tab-bar/index.wxml');
    let def = null;
    load('custom-tab-bar/index.js', {
      'role.js': { getRole: () => G.role, tabsOf: () => [], isTabBarPage: () => true, todoArg: () => ({}) },
      'slot.js': noopP(), 'ai.js': noopP(),
      // 2026-10-05 终版合并期望值改：wyi-a E14 通知红点在 loadTodo 里调 notice.unread()，桩补上（依据 wyi-a 71bafd5）
      'notice.js': { unread: () => Promise.resolve(0), dirty: () => {} },
      'api.js': { call: a => mode === 'fail' ? Promise.reject(new Error('FAKE_DOWN')) : Promise.resolve(a === 'qTodo' ? { total: 3, mine: [] } : { isOwner: true, pendingCount: 2 }) }
    }, { Component: d => { def = d; }, getApp: () => ({ globalData: {} }), wx: mkWx({}) });
    const G = { role: 'keeper' };
    const tb = inst(def);
    mode = 'ok'; tb.loadTodo(true); await tick();
    const okN = tb.data.todo;
    mode = 'fail'; tb.loadTodo(true); await tick();
    const shown = tb.data.todo > 0 && !tb.data.todoUnknown;
    ok('n2', okN === 3 && tb.data.todoUnknown === true && !shown, 'qTodo 读失败：todoUnknown、角标不出（之前 ' + okN + '，现 todo=' + tb.data.todo + ' unknown=' + tb.data.todoUnknown + '）');
    mode = 'ok'; tb.loadTodo(true); await tick();
    ok('n3', tb.data.todoUnknown === false && tb.data.todo === 3, 'qTodo 再读成功：未知撤掉、数照出');
    G.role = 'guest'; mode = 'fail'; tb._coAt = 0; tb.loadTodo(true); await tick();
    ok('n4', tb.data.joinUnknown === true, '客户 qCompanyStaff 读失败：joinUnknown');
    ok('n5', /todo > 0 && !todoUnknown\}\}">\{\{todo >/.test(tw) && /todoApprove > 0 && !todoUnknown/.test(tw) && /todoJoin > 0 && !joinUnknown/.test(tw), 'wxml：未知时三个角标都不出');
  }

  // ③ myplan
  {
    const store = {}; let def = null, mode = 'fail';
    store.FAKE_SNAP = { t: Date.now(), d: { plans: [{ _id: 'p1', live: true }], cntAll: 1, sumW: '1.000', cntLive: 1 } };
    load('pages/myplan/index.js', {
      'draft.js': { snapKey: () => 'FAKE_SNAP' },
      'api.js': { call: () => mode === 'fail' ? Promise.reject(new Error('FAKE_DOWN')) : Promise.resolve([]), dropCache: () => {}, alert: () => {} }
    }, { Page: d => { def = d; }, getApp: () => ({ globalData: {} }), wx: mkWx(store), getCurrentPages: () => [] });
    const pg = inst(def); pg._cardStats = () => {}; pg.applyTodoLocate = () => {};
    pg.snapShow();
    ok('n6', pg.data.staleTip === '正在更新…' && pg.data.plans.length === 1, '铺快照：「正在更新…」');
    try { pg.load(); } catch (e) { /* 依赖桩不全时 load 同步抛：下面判不过 */ }
    await tick(); await tick();
    ok('n7', pg.data.staleTip === '缓存中' && pg.data.plans.length === 1, '拉新失败、旧内容在：「缓存中」（现 ' + JSON.stringify(pg.data.staleTip) + '）');
    const mw = src('pages/myplan/index.wxml');
    ok('n8', /wx:if="\{\{staleTip\}\}"[^>]*>\{\{staleTip\}\}/.test(mw) && fs.readFileSync(path.join(MP, 'pages/list-tool/pg-myplan/index.wxml'), 'utf8').indexOf('{{staleTip}}') >= 0, 'wxml 出标记行（pg-myplan 同步）');
  }

  // ④ inventory
  {
    let def = null, mode = 'ok';
    load('pages/inventory/index.js', {
      'api.js': { call: a => a === 'qBoot' ? (mode === 'fail' ? Promise.reject(new Error('FAKE_DOWN')) : Promise.resolve({ orders: [], prices: [], config: {} })) : Promise.resolve({}), dropCache: () => {}, alert: () => {}, modal: () => {} },
      'role.js': { getRole: () => 'keeper', isPurchase: () => false, isKeeper: () => true },
      'draft.js': { aiKey: () => 'K' }, 'price.js': { expandPrices: x => x }, 'fmt.js': { today: () => '2026-10-04' }, 'config.js': { FUND_WARN: 0.9 }
    }, { Page: d => { def = d; }, getApp: () => ({ globalData: {} }), wx: mkWx({}), getCurrentPages: () => [] });
    const pg = inst(def); pg.build = () => {};
    mode = 'fail'; await pg.load();
    ok('n9', !!pg.data.error && !pg.data.staleAt, '从没读成功过：读取失败帧（error），不出「数据截至」');
    mode = 'ok'; await pg.load();
    mode = 'fail'; await pg.load();
    ok('n10', !pg.data.error && /^\d\d-\d\d \d\d:\d\d$/.test(pg.data.staleAt) && pg.data.loading === false, '读成功过再失败：内容留着、「数据截至 ' + pg.data.staleAt + '」');
    mode = 'ok'; await pg.load();
    ok('n11', pg.data.staleAt === '' && !pg.data.error, '再读成功：撤掉「数据截至」');
    const iw = src('pages/inventory/index.wxml');
    ok('n12', /stbar" wx:if="\{\{staleAt && !loading && !error\}\}"[\s\S]{0,120}数据截至 \{\{staleAt\}\}[\s\S]{0,60}bindtap="refreshStale">刷新/.test(iw) && /\{\{staleAt \? 'stale' : ''\}\}/.test(iw), 'wxml：琥珀条＋刷新胶囊、根类 stale 降透明度');
    const ij = src('pages/inventory/index.js');
    // 现代码：旧数据分支先取 aiKey() 再 load()（隔离不同身份的页内旧库存），两函数头与 staleAt 之间还隔着 loading/error 早退一行
    ok('n13', /exportCard\(\) \{\n[^\n]*\n\s*if \(this\.data\.staleAt\) \{ const key = aiKey\(\); this\.load\(\)/.test(ij) && /openLookup\(\) \{\n[^\n]*\n\s*if \(this\.data\.staleAt\) \{ const key = aiKey\(\); this\.load\(\)/.test(ij), '旧数据时导出、批量查先刷新');
  }

  // ⑤ __fn 白名单
  {
    const fns = [];
    const box = load('utils/api.js', { 'user.js': {}, 'draft.js': {}, 'curbook.js': { withBook: (a, d) => d } }, { wx: Object.assign(mkWx({}), { cloud: { callFunction: o => { fns.push(o.name); return Promise.resolve({ result: { ok: true, data: 1 } }); } } }), getApp: () => ({ globalData: {} }) });
    const api = box.module.exports;
    const r1 = await api.call('shipImport', { __fn: 'settle' }).then(() => 'ok', e => 'err ' + e.message);
    const r2 = await api.call('FAKE_ACT', { __fn: 'export' }).then(() => 'ok', e => 'err ' + e.message);
    const r3 = await api.call('FAKE_ACT', { __fn: '' }).then(() => 'ok', e => 'err ' + e.message);
    ok('n14', r1 === 'ok' && fns[0] === 'settle', '__fn=settle 照发 settle（' + r1 + '）');
    ok('n15', /^err/.test(r2) && /^err/.test(r3) && fns.length === 1, '__fn 非 settle（export、空串）不发云函数（' + r2 + ' / ' + r3 + '，发出 ' + fns.join(',') + '）');
  }

  // ⑥ todonav
  {
    const store = {}, calls = [], modals = []; let role = 'keeper', prev = false;
    const roleStub = { getRole: () => role, isPreview: () => prev, isTabBarPage: p => p === '/pages/list/index', tabsOf: () => [] };
    const gw = Object.assign(mkWx(store), {
      navigateTo: o => { calls.push(['navigateTo', o.url]); },   // 在途：既不 success 也不 fail（模拟真机跳转耗时）
      redirectTo: o => { calls.push(['redirectTo', o.url]); }, switchTab: o => calls.push(['switchTab', o.url])
    });
    const loc = load('utils/todolocate.js', { 'role.js': roleStub }, { wx: gw, getCurrentPages: () => [] }).module.exports;
    const goM = load('utils/go.js', { 'api.js': { modal: o => modals.push(o) }, 'role.js': roleStub }, { wx: gw }).module.exports;
    const nav = load('utils/todonav.js', { 'role.js': roleStub, 'todolocate.js': loc, 'go.js': goM }, { wx: gw, getCurrentPages: () => [{ route: 'pages/mine/index' }] }).module.exports;
    nav.goTodo('settle', { items: [{ code: 'FAKE_C1' }], n: 1 });
    nav.goTodo('settle', { items: [{ code: 'FAKE_C1' }], n: 1 });
    ok('n16', calls.filter(c => c[0] === 'navigateTo').length === 1, '连点两下：只压一层（' + JSON.stringify(calls) + '）');
    // 跳转失败：提示不带内部地址
    const gw2 = Object.assign(mkWx({}), { navigateTo: o => o.fail({ errMsg: 'navigateTo:fail FAKE' }) });
    const goM2 = load('utils/go.js', { 'api.js': { modal: o => modals.push(o) } }, { wx: gw2 }).module.exports;
    const nav2 = load('utils/todonav.js', { 'role.js': roleStub, 'todolocate.js': loc, 'go.js': goM2 }, { wx: gw2, getCurrentPages: () => [{ route: 'pages/mine/index' }] }).module.exports;
    nav2.goTodo('settle', { items: [{ code: 'FAKE_C2' }], n: 1 });
    const m = modals[modals.length - 1] || {};
    ok('n17', /^没能打开/.test(m.title || '') && !/\/pages\//.test(m.content || ''), '跳转失败出话、不带内部地址（' + (m.content || '无弹框') + '）');
    // 换视角：keeper 落的钥匙，运维预览取不到
    loc.dropLocate('settle', [{ code: 'FAKE_C3' }], 1);
    role = 'admin'; prev = true;
    ok('n19', loc.takeLocate('settle') === null && store.todoLocate === undefined, '换岗位视角：旧钥匙作废并清掉');
    role = 'keeper'; prev = false; loc.dropLocate('settle', [{ code: 'FAKE_C4' }], 1);
    const t = loc.takeLocate('settle');
    ok('n20', t && t.codes[0] === 'FAKE_C4', '同视角照常取到');
  }

  // ⑦ submitFlow
  {
    let now = 1000000, serial = 0; const sent = [];
    const api = { newReqId: () => 'FAKE_REQ_' + (++serial), submit: async (a, d) => { sent.push(d.reqId); return { unknown: true, reqId: d.reqId }; }, modal: () => {} };
    const box = load('utils/submitFlow.js', { 'api.js': api }, { Date: { now: () => now }, wx: {} });
    const f = box.module.exports;
    await f.submitFlow('FAKE_W', { v: 1 }).catch(() => {});
    now += 31 * 60 * 1000;
    await f.submitFlow('FAKE_W', { v: 1 }).catch(() => {});
    ok('n21', sent.length === 2 && sent[0] === sent[1], '结果未明超过 30 分钟：仍用原编号（' + sent.join(' / ') + '）');
    f.clearFlow(); await f.submitFlow('FAKE_W', { v: 1 }).catch(() => {});
    ok('n22', sent[2] !== sent[1], '退出 / 换身份（clearFlow）后不恢复前人的编号');
  }

  if (!MUT) {
    console.log('\n反证（子进程改源码，对应条必须红）');
    const WANT = { M1: ['n1'], M2: ['n2'], M3: ['n5'], M4: ['n7'], M5: ['n10'], M6: ['n15'], M7: ['n16'], M8: ['n17'], M9: ['n19'], M10: ['n21'] };
    for (const k of Object.keys(WANT)) {
      const o = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D870_MUT: k }), encoding: 'utf8' });
      const red = ((o.stdout || '').match(/❌ (n\d+)/g) || []).map(s => s.slice(2));
      const hit = WANT[k].every(x => red.indexOf(x) >= 0);
      ok(k, o.status !== 0 && hit, k + ' ' + MUTS[k][0] + ' → 红 ' + (red.join(',') || ('rc=' + o.status + ' ' + (o.stderr || '').slice(-200))) + (hit ? '' : '（应红 ' + WANT[k].join(',') + '）'));
    }
  }
  console.log(bad === 0 ? '\n✅ d870 全部通过（' + n + ' 条）' : '\n❌ d870 有 ' + bad + ' 处不对（' + (n - bad) + ' 过）');
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error('❌ d870 跑崩', e); process.exit(2); });
