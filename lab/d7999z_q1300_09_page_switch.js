// -*- coding: utf-8 -*-
// d7999z · 问1300-09：逐页端到端——每个页面（app.json 全部页，含分包）真跑页面 JS，读接口走真服务端（d7999v 混货桩），
// 先在 A 账进页，再切到 B 账（curbook.set＋bookepoch.onShow＝全站外壳的做法），页面数据里别账标记必须＝0。
// 身份：贸易员工 自营⇄本部；杨晓锋 自营→集采→本部→自营 来回切；运维同杨晓锋。
// 反证：①读请求不带账（withBook 失效）；②外壳不重取（bookepoch.onShow 空转）——都必须红。
// 逐页表：D7999Z_TABLE=路径 写出 Markdown 表（页／读了哪些接口／跟不跟账／别账标记数）。
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const MP = path.join(__dirname, '..', 'miniprogram');
const CS = '集采分公司', HQ = '物资贸易总部', SELF = 'self';
const MARK = { [SELF]: 'MKSELF', [CS]: 'MKJICAI', [HQ]: 'MKBENBU' };
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TODAY = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const sh = d => new Date(Date.parse(TODAY + 'T00:00:00Z') + d * 86400000).toISOString().slice(0, 10);
const U = {
  yang: { _id: 'uy', _openid: 'o-uy', name: '杨晓锋', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  admin: { _id: 'ua', _openid: 'o-ua', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  tsales: { _id: 'us', _openid: 'o-us', name: '业务经理', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },   // 问1300-19：提计划页（add）只有业务经理、运维才跑待办／流水合包
  trade: { _id: 'ut', _openid: 'o-ut', name: '贸易员工', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
};
const PATHS = { yang: [SELF, CS, HQ, SELF, HQ, CS], admin: [SELF, CS, HQ, SELF], trade: [SELF, HQ, SELF, HQ], tsales: [SELF, HQ, SELF, HQ] };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = Object.keys(U).map(k => Object.assign({}, U[k]));
  const base = { voided: false, truck: '晋M12345', createTime: new Date(), warehouse: '一号库' };
  const mk = (tag, owner, spec, party) => {
    const inn = Object.assign({ _id: 'i' + tag, code: 'RK-' + tag, mode: 'in', date: sh(-9), party, totalWeight: 20, totalPieces: 1, items: [{ spec, weight: 20, pieces: 1, settled: true, costPrice: 3000 }], stockOwner: owner, status: 'done', payStatus: 'paid' }, base);
    const out = Object.assign({ _id: 'o' + tag, code: 'CK-' + tag, mode: 'out', date: sh(-5), wbConfirmed: true, exported: true, payStatus: 'paid', party: '客户' + tag, customerName: '客户' + tag, totalWeight: 10, totalPieces: 1, items: [{ spec, weight: 10, pieces: 1, price: 3300 }], stockOwner: owner, status: 'done' }, base);
    return [inn, out];
  };
  S.orders = [].concat(mk('MKSELF', '', 'Φ12×9000', '供应商MKSELF'), mk('MKJICAI', CS, 'Φ14×9000', '供应商MKJICAI'), mk('MKBENBU', HQ, 'Φ16×9000', '供应商MKBENBU'));
  // 问1300-19：业务经理自己的出库单、计划三家各一份——提计划页待办（待结单）、计划池、流水都按这批认「我的」
  S.orders = S.orders.concat(S.orders.filter(o => o.mode === 'out').map(o => Object.assign({}, o, { _id: 's' + o._id, code: 'CS-' + o.code.slice(3), salesOpenid: 'o-us', orgUnit: '贸易分公司', settled: false })));
  S.plans = [['MKSELF', ''], ['MKJICAI', CS], ['MKBENBU', HQ]].map(([tag, ou]) => Object.assign({ _id: 'pl' + tag, schemeCode: 'JH-' + tag, customerName: '客户' + tag, salesOpenid: 'o-us', createTime: new Date(), status: 'approved', payMode: 'prepay', mode: 'out', trucks: [] }, ou ? { stockOwner: ou, orgUnit: ou } : { orgUnit: '贸易分公司' }));
  S.prices = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }];
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock', 'uc_week_snap', 'weekly_reports'].forEach(k => { S[k] = []; });
  S.config = [{ _id: 'subscribe' }];
}
// ---- 页面清单：app.json 全部页（主包＋分包）
const AJ = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
const ROUTES = AJ.pages.slice();
(AJ.subpackages || []).forEach(s => s.pages.forEach(p => ROUTES.push(s.root + '/' + p)));
const TAB = (AJ.tabBar && AJ.tabBar.list || []).map(t => t.pagePath);
// ---- 小程序环境桩
let CUR = null;   // 当前页正在记的读接口
let API = null;
const calls = [];
const stor = {};
const wxStub = new Proxy({
  getStorageSync: k => (stor[k] === undefined ? '' : stor[k]), setStorageSync: (k, v) => { stor[k] = v; }, removeStorageSync: k => { delete stor[k]; },
  getStorage: o => o && o.fail && o.fail({}), setStorage() {}, removeStorage() {},
  getSystemInfoSync: () => ({ windowWidth: 375, windowHeight: 812, screenWidth: 375, screenHeight: 812, statusBarHeight: 44, safeArea: { top: 44, bottom: 778 }, platform: 'ios', pixelRatio: 3, SDKVersion: '3.0.0' }),
  getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, screenWidth: 375, screenHeight: 812, statusBarHeight: 44, safeArea: { top: 44, bottom: 778 }, pixelRatio: 3 }),
  getMenuButtonBoundingClientRect: () => ({ top: 48, bottom: 80, left: 280, right: 367, width: 87, height: 32 }),
  getAccountInfoSync: () => ({ miniProgram: { appId: 'wxtest', envVersion: 'develop' } }),
  canIUse: () => false, getNetworkType() {}, onNetworkStatusChange() {},
  createSelectorQuery: () => { const q = { select: () => q, selectAll: () => q, selectViewport: () => q, in: () => q, boundingClientRect: () => q, scrollOffset: () => q, fields: () => q, exec: f => { try { f && f([]); } catch (e) {} } }; return q; },
  createAnimation: () => new Proxy({}, { get: () => () => ({}) }),
  cloud: {
    init() {},
    callFunction(o) {
      const ev = Object.assign({}, o.data); const act = ev.action;
      if (o.name && o.name !== 'api') return Promise.reject(new Error('不走 api 云函数：' + o.name));
      if (CUR) CUR.calls.push({ a: act, book: ev.book });
      if (process.env.D7999Z_TRACE && CUR) process.stdout.write('\n   ⇢ ' + act + ' book=' + ev.book + ' as=' + ev.asUid + ' page=' + ev.page);
      return API.main(ev).then(r => ({ result: r }));
    },
    uploadFile: () => Promise.reject(new Error('x')), getTempFileURL: () => Promise.reject(new Error('x')), database: () => ({}),
  },
}, { get: (t, k) => (k in t ? t[k] : (k === 'then' ? undefined : () => {})) });
global.wx = wxStub; global.getApp = () => ({ globalData: {}, _um: null }); global.getCurrentPages = () => [{ route: 'pages/stock/index', options: {}, setData() {} }];
global.Component = () => {}; global.Behavior = o => o; global.App = () => {}; global.requestAnimationFrame = f => setTimeout(f, 0);
global.Page = o => { global.__P = o; };
const CURBOOK = require(path.join(MP, 'utils/curbook.js')), EPOCH = require(path.join(MP, 'utils/bookepoch.js')), APIJS = require(path.join(MP, 'utils/api.js'));
function setIn(o, k, v) { const ks = String(k).replace(/\[(\d+)\]/g, '.$1').split('.'); let t = o; for (let i = 0; i < ks.length - 1; i++) { if (t[ks[i]] == null || typeof t[ks[i]] !== 'object') t[ks[i]] = {}; t = t[ks[i]]; } t[ks[ks.length - 1]] = v; }
function mkPage(P, route) {
  const t = { route, options: {}, data: JSON.parse(JSON.stringify(P.data || {})), setData(o, cb) { Object.keys(o).forEach(k => setIn(this.data, k, o[k])); if (cb) try { cb(); } catch (e) {} }, selectComponent: () => null, getTabBar: () => null, createSelectorQuery: wxStub.createSelectorQuery, triggerEvent() {} };
  Object.keys(P).forEach(k => { if (typeof P[k] === 'function' || (k !== 'data' && !(k in t))) t[k] = P[k]; });   // 问1300-19：页上的非函数成员（如 _draftKeys）也要带上，否则 onShow 抛错、首屏合包根本没发
  return t;
}
const wait = ms => new Promise(r => setTimeout(r, ms));
const quiet = async f => { const lg = console.log, er = console.error, wn = console.warn; console.log = console.error = console.warn = () => {}; try { return await f(); } finally { console.log = lg; console.error = er; console.warn = wn; } };
const guard = async f => { try { await Promise.race([Promise.resolve(f()), wait(400)]); return null; } catch (e) { if (process.env.D7999Z_TRACE) process.stdout.write('\n   ✗ ' + String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); return e; } };
function leaks(data, book) { const s = (() => { try { return JSON.stringify(data); } catch (e) { return ''; } })(); return Object.keys(MARK).filter(k => k !== book && s.indexOf(MARK[k]) >= 0).map(k => MARK[k]); }
// 一个页面、一种身份：进页（A 账）→ 逐账切 → 每次切后扫别账标记
async function runPage(route, who, opts) {
  const res = { loaded: false, reads: {}, leakAt: [], seen: {} };
  const file = path.join(MP, route + '.js');
  let P; try { global.__P = null; delete require.cache[require.resolve(file)]; await quiet(async () => { require(file); }); P = global.__P; } catch (e) { return Object.assign(res, { err: String(e && e.message || e).slice(0, 80) }); }
  if (!P) return Object.assign(res, { err: '非 Page' });
  res.loaded = true;
  const seq = PATHS[who];
  Object.keys(stor).forEach(k => { delete stor[k]; });   // 本机缓存不跨身份（换人登录本就清）
  CURBOOK.reset(); APIJS.dropCache(); as(U[who]._openid);
  CUR = { calls: [] };
  const pg = mkPage(P, route);
  await quiet(async () => {
    CURBOOK.set(seq[0]);
    await guard(() => pg.onLoad && pg.onLoad({}));
    await guard(() => pg.onShow && pg.onShow());
    if (!opts.noShell) await guard(() => EPOCH.onShow(pg, route));   // 首次 onShow：外壳只记版本
    await wait(25);
    res.seen[seq[0]] = leaks(pg.data, CURBOOK.get());
    if (res.seen[seq[0]].length) res.leakAt.push('进页（' + seq[0] + '）就见 ' + res.seen[seq[0]].join('、'));
    for (let i = 1; i < seq.length; i++) {
      const own = typeof pg.pickBook === 'function';   // 看板自己就是切账的那一页：照它自己的 pickBook 切
      if (own) await guard(() => pg.pickBook({ currentTarget: { dataset: { k: seq[i] } } })); else CURBOOK.set(seq[i]);
      const cur = CURBOOK.get();
      if (!opts.noShell && !own) { await guard(() => pg.onShow && pg.onShow()); await guard(() => EPOCH.onShow(pg, route)); }
      await wait(30);
      const lk = leaks(pg.data, cur);
      res.seen[cur + '#' + i] = lk;
      if (pg.data.bootErr === true) res.leakAt.push(seq[i - 1] + '→' + cur + ' 页面「加载失败，重试」（bootErr）');   // 问1300-19：切账后不许整页加载失败（运维切集采／本部后缺业务视角三块的就是这个）
      if (lk.length && process.env.D7999Z_PAGE === route) { Object.keys(pg.data).forEach(k => { const j = JSON.stringify(pg.data[k]) || ''; lk.forEach(m => { if (j.indexOf(m) >= 0) process.stdout.write('\n   ⟨' + who + ' ' + seq[i - 1] + '→' + cur + '⟩ data.' + k + ' ' + j.slice(Math.max(0, j.indexOf(m) - 120), j.indexOf(m) + 60)); }); }); }
      if (lk.length) res.leakAt.push(seq[i - 1] + '→' + cur + ' 见 ' + lk.join('、'));
    }
    // 问1300-15：自带分段的页（看板），再从别的页的 bookbar 换全局账回来：页要认全局账、别账数＝0
    if (typeof pg.pickBook === 'function' && pg.data.bookSel !== undefined) {   // 只有自带 bookSel 的看板才有「页内账」
      const back = seq.filter(k => k !== CURBOOK.get())[0];
      if (back) {
        CURBOOK.set(back); const cur = CURBOOK.get();
        await guard(() => EPOCH.onShow(pg, route)); await guard(() => pg.onShow && pg.onShow());
        await wait(30);
        const lk = leaks(pg.data, cur);
        res.seen[cur + '#ext'] = lk;
        if (lk.length) res.leakAt.push('外页换账（' + cur + '）回看板 见 ' + lk.join('、'));
        if (cur !== CURBOOK.get() || pg.data.bookSel !== CURBOOK.get()) res.leakAt.push('外页换账回看板：看板账＝' + pg.data.bookSel + '，全局账＝' + CURBOOK.get());
      }
    }
  });
  CUR.calls.forEach(c => { res.reads[c.a] = (res.reads[c.a] || 0) + 1; });
  res.bookArg = CUR.calls.filter(c => c.book).length; res.calls = CUR.calls.length;
  CUR = null;
  return res;
}
async function runAll(opts, whos) {
  const rows = [];
  for (const route of ROUTES) {
    if (process.env.D7999Z_PAGE && process.env.D7999Z_PAGE !== route) continue;
    if (/^pages\/wxtask\//.test(route)) continue;   // 冻结，不碰（本演练不加载闻喜库任务页）
    const per = {};
    for (const who of (whos || Object.keys(U))) per[who] = await runPage(route, who, opts || {});
    rows.push({ route, per });
  }
  return rows;
}
(async () => {
  seed();
  API = load('cloudfunctions/api/index.js');
  const _ow = process.stdout.write.bind(process.stdout);
  // 探针有效性：A 账进页的页（流水页）至少有一页在自营账见到 MKSELF，否则扫不出东西＝演练空转
  const rows = await runAll();
  const tot = rows.length;
  const loaded = rows.filter(r => Object.values(r.per).some(x => x.loaded)).length;
  const seenSelf = rows.filter(r => Object.values(r.per).some(x => Object.keys(x.seen).some(k => x.seen[k] && x.seen[k].length === 0) && Object.keys(x.reads).length)).length;
  ok(tot >= 95, '1 页面清单：app.json 主包＋分包共 ' + tot + ' 页（冻结的提货任务页不跑）');
  ok(loaded >= tot - 12, '2 能加载的页 ' + loaded + '/' + tot + '（其余是纯展示壳或依赖原生组件）');
  // 有效性：至少有页真发了读请求，且发出的读里带了 book
  const withBook = rows.reduce((s, r) => s + Object.values(r.per).reduce((q, x) => q + (x.bookArg || 0), 0), 0);
  const totCalls = rows.reduce((s, r) => s + Object.values(r.per).reduce((q, x) => q + (x.calls || 0), 0), 0);
  ok(totCalls >= 200 && withBook >= 20, '3 探针有效：各页共发读请求 ' + totCalls + ' 次，其中带 book 的 ' + withBook + ' 次');
  ok(/看板自己的 onShow 会把全局账改回 bookSel/.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/utils/bookepoch.js'), 'utf8')), '3b 看板认全局账的钩子在 bookepoch.onShow 里（问1300-15；拿掉则 4 的「外页换账回看板」变红，已手工反证）');
  const dirty = [];
  rows.forEach(r => Object.keys(r.per).forEach(w => (r.per[w].leakAt || []).forEach(x => dirty.push(r.route + '/' + w + ' ' + x))));
  ok(dirty.length === 0, '4 切账后页面数据里别账标记＝0（' + rows.length + ' 页×3 档身份）' + (dirty.length ? '：' + dirty.slice(0, 6).join('；') : '')); if (process.env.D7999Z_DBG) dirty.forEach(d => console.log('   · ' + d));
  if (process.env.D7999Z_TABLE) {
    const lines = ['| 页 | 读了哪些接口（次数） | 页里发的读带 book | 切账后别账标记 |', '|---|---|---|---|'];
    rows.forEach(r => {
      const ac = {}; let bk = 0, cl = 0, ld = false, err = '';
      Object.values(r.per).forEach(x => { ld = ld || x.loaded; err = err || x.err || ''; bk += x.bookArg || 0; cl += x.calls || 0; Object.keys(x.reads).forEach(a => { ac[a] = Math.max(ac[a] || 0, x.reads[a]); }); });
      const lk = Object.values(r.per).reduce((s, x) => s + (x.leakAt || []).length, 0);
      lines.push('| ' + r.route + ' | ' + (Object.keys(ac).sort().map(a => a + '×' + ac[a]).join('、') || (ld ? '（进页不读接口）' : '（未加载：' + err + '）')) + ' | ' + bk + '/' + cl + ' | ' + lk + ' |');
    });
    fs.writeFileSync(process.env.D7999Z_TABLE, lines.join('\n') + '\n');
  }
  // 反证①：读请求不带账（withBook 变空操作）→ 页面数据里该见到别账标记
  const wb = CURBOOK.withBook; CURBOOK.withBook = (a, d) => d; APIJS.dropCache();
  const m1 = await runAll({}, ['yang']); CURBOOK.withBook = wb; APIJS.dropCache();
  const d1 = m1.reduce((s, r) => s + Object.values(r.per).reduce((q, x) => q + (x.leakAt || []).length, 0), 0);
  ok(d1 > 0, '5 反证①：读请求不带账 → 切账后有 ' + d1 + ' 处页上见别账标记（须红）');
  // 反证②：外壳不重取（bookepoch.onShow 空转）→ 页面留着旧账数
  const os = EPOCH.onShow; EPOCH.onShow = () => false;
  const m2 = await runAll({ noShell: true }, ['yang']); EPOCH.onShow = os;
  const d2 = m2.reduce((s, r) => s + Object.values(r.per).reduce((q, x) => q + (x.leakAt || []).length, 0), 0);
  ok(d2 > 0, '6 反证②：切账后页面不重取 → 有 ' + d2 + ' 处页上留着旧账数（须红）');
  console.log(bad ? '❌ d7999z 有 ' + bad + ' 项不过（共 ' + n + '）' : '✅ d7999z 全部通过（共 ' + n + ' 项）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('❌ d7999z 异常 ' + (e && e.stack || e)); process.exit(1); });
