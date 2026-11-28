// 问499 用户令改看板，审核 11-03 准重钉：pages/stock 钉点 f5576201 → b8412abe3（看板丙甲），只换基线，判据不变
// 2026-10-29 问108-P4 补齐（问155-02）：看板 wxml／wxss 基线 f73ae50d → 55538a5d（只动 kmask 半屏 kx* 块，首屏零差异，见 d3842／d3855），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d2290 · 2026-10-17 小程序加载提速（开屏去 1.2 秒下限＋预发 qBoot、在途共用、preloadRule、名录 60 秒缓存、xlsx 惰性、保活触发、boardSnap 异步写）
//   写死的证据：welcome/index.js 原 `Math.max(0, 1200 - ...)` 人为停 1.2 秒；api loadPeople 每请求读全 users；index.js 顶层同步 require xlsx；app.json 无 preloadRule。
//   闻喜库那一路（role==='wenxi' → wxtask）等待时长、跳转、不预发——与基线逐字一致。
//   反证：D2290_MUT 内存替换，逐条撤掉后本演练必须变红。
// 用法：node lab/d2290_load_speed.js
const fs = require('fs'), path = require('path'), vm = require('vm'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D2290_MUT ? JSON.parse(process.env.D2290_MUT) : null;
const rd = f => { let t = fs.readFileSync(path.join(ROOT, f), 'utf8'); (MUT ? MUT.list : []).forEach(u => { if (u.file === f) { if (t.indexOf(u.from) < 0) { console.log('反证锚点没找到：' + f); process.exit(3); } t = t.split(u.from).join(u.to); } }); return t; };
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const tick = () => new Promise(r => setImmediate(r));

async function main() {
  // ---------- 1 开屏 ----------
  const W = 'miniprogram/pages/welcome/index.js';
  function runWelcome(me) {
    const calls = [], timers = [], navs = [], pending = [];
    let page = null;
    const store = {};
    const wxs = { getStorageSync: k => store[k], setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; }, reLaunch: o => navs.push(['reLaunch', o.url]), switchTab: o => navs.push(['switchTab', o.url]), navigateTo: o => navs.push(['navigateTo', o.url]), cloud: {}, getAccountInfoSync: () => ({ miniProgram: {} }), nextTick: f => f(), getSystemInfoSync: () => ({}) };
    const base = path.join(ROOT, 'miniprogram/pages/welcome');
    const req = p => {
      if (p === '../../utils/api.js') return { call: (a, d) => { calls.push([a, d]); return Promise.resolve({}); } };
      if (p === '../../utils/user.js') return { fetchMe: () => Promise.resolve(me), signedIn: u => !!u && u.status === 'active' && u.loggedOut !== true, needPhone: () => false };
      if (p === '../../utils/intent.js') return { peek: () => null, lastExpired: () => '', clearAll() {}, make() {}, fromQuery: () => null };
      const full = path.resolve(base, p);
      return require(full);
    };
    const sandboxWx = wxs;
    const ctx = { module: { exports: {} }, require: req, wx: sandboxWx, getApp: () => ({ globalData: {} }), Page: o => { page = o; }, console, setTimeout: (f, ms) => { timers.push(ms); pending.push(f); return 0; }, Date, Promise, Math, Object, Array, JSON, String, Number, Error, decodeURIComponent, getCurrentPages: () => [] };
    global.wx = sandboxWx;
    vm.runInNewContext(rd(W), ctx, { filename: W });
    page.data = Object.assign({}, page.data);
    page.setData = function (o) { Object.assign(this.data, o); };
    page.nav = function (m, u) { navs.push([m, u]); };
    page.decide(me, Date.now());
    pending.forEach(f => f());
    return { calls, timers, navs };
  }
  const keeper = { status: 'active', role: 'keeper', name: 'K', phoneVerified: true };
  const a = runWelcome(keeper);
  ok('A1', a.timers.length === 1 && a.timers[0] <= 200, '正常进入（库管）等待 ' + a.timers[0] + 'ms，不再停 1200ms');
  ok('A2', a.calls.length === 1 && a.calls[0][0] === 'qBoot' && /^\d{4}-\d\d-01$/.test(a.calls[0][1].start) && a.calls[0][1].today, 'me 返回即预发 qBoot 一次（参数 start/end/today）');
  // 参数与看板 monthRange() 逐字一致（共用在途的前提）
  const st = rd('miniprogram/pages/stock/index.js');
  const mr = st.slice(st.indexOf('function monthRange()'), st.indexOf('const MODE_TEXT'));
  const fmt = require(path.join(ROOT, 'miniprogram/utils/fmt.js'));
  const mrv = new Function('fmtToday', mr + '; return monthRange();')(fmt.today);
  ok('A3', a.calls[0][1].start === mrv[0] && a.calls[0][1].end === mrv[1] && a.calls[0][1].today === fmt.today() && JSON.stringify(Object.keys(a.calls[0][1])) === '["start","end","today"]', '预发参数与看板 load 的 qBoot 参数（键序、值）一致：' + JSON.stringify(a.calls[0][1]));
  const pend = runWelcome({ status: 'pending', role: 'keeper' });
  ok('A2b', a.navs.length === 1 && a.navs[0][1] === '/pages/stock/index', '库管等待结束后照常 switchTab 到看板');
  ok('A4', pend.timers[0] >= 1100 && pend.calls.length === 0, '待审批（异常路径）保留原等待 ' + pend.timers[0] + 'ms，不预发');
  const wx0 = runWelcome({ status: 'active', role: 'wenxi', name: 'W', phoneVerified: true });
  ok('A5', wx0.timers[0] >= 1100 && wx0.calls.length === 0 && JSON.stringify(wx0.navs) === '[["reLaunch","/pages/wxtask/index"]]', '闻喜库：等待 ' + wx0.timers[0] + 'ms（原 1200 下限）、不预发任何东西');
  // 闻喜库分支与基线逐字
  const base = cp.execSync('git show 261509da:' + W, { cwd: ROOT, encoding: 'utf8' });
  const cur = rd(W);
  const wxLines = s => s.split('\n').filter(l => /wxtask|role === 'wenxi'/.test(l));
  const bl = wxLines(base);
  ok('A6', bl.length >= 2 && bl.every(l => cur.split('\n').indexOf(l) >= 0), '基线里 ' + bl.length + ' 行闻喜库分支（跳 wxtask、routeIntent 清意图）在现版逐字存在');
  const say0 = s => (s.match(/this\.say\([^\n]*/g) || []).join('\n');
  // 2026-10-26 问127（3bc1bfe4，去「·」串）：只把两处身份行「已启用 · 已退出／已启用 · 手机号未验证」等价映射成「，」，其余 say 文案仍逐字比
  const sayMap = s => s.replace("'身份：已启用 · 已退出'", "'身份：已启用，已退出'").replace("'身份：已启用 · 手机号未验证'", "'身份：已启用，手机号未验证'");
  ok('A7', sayMap(say0(base)) === say0(cur), 'say() 全部调用文案与基线逐字一致');
  let wxDiff = '1';
  // 2026-10-17 审核：e1f22abc（d720）按用户令删看板车流块 .lanek 死样式 4 行，看板 wxss 改比 e1f22abc；其余仍比 261509da
  // 2026-10-25 问107-06 只换基线（判定条件不变）：看板 wxml／wxss 起点 261509da／e1f22abc → 4b12ea39（问099 d792d88d 规格结存零库存不显示＋问093-6 6db513b0 用价对账展开区，均为用户令，台账有号；261509da..e1f22abc 对 index.wxml 零差异）；wxtask、role.js 仍比 261509da。
  // 10-25 审核：看板 pages/stock 基线换到 8651d34b——之后再无改动；此前差异只有问099、问093-6、问108-41、问093-6-02、问108-13/14/15 五件合法改看板，只换基线，wxtask／role.js 照旧，判定不变
// 2026-10-25 问108-16／问108-18（用户看过预览说开工）：pages/stock 基线 8651d34b → ba324e88，只换基线、判定条件不变。差异只有规格结存点开五格（srow 外包 sblk、箭头、.sxg 五格、.stg 小签、.ust 未结算四格＋原胶囊条件加 !pendStat）、资金卡展开区按规格行块迁走（.gb 删）、js 加 specOpen／pendStat／toggleSpec 与 specsShow 挂 rc、wxss 增删对应样式；看板首屏 hero／KPI／fbcard／grid、闻喜库、ROLE_TABS 零差异。
  // 问583：重钉，看板 wxml／wxss 钉点 b8412abe3 → 694f45689，因问548/549/550/564 用户点名改看板 stock 页（提交 0a989821d adaeb4d29 56035a3ff 694f45689），判据不变（零差异）
  // 问595②：重钉，前钉 694f45689，因用户令「不要均价，还是先进先出」去看板规格结存展开区「账本均价」列改 stock 页（提交 0d738caae），只换基线，判据不变
  // 2026-11-15 问1081-45-14：看板 wxml／wxss 起点 0d738caae → 候选钉点 _stock_pin.BASE（其间 41 笔提交→编号见 lab/_stock_pin.js REG，d7580 守门），判据不变（零差异）
  try { wxDiff = (require('./_wx1017.js').only1017('261509da') ? '' : cp.execSync('git diff 261509da -- miniprogram/pages/wxtask', { cwd: ROOT, encoding: 'utf8' })) + (require('./_role1184b.js').zeroOrCuststock('261509da') ? '' : cp.execSync('git diff 261509da -- miniprogram/utils/role.js', { cwd: ROOT, encoding: 'utf8' })) +   // 问1184-02：role.js 只放行「删 T.custstock 那一行」，别的差异照红
     cp.execSync('git diff ' + require('./_stock_pin.js').BASE + ' -- miniprogram/pages/stock/index.wxml miniprogram/pages/stock/index.wxss', { cwd: ROOT, encoding: 'utf8' }); } catch (e) {}
  ok('A8', wxDiff === '', 'wxtask、看板 wxml/wxss、role.js 相对基线零差异（custom-tab-bar 问084-⑪ 起改比 c5bebaf9，见 d2563）');

  // ---------- 2 api.js 在途共用 ----------
  function loadApi() {
    let n = 0, resolvers = [];
    const wxs = { cloud: { callFunction: o => { n++; return new Promise(r => resolvers.push(() => r({ result: { ok: true, data: o.data.action === 'qList' ? [1, 2] : { v: n } } }))); }, }, getRandomValues: undefined, getAccountInfoSync: () => ({ miniProgram: {} }), showModal() {}, reLaunch() {}, getSetting() {} };
    global.wx = wxs; global.getApp = () => ({ globalData: {} }); global.getCurrentPages = () => [];
    const m = { exports: {} };
    vm.runInNewContext(rd('miniprogram/utils/api.js'), { module: m, exports: m.exports, require: p => require(path.resolve(ROOT, 'miniprogram/utils', p)), wx: wxs, getApp: global.getApp, getCurrentPages: () => [], console, Promise, Date, Object, Array, JSON, String, Math, Error, Uint8Array, setTimeout, clearTimeout }, { filename: 'api.js' });
    return { api: m.exports, count: () => n, flush: () => resolvers.splice(0).forEach(f => f()) };
  }
  {
    const A = loadApi();
    const p1 = A.api.call('qBoot', { start: 's', end: 'e', today: 't' }), p2 = A.api.call('qBoot', { start: 's', end: 'e', today: 't' });
    ok('B1', A.count() === 1, '同一读动作（同参数）在途：只打 1 次云函数（实际 ' + A.count() + '）');
    A.flush(); const [r1, r2] = await Promise.all([p1, p2]);
    ok('B2', r1 && r2 && r1.v === r2.v, '两个调用方拿到同一结果');
    const p3 = A.api.call('qBoot', { start: 's', end: 'e', today: 'other' }); ok('B3', A.count() === 2, '参数不同不共用'); A.flush(); await p3;
    const q1 = A.api.call('qList', {}), q2 = A.api.call('qList', {}); A.flush(); const [x1, x2] = await Promise.all([q1, q2]);
    ok('B4', Array.isArray(x1) && x1 !== x2, '数组结果给副本（不共享引用）');
    const t1 = A.api.call('qBoot', { z: 1 }); A.flush(); await t1; const c0 = A.count(); await A.api.call('qBoot', { z: 1 });
    ok('B5', A.count() === c0, '完成后走原有 12 秒缓存，不重打');
  }

  // ---------- 3 preloadRule ----------
  const app = JSON.parse(rd('miniprogram/app.json'));
  const pr = app.preloadRule;
  ok('C1', !!pr && Object.keys(pr).length >= 5 && !pr['pages/stock/index'], 'app.json 有 preloadRule，含其他主 tab 页，且看板首屏不再触发（问084-⑪）：' + Object.keys(pr || {}).join('、'));
  const roots = {}; (app.subpackages || []).forEach(s => { roots[s.root] = s; });
  const dirBytes = d => { let t = 0; (function w(x) { fs.readdirSync(x, { withFileTypes: true }).forEach(e => { const p = path.join(x, e.name); if (e.isDirectory()) w(p); else t += fs.statSync(p).size; }); })(path.join(ROOT, 'miniprogram', d)); return t; };
  let allReal = !!pr, within = !!pr, pagesReal = !!pr, netAll = !!pr, maxB = 0;
  Object.keys(pr || {}).forEach(pg => {
    if (app.pages.indexOf(pg) < 0) pagesReal = false;
    const r = pr[pg]; if (r.network !== 'all') netAll = false;
    let sum = 0; (r.packages || []).forEach(k => { if (!roots[k] || !fs.existsSync(path.join(ROOT, 'miniprogram', k))) allReal = false; else sum += dirBytes(k); });
    maxB = Math.max(maxB, sum); if (sum > 2 * 1024 * 1024) within = false;
  });
  ok('C2', allReal && pagesReal, 'preloadRule 的页面都在 pages 里、引用的分包都真实存在于 subpackages 与磁盘');
  ok('C3', within, '每页预下载合计（按源码字节估）最大 ' + (maxB / 1024).toFixed(0) + 'KB ≤ 2048KB'); ok('C4', netAll, 'network 均为 all');
  // 2026-10-17 Q10 已定新增分包 pages/aiexam（wrong、detail）：基线只登记它这一项；去掉它后分包必须与基线逐项一致，别的页挪动、增删仍红
  const baseApp = JSON.parse(cp.execSync('git show 261509da:miniprogram/app.json', { cwd: ROOT, encoding: 'utf8' }));
  // 2026-10-26 问117：aimem 再点名 toolset、moretools 两页（我的页工具精简二级页），写法同 perm／gate／pref，aimem 里其余页逐项比

  // 2026-10-24 审核：问088 已定落地新增 15 页（f088g 7080cba9、saleinvoice/draft 712c396a、aiqc 50fe3c95、aiask/hist/sess 8311343c、remindcfg 50a2a8c0、aimem/perm 78fb8cc4、aimem/gate 4296f23e、aigrant／recap 606165e4、docedit c921117c、opsfix/patrol 9066a47a、marketref a0e24a86、plandraft d23720e3）。逐页点名、各恰好一份；新分包页清单逐字一致；剔掉这 15 页后其余照旧逐项比，别的增删仍红
  const ADD088 = [['pages/f088g', 'cust/index', 1], ['pages/f088g', 'contract/index', 1], ['pages/f088g', 'talk/index', 1], ['pages/saleinvoice', 'draft/index', 0], ['pages/aiqc', 'index', 1], ['pages/aiask', 'hist/sess/index', 0], ['pages/remindcfg', 'interview', 0], ['pages/remindcfg', 'draft', 0], ['pages/aimem', 'perm', 0], ['pages/aimem', 'gate', 0], ['pages/aimem', 'pref', 0], ['pages/aimem', 'toolset', 0], ['pages/aimem', 'moretools', 0], ['pages/aigrant', 'index', 1], ['pages/recap', 'index', 1], ['pages/docedit', 'index', 1], ['pages/opsfix', 'patrol', 0], ['pages/opsfix', 'plancols', 0], ['pages/opsfix', 'expert', 0], ['pages/list-tool', 'index', 1], ['pages/marketref', 'index', 1], ['pages/plandraft', 'index', 1], ['pages/aitrade', 'remind', 0]];
  // 2026-10-25 问088补 L315：再点名 pages/aimem/pref（偏好页，aimem 里恰好一份，其余页逐项比）
  // 2026-10-24：再点名 pages/aitrade/remind（a82934ed J05 独立提醒页，预览 编号预览-20261015/J/J05-有变化才提醒，台账问014／问085-y3），aitrade 里恰好一份，其余页逐项比
  // 问583：重钉，ADD088 再点名 pages/opsfix/plancols（已有分包 opsfix 新增一页；问561 用户点名需求表列名运维可改，提交 083eaa6b8），opsfix 里恰好一份，其余页逐项比，别的增删仍红
  // 2026-11-15 问1081-45-18：再点名两项——pages/opsfix/expert（问981 Muse 专家观点运维下架页，6deab62f8）、分包 pages/list-tool（问837 看这个规格出入库的流水二级页孪生分包，f76859211，用户 11-09 真机图原话）；各恰好一份，别的增删仍红
  const NEW088 = {}; ADD088.forEach(a => { if (a[2]) (NEW088[a[0]] = NEW088[a[0]] || []).push(a[1]); });
  const add088Ok = ADD088.every(a => { const e = (app.subpackages || []).filter(s => s.root === a[0]); return e.length === 1 && e[0].pages.filter(x => x === a[1]).length === 1; })
    && Object.keys(NEW088).every(r => { const e = (app.subpackages || []).filter(s => s.root === r); return e.length === 1 && JSON.stringify(e[0].pages) === JSON.stringify(NEW088[r]); });
  // 问736 1334f152d：物采结算页 pages/settle/index 整页由主包挪进分包 pages/settle（仅 index 一页）；只登记这一次确切搬家：主包 pages 去掉该页后须与基线逐项相等、分包恰为 ['index']，否则不放行、照旧红
  const settleSub = (app.subpackages || []).filter(s => s.root === 'pages/settle');
  const settleMoved = baseApp.pages.indexOf('pages/settle/index') >= 0 && app.pages.indexOf('pages/settle/index') < 0 && JSON.stringify(baseApp.pages.filter(x => x !== 'pages/settle/index')) === JSON.stringify(app.pages) && settleSub.length === 1 && JSON.stringify(settleSub[0].pages) === '["index"]' && !baseApp.subpackages.some(s => s.root === 'pages/settle');
  const appPagesN = settleMoved ? baseApp.pages.slice() : app.pages;
  const appSub = (app.subpackages || []).filter(s => !NEW088[s.root] && !(settleMoved && s.root === 'pages/settle')).map(s => { const drop = ADD088.filter(a => !a[2] && a[0] === s.root).map(a => a[1]); return drop.length ? Object.assign({}, s, { pages: s.pages.filter(x => drop.indexOf(x) < 0) }) : s; });
  const AIEXAM = { root: 'pages/aiexam', pages: ['wrong', 'detail'] };
  // 2026-10-18 集成合并：m1017-aipage 已定新增 pages/aiask/snap/index（P84 拍单据页，d1881 同样点名放行）；只点名这一页，且 aiask 里必须恰好一份，别的页增删仍红
  const SNAPPG = 'snap/index';
  const aiaskE = appSub.filter(s => s.root === 'pages/aiask');
  const snapOnce = aiaskE.length === 1 && aiaskE[0].pages.filter(x => x === SNAPPG).length === 1;
  // 2026-10-18 问085：34c29aba 外部单位寄存 W00～W12 已定新增分包 pages/ext（6 页），只点名这一项且页清单逐字一致，别的增删仍红
  const EXT = { root: 'pages/ext', pages: ['mine/index', 'mybill/index', 'admin/index', 'unit/index', 'fee/index', 'est/index', 'plan/index'] };
  const extEntries = appSub.filter(s => s.root === 'pages/ext');
  const extOk = extEntries.length === 0;   // 问1184-02：pages/ext 分包整包删除（用户令），必须不在了；原先逐字钉清单(EXT)作废
  // 2026-10-18 问085 AI 页第二批：新增分包 pages/aimem（index、remind 两页，逐字），只点名这一项，别的增删仍红
  const AIMEM = { root: 'pages/aimem', pages: ['index', 'remind'] };
  const aimemEntries = appSub.filter(s => s.root === 'pages/aimem');
  const aimemOk = aimemEntries.length === 1 && JSON.stringify(aimemEntries[0]) === JSON.stringify(AIMEM);
  // 问499 用户令改看板，审核 11-03 准重钉：问499／问501 新增分包 pages/arbook（应收五页，b8412abe3），只点名这一项且页清单逐字一致，别的增删仍红
  const ARB = { root: 'pages/arbook', pages: ['ledger/index', 'pay/index', 'terms/index', 'statement/index', 'collect/index'] };
  const arbEntries = appSub.filter(s => s.root === 'pages/arbook');
  const arbOk = arbEntries.length === 1 && JSON.stringify(arbEntries[0]) === JSON.stringify(ARB);
  // 问597 9ebc1d241：新建客户额度页分包 pages/custbook（index、one），只点名这一项且页清单逐字一致，别的增删仍红
  const CBK = { root: 'pages/custbook', pages: ['index', 'one'] };
  const cbkEntries = appSub.filter(s => s.root === 'pages/custbook');
  const cbkOk = cbkEntries.length === 1 && JSON.stringify(cbkEntries[0]) === JSON.stringify(CBK);
  // 问1093-04 退回一 b9c4c9e81（问601 集采需用计划导入页，用户令已批）：新增分包 pages/planimp（index 一页），只点名这一项且页清单逐字一致，别的增删仍红
  const PLI = { root: 'pages/planimp', pages: ['index'] };
  const pliEntries = appSub.filter(s => s.root === 'pages/planimp');
  const pliOk = pliEntries.length === 1 && JSON.stringify(pliEntries[0]) === JSON.stringify(PLI);
  const subNoExam = appSub.filter(s => s.root !== 'pages/unitstock' && s.root !== 'pages/planimp' && s.root !== 'pages/aiexam' && s.root !== 'pages/ext' && s.root !== 'pages/aimem' && s.root !== 'pages/arbook' && s.root !== 'pages/custbook').map(s => s.root === 'pages/aiask' ? Object.assign({}, s, { pages: s.pages.filter(x => x !== SNAPPG) }) : s.root === 'pages/unitstock' ? Object.assign({}, s, { pages: s.pages.filter(x => x !== 'owners') }) : s);
  // 2026-10-31 问180：「我的」页寄存货入口新页 pages/unitstock/owners（台账问180，来源提交 fb2a2a75 基线快照）；只点名这一页且必须恰好一次、排在 unitstock 末位，别的增删仍红
  const usE = appSub.filter(s => s.root === 'pages/unitstock');
  const ownersOnce = usE.every(s => s.pages.indexOf('owners') < 0);   // 问1184-02：pages/unitstock/owners 已随寄存货删除；共享克隆里别的会话可能在改 unitstock 入口，这里只证 owners 不在，该分包其余内容两边一并摘掉再比
  // 问1301-09（首红提交 8fa81d732，问1253 11-21）：热点／政策新闻详情页 pages/prices/news 是已定新增（4 文件齐在、prices 分包里恰好一份），只点名这一页；prices 分包其余页逐项照基线，别的增删仍红
  const PRN = 'news', pricesE = (app.subpackages || []).filter(s => s.root === 'pages/prices');
  const pricesNewsOk = pricesE.length === 1 && pricesE[0].pages.filter(x => x === PRN).length === 1 && ['js', 'json', 'wxml', 'wxss'].every(e => fs.existsSync(path.join(ROOT, 'miniprogram/pages/prices/' + PRN + '.' + e)));
  const subNoExamP = subNoExam.map(s => s.root === 'pages/prices' ? Object.assign({}, s, { pages: s.pages.filter(x => x !== PRN) }) : s);
  const examEntries = appSub.filter(s => s.root === 'pages/aiexam');
  ok('C5', pliOk && add088Ok && arbOk && cbkOk && JSON.stringify(app.tabBar) === JSON.stringify(baseApp.tabBar) && extOk && aimemOk && JSON.stringify(appPagesN) === JSON.stringify(baseApp.pages) && snapOnce && ownersOnce && pricesNewsOk && JSON.stringify(subNoExamP) === JSON.stringify(baseApp.subpackages.filter(s => s.root !== 'pages/ext' && s.root !== 'pages/unitstock')) && examEntries.length === 1 && JSON.stringify(examEntries[0]) === JSON.stringify(AIEXAM), '主包页面、分包归属、tabBar 与基线一致（没挪页；仅登记已定新增分包 aiexam）');

  // ---------- 4 云函数 ----------
  const API = rd('cloudfunctions/api/index.js');
  {
    const i = API.indexOf('let PEOPLE = {};'), j = API.indexOf('// 一个只存了姓名的人');
    const seg = API.slice(i, j);
    let reads = 0, failNext = false, now = 1e12;
    const ctx = { USERS: 'users', CN: { buildPeople: rows => ({ n: rows.length }) }, readAll: async () => { reads++; if (failNext) throw new Error('x'); return { data: [1, 2, 3] }; }, Date: { now: () => now }, Promise };
    const get = vm.runInNewContext('(function(){' + seg + '; return { load: loadPeople, get: () => PEOPLE };})()', ctx);
    await get.load(); await get.load(); now += 59000; await get.load();
    ok('D1', reads === 1 && get.get().n === 3, '60 秒内 3 次 loadPeople 只读库 1 次（实际 ' + reads + '）');
    now += 2000; await get.load(); ok('D2', reads === 2, '过期（>60 秒）再读一次');
    now += 61000; failNext = true; await get.load(); ok('D3', reads === 3 && Object.keys(get.get()).length === 0, '读失败：名录当空（原兜底），不缓存');
    failNext = false; await get.load(); ok('D4', reads === 4 && get.get().n === 3, '失败后下一次立即重读');
  }
  {
    const lines = API.split('\n').map((l, k) => [k, l]).filter(x => /require\('xlsx-js-style'\)/.test(x[1]));
    ok('E1', lines.length >= 1 && lines.every(x => /^\s+/.test(x[1]) && /get XLSX\(\)/.test(x[1])), 'xlsx-js-style 只在 get XLSX() 惰性 getter 里 require（' + lines.length + ' 处），不在模块顶层');
    ok('E2', !/^(const|let|var)\s[^\n]*require\('xlsx-js-style'\)/m.test(API), '顶层没有 const/let/var 引入 xlsx');
    // getter 行为：对象字面量里 XLSX 每次取到的是同一模块，且创建对象时不触发 require
    let reqN = 0; const o = new Function('require', 'return {' + lines[0][1].replace(/.*(get XLSX\(\) \{[^}]*\}).*/, '$1') + '}')(() => { reqN++; return { tag: 'x' }; });
    ok('E3', reqN === 0 && o.XLSX.tag === 'x' && reqN === 1, '建对象时不加载，用到才加载');
  }
  {
    const cfg = JSON.parse(rd('cloudfunctions/api/config.json'));
    const t = (cfg.triggers || []).find(x => x.name === 'keepAlive');
    ok('F1', !!t && t.type === 'timer' && t.config === '0 */5 * * * * *', 'config.json 有 keepAlive 保活触发器，每 5 分钟：' + (t && t.config));
    ok('F2', (cfg.triggers || []).filter(x => /lockSweep|weeklySeal/.test(x.name)).length === 2, '原 lockSweep、weeklySeal 触发器仍在');
    let chk = ''; try { chk = cp.execSync('python3 tools/check_triggers.py', { cwd: ROOT, encoding: 'utf8' }); } catch (e) { chk = 'RED ' + e.stdout; }
    ok('F3', /^✓/.test(chk), '触发器登记核查（check_triggers.py）一致');
    // 保活：main 最前面返回，不触库
    const i = API.indexOf('exports.main = async (event) => {'), j = API.slice(i).search(/\n\s*(?:const|let) openid = cloud\.getWXContext\(\)\.OPENID;/) + i;   // 问1081-45-17：源码里 const→let（问876 互调凭条要改写 openid），切片锚点认两种写法；找不到即红，不再 slice(i,-1) 吞整文件
    ok('F4a', i > 0 && j > i, 'main 切片锚点找得到（exports.main 起点与 openid 声明）');
    const pre = API.slice(i, j);
    const M = API.slice(i), kai = M.indexOf("'keepAlive'");
    ok('F4', kai > 0 && ['await entryPaused(action)', 'await findMe(openid)', 'await loadPeople()', 'TIMER_SRC.identify(\'api\', cloud.getWXContext(), event);\n      console.log'].every(k => M.indexOf(k) > kai) && !/entryPaused|findMe|loadPeople|db\.|readAll/.test(M.slice(0, kai).replace(/\/\/[^\n]*/g, '')), '保活判断排在 main 最前面：先于 entryPaused / findMe / loadPeople / 原定时清扫，之前没有任何库调用');
    const mk = (ctxWx) => {
      const touched = [];
      const boom = n => function () { touched.push(n); throw new Error('touch ' + n); };
      const db = new Proxy({}, { get: (_, k) => { touched.push('db.' + String(k)); throw new Error('db'); } });
      const tsrc = require(path.join(ROOT, 'cloudfunctions/api/timer_source.js'));
      const env = { TIMER_SRC: tsrc, cloud: { getWXContext: () => ctxWx }, db, fail: m => ({ ok: false, msg: m }), done: d => ({ ok: true, d }), entryPaused: boom('entryPaused'), findMe: boom('findMe'), loadPeople: boom('loadPeople'), runTimerSweeps: async () => 'SWEEP', WREPORT: new Proxy({}, { get: () => boom('WREPORT') }), OPSB: {}, WEEKLY_SOURCES: {}, beijingToday: () => '2026-10-17', console: { log() {}, error() {} }, Date, Object, Promise };
      const fn = vm.runInNewContext('(' + pre.replace('exports.main = ', '') + "return 'FELL'; } catch (e) { throw e; } })", env);
      return { fn, touched };
    };
    const K = mk({ SOURCE: 'wx_trigger', APPID: 'x' });
    const r = await K.fn({ Type: 'timer', TriggerName: 'keepAlive', Time: 'x' });
    ok('F5', r && r.ok === true && r.keepAlive === true && K.touched.length === 0, '保活触发立即返回 {ok:true,keepAlive:true}，没有碰 entryPaused/findMe/loadPeople/db（' + K.touched.length + ' 次）');
    const L = mk({ SOURCE: 'wx_trigger' });
    ok('F6', (await L.fn({ Type: 'timer', TriggerName: 'lockSweep' })) === 'SWEEP', '原 lockSweep 触发器行为不变（仍进清扫）');
    const F = mk({ SOURCE: 'wx_client', OPENID: 'o1' });
    ok('F7', (await F.fn({ Type: 'timer', TriggerName: 'keepAlive' })) === 'FELL', '带 OPENID 的伪造保活不短路（照原流程走）');
    const G = mk({ SOURCE: 'wx_http' });
    ok('F8', (await G.fn({ Type: 'timer', TriggerName: 'keepAlive' })) === 'FELL' || (await G.fn({ Type: 'timer', TriggerName: 'keepAlive' })).keepAlive !== true, '来源不可信的保活不被当成保活');
  }

  // ---------- 5 boardSnap ----------
  {
    const S = rd('miniprogram/pages/stock/index.js');
    ok('G1', !/setStorageSync\(\s*'boardSnap'/.test(S) && /wx\.setStorage\(\{\s*key:\s*'boardSnap'/.test(S), '看板写 boardSnap 用异步 wx.setStorage，不再 setStorageSync');
    ok('G2', /key: 'boardSnap', fail: function \(\) \{\}/.test(S), '失败静默（fail 空函数）');
    ok('G3', /getStorageSync\('boardSnap'\)/.test(S), '读的地方（getStorageSync）不变');
  }
  if (bad) { console.log('❌ d2290 有 ' + bad + ' 项未过'); process.exitCode = 1; } else console.log('✅ d2290 全过');
}

const MUTS = [
  ['M1 开屏恢复 1200 下限', [{ file: 'miniprogram/pages/welcome/index.js', from: 'fast ? 0 : Math.max', to: 'Math.max' }]],
  ['M2 不预发 qBoot', [{ file: 'miniprogram/pages/welcome/index.js', from: 'this.preheatBoard(role);', to: '' }]],
  ['M3 闻喜库也走快路', [{ file: 'miniprogram/pages/welcome/index.js', from: "(me.role || 'keeper') !== 'wenxi';", to: 'true;' }]],
  ['M4 去掉在途共用', [{ file: 'miniprogram/utils/api.js', from: 'if (fl) return', to: 'if (false) return' }]],
  ['M5 删 preloadRule', [{ file: 'miniprogram/app.json', from: '"preloadRule"', to: '"preloadRuleX"' }]],
  ['M6 preloadRule 引用不存在的分包', [{ file: 'miniprogram/app.json', from: '"pages/detail", "pages/inventory"', to: '"pages/detail", "pages/nonexist"' }]],
  ['M7 名录不缓存', [{ file: 'cloudfunctions/api/index.js', from: 'if (PEOPLE_AT && Date.now()', to: 'if (false && Date.now()' }]],
  ['M8 xlsx 回到急切 require', [{ file: 'cloudfunctions/api/index.js', from: "get XLSX() { return require('xlsx-js-style'); }", to: "XLSX: require('xlsx-js-style')" }]],
  ['M9 保活不认', [{ file: 'cloudfunctions/api/index.js', from: "event.TriggerName === 'keepAlive'", to: 'false' }]],
  ['M10 保活先读名录', [{ file: 'cloudfunctions/api/index.js', from: 'return { ok: true, keepAlive: true };', to: 'await loadPeople(); return { ok: true, keepAlive: true };' }]],
  ['M11 去掉保活触发器', [{ file: 'cloudfunctions/api/config.json', from: '"keepAlive"', to: '"keepAliveX"' }]],
  ['M12 boardSnap 回同步写', [{ file: 'miniprogram/pages/stock/index.js', from: "wx.setStorage({ key: 'boardSnap'", to: "wx.setStorageSync({ key: 'boardSnap'" }]],
  ['M13 prices 分包私加一页（问1301-09：只放行 news，别的增删仍红）', [{ file: 'miniprogram/app.json', from: '"index",\n        "news"', to: '"index",\n        "news",\n        "extra"' }]]
];

if (MUT) main().catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
else main().then(() => {
  if (bad) return;
  let red = 0;
  MUTS.forEach(([name, list]) => {
    const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2290_MUT: JSON.stringify({ list }) }), encoding: 'utf8' });
    const isRed = r.status !== 0 && r.status !== 3;
    if (isRed) red++;
    console.log('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
  });
  console.log(red === MUTS.length ? '✅ d2290 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d2290 反证只红了 ' + red + '/' + MUTS.length);
  if (red !== MUTS.length) process.exitCode = 1;
}).catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
