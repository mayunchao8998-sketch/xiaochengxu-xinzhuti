// d437 · 2026-09-27 U10（第十一轮落实单；Codex E12）：实际开放的直达路径逐一冷启动——按最终页面栈断言（lab/navsim.js 照微信真规则）
// 一、清单：服务端通知写的每个 page 都在 app.json 里；非页签的直达页没有自定义导航、没人藏首页键（冷启动左上角「首页」→ 启动页按岗位落地）；
//     小程序里每个 navigateBack 都有 fail 兜底，或者先认过上一页真在栈里
// 二、register 冷启动（通知「资料修改」直进，栈深 1）：提交姓名 → 点「知道了」落启动页；连点只发一次
// 三、plan 从计划详情进来办完回详情：栈里没有详情 → 换成那张计划的详情（详情再按空栈深链重建父列表，见 d425/d426）
// 四、车辆记录点「来源那一笔」：栈里没有来源页 → 换成那一笔详情
// 五、详情三种直达（id / plan / cs）冷启动：记意图、回启动页重建，本页不发请求
const H = require('./h83_common');
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const sim = require('./navsim').install(globalThis.wx);
const ok = H.mkOk();
const ROOT = path.join(__dirname, '..', 'miniprogram');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const show = () => '[' + sim.routes().join(', ') + '] ← ' + sim.fns().join(' → ');
const setRole = r => globalThis.wx.setStorageSync('user_role', r);
const WEL = '/pages/welcome/index', MINE = '/pages/mine/index', DT = '/pages/detail/index';
const walk = (d, out) => { fs.readdirSync(d).forEach(f => { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) { if (f !== 'node_modules' && f !== 'miniprogram_npm') walk(p, out); } else if (/\.js$/.test(f)) out.push(p); }); return out; };

(async () => {
  console.log('\n【d437】U10 直达路径冷启动');

  // ── 一、清单
  console.log('\n一、清单');
  const app = JSON.parse(fs.readFileSync(path.join(ROOT, 'app.json'), 'utf8'));
  const tabs = (app.tabBar && app.tabBar.list || []).map(t => t.pagePath);
  const srv = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  const targets = Array.from(new Set((srv.match(/page: *'pages\/[a-z-]+\/index/g) || []).map(s => s.replace(/^page: *'/, ''))
    .concat(['pages/detail/index', 'pages/approve/index', 'pages/unitstock/index'])));   // noticePage / odPage 拼出来的
  const missing = targets.filter(p => require('./apppages.js')(app).indexOf(p) < 0);   // 含分包（09-28）
  ok(targets.length >= 12 && !missing.length, '★ 437-1 通知直达页 ' + targets.length + ' 个都在 app.json（缺：' + missing.join('、') + '）');
  const nonTab = targets.filter(p => tabs.indexOf(p) < 0);
  // 2026-10-10 x1010 第二批（审核派）：437-1 只抓 page: '字面' 一种写法，变量拼出来的（const page = x ? … : 'pages/welcome/index'、'pages/' + 'welcome' + …、模板串）漏抓。
  //   补判据：云函数（含 shared）源码里，任何字符串字面量（单引号 / 双引号 / 反引号）只要含 welcome 就算一处可能落欢迎页的通知目标——
  //   服务端没有正当理由写欢迎页路径（欢迎页只由小程序本端 reLaunch 回启动页）。注释不算；标识符（welcomeFor）不算
  const SRV_DIRS = ['cloudfunctions', 'shared'].map(d => path.join(__dirname, '..', d)).filter(d => fs.existsSync(d));
  const welLits = src => { const out = []; const code = src.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' ')).split('\n').map(l => l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')).join('\n');
    const re = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g; let m, prev = null;
    while ((m = re.exec(code))) {   // 相邻字面量只隔一个 + 的（'pages/' + 'wel' + 'come/index'）拼成一串再判
      const lit = { s: m[0].slice(1, -1), raw: m[0], end: m.index + m[0].length };
      if (prev && /^\s*\+\s*$/.test(code.slice(prev.end, m.index))) { prev.s += lit.s; prev.raw += ' + ' + lit.raw; prev.end = lit.end; } else { if (prev && /welcome/i.test(prev.s)) out.push(prev.raw.slice(0, 60)); prev = lit; }
    }
    if (prev && /welcome/i.test(prev.s)) out.push(prev.raw.slice(0, 60)); return out; };
  const srvHits = [];
  SRV_DIRS.forEach(d => walk(d, []).forEach(f => welLits(fs.readFileSync(f, 'utf8')).forEach(h => srvHits.push(path.relative(path.join(__dirname, '..'), f) + ' ' + h))));
  ok(SRV_DIRS.length >= 1 && !srvHits.length, '★ 437-1c 云函数源码没有任何含 welcome 的字符串（含变量拼接 / 模板串写法；命中：' + srvHits.join('、') + '）');
  // 变异证明：这几种写法都必须被抓到（第 1 条就是 x1010 前 index.js 的原行）；正常写法不误报
  const MUT = [
    "const page = verdict === 'done' && bizId ? 'pages/detail/index?id=' + bizId : 'pages/welcome/index';",
    "const p = 'pages/' + 'welcome' + '/index'; await notify(b, s, { page: p });",
    "const p = `pages/${'welcome'}/index`;",
    "const page = ok ? tg.page : 'pages/' + 'wel' + 'come/index';",
    'notify(b, s, { page: "pages/welcome/index?x=1" });'];
  const CLEAN = ["function welcomeFor(me) {} // 落 'pages/welcome/index' 的旧路已删", "/* 'pages/welcome/index' */ const page = 'pages/notices/index';", "return done({ welcome: welcomeFor(me, q) });"];
  const mutCaught = MUT.filter(t => welLits(t).length), cleanHit = CLEAN.filter(t => welLits(t).length);
  ok(mutCaught.length === MUT.length && !cleanHit.length, '437-1d 判据变异证明：' + MUT.length + ' 种落欢迎页写法抓到 ' + mutCaught.length + '，' + CLEAN.length + ' 种正常写法误报 ' + cleanHit.length);
  // 2026-10-05 终版合并期望值改：wv4 带进来的 V2 01 定稿（2dd0972c）把审批页 planapprove 改为自定义顶栏 G1。它是 ROLE_TABS 页签页（reLaunch 进、自带 custom-tab-bar），
  //   冷启动有底部页签可走，不靠系统「首页」键。所以只放行「ROLE_TABS 里的页签页、且 json 引了 custom-tab-bar」这一种；其余非页签直达页照旧必须用系统导航栏
  const RT = require(path.join(ROOT, 'utils/role.js')).ROLE_TABS;
  const roleTabPaths = new Set([].concat(...Object.keys(RT).map(k => RT[k])).map(t => String(t.path).replace(/^\//, '')));
  const custom = nonTab.filter(p => { try { const j = JSON.parse(fs.readFileSync(path.join(ROOT, p + '.json'), 'utf8')); return j.navigationStyle === 'custom' && !(roleTabPaths.has(p) && j.usingComponents && j.usingComponents['custom-tab-bar']); } catch (e) { return false; } });
  ok(!custom.length && app.window.navigationStyle !== 'custom', '★ 437-2 非页签直达页 ' + nonTab.length + ' 个都用系统导航栏（冷启动有「首页」键）（自定义：' + custom.join('、') + '）');
  const js = walk(ROOT, []);
  const hide = js.filter(f => /hideHomeButton/.test(fs.readFileSync(f, 'utf8')));
  ok(!hide.length, '★ 437-3 没有页面藏首页键（' + hide.map(f => path.relative(ROOT, f)).join('、') + '）');
  const bare = [];
  js.forEach(f => fs.readFileSync(f, 'utf8').split('\n').forEach((l, i) => {
    if (/wx\.navigateBack\(/.test(l) && !/^\s*\/\//.test(l) && !/fail/.test(l) && !/\bprev &&/.test(l)) bare.push(path.relative(ROOT, f) + ':' + (i + 1));
  }));
  const lg = js.filter(f => /logic(-[\w]+)?\.js$/.test(f));   // 2026-10-25 问088补主包瘦身：pg-salesplan 专属 logic 挪成 pickup-tool/logic-salesplan.js（同 add-tool/logic-*.js 先例），一并数进来，份数下限不变
    // 2026-09-27 U11（审核 5id）：index.js＋logic.js 双份（pg-plan 等组件嵌的是 logic.js）一起查
  ok(!bare.length && lg.length >= 8, '★ 437-4 每个 navigateBack 都有 fail 兜底或先认过上一页，含 logic.js ' + lg.length + ' 份（没兜底的：' + bare.join('、') + '）');

  // ── 二、register
  console.log('\n二、register 冷启动');
  const reg = () => {
    setRole('sales');
    const n = {};
    const p = mkPage('pages/register/index.js', { me: { role: 'sales', _openid: 'o-s', name: '张三' },
      call: async (a) => { n[a] = (n[a] || 0) + 1; return { id: 'pr1' }; } });
    p.__n = n; p._draftDone = p._draftDone || function () {};
    p.setData({ me: { role: 'sales', name: '张三', status: 'active' }, name: '李四', reason: '', profReq: null, orgMode: false, loading: false, netErr: false });
    return p;
  };
  const drain = async () => { await sim.settle(); await new Promise(r => setTimeout(r, 5)); await sim.settle(); };
  sim.set(['/pages/register/index']);
  let p = reg(); p.saveProfile(); p.saveProfile(); await drain();
  ok(same(sim.routes(), [WEL]), '★ 437-5 栈深 1 提交姓名、点「知道了」→ 落启动页（原来点了没反应） ' + show());
  ok((p.__n.applyProfile || 0) === 1, '437-5b 连点两下只发一次（' + (p.__n.applyProfile || 0) + '）');
  sim.set([MINE, '/pages/register/index']);
  p = reg(); p.saveProfile(); await drain();
  ok(same(sim.routes(), [MINE]), '437-6 从「我的」进来：照旧回「我的」 ' + show());
  sim.set(['/pages/register/index?org=1']);
  p = reg(); p.setData({ orgMode: true, me: { role: 'sales', status: 'active', orgUnit: '' , needsOrgProfile: true }, orgUnit: require('../miniprogram/utils/orgunits.js').REG_UNITS.filter(u => u !== require('../miniprogram/utils/orgunits.js').WUMAO_UNIT)[0] });   // 2026-10-24 m1024-fc：问091-1 起科室并入「建投物贸用户」，注册可选单位只剩 REG_UNITS（不含建投物贸用户）；原取 ORG_UNITS[0]（物资贸易总部）会被页面的单位校验正确拦下，演练取一个真能提交的单位，断言（栈深 1 落启动页）不变
  p.saveProfile(); await drain();
  ok(same(sim.routes(), [WEL]), '437-6b 补单位那支（原有兜底）：栈深 1 也落启动页 ' + show());

  // ── 三、plan 办完回详情
  console.log('\n三、plan 回计划详情');
  const plan = () => { setRole('sales'); const q = mkPage('pages/plan/index.js', { me: { role: 'sales', _openid: 'o-s' }, call: async () => ({}) }); q._backToDoc = true; q._editWant = { id: 'p1', mode: 'resubmit' }; return q; };
  sim.set(['/pages/plan/index?edit=p1&mode=resubmit&from=detail']);
  let q = plan(); const r1 = q.backToDoc('已重新提交'); await sim.settle();
  ok(r1 === true && same(sim.routes(), [DT]) && /[?&]plan=p1\b/.test(sim.stack[0].url), '★ 437-7 栈里没有那张详情 → 换成计划 p1 的详情（原来停在填表页不动） ' + show() + ' ' + (sim.stack[0] && sim.stack[0].url));
  sim.set(['/pages/salesplan/index', DT + '?plan=p1', '/pages/plan/index?edit=p1&mode=resubmit&from=detail']);
  q = plan(); q.backToDoc('已重新提交'); await sim.settle();
  ok(same(sim.routes(), ['/pages/salesplan/index', DT]), '437-7b 详情在下面：照旧 navigateBack 回它 ' + show());

  // ── 四、车辆记录
  console.log('\n四、车辆记录');
  const veh = () => { setRole('keeper'); const v = mkPage('pages/vehicle/index.js', { me: { role: 'keeper', _openid: 'o-k' }, call: async () => ({}) }); v._fromId = 'j1'; v.setData({ shown: [{ id: 'j1', kind: 'order' }, { id: 'c2', kind: 'custstock' }] }); return v; };
  sim.set(['/pages/vehicle/index?truck=x&fromId=j1']);
  let v = veh(); v.openTrip({ currentTarget: { dataset: { i: 0 } } }); await sim.settle();
  ok(same(sim.routes(), [DT]) && /[?&]id=j1\b/.test(sim.stack[0].url), '★ 437-8 栈里没有来源页、点来源那一笔 → 换成它的详情 ' + show());
  sim.set([DT + '?id=j1', '/pages/vehicle/index?truck=x&fromId=j1']);
  v = veh(); v.openTrip({ currentTarget: { dataset: { i: 0 } } }); await sim.settle();
  ok(same(sim.routes(), [DT]) && sim.stack[0].url === DT + '?id=j1' && same(sim.fns(), ['navigateBack']), '437-8b 来源页在下面：照旧回去，不重复开 ' + show());

  // ── 五、详情三种直达
  console.log('\n五、详情直达');
  for (const [q0, role, who] of [[{ id: 'o1' }, 'keeper', 'o-k'], [{ plan: 'p1' }, 'sales', 'o-s'], [{ cs: 'c1' }, 'guest', 'o-g']]) {
    setRole(role);
    const n = {};
    const d = mkPage('pages/detail/index.js', { me: { role: role, _openid: who }, call: (a) => { n[a] = (n[a] || 0) + 1; return Promise.resolve({}); } });
    const k = Object.keys(q0)[0];
    sim.set([DT + '?' + k + '=' + q0[k]]);
    d.onLoad(q0); d.onShow && d.onShow(); await sim.settle();
    ok(same(sim.routes(), [WEL]) && !Object.keys(n).length, '437-9 ' + role + ' 冷启动 detail?' + k + '= → 启动页重建、本页不发请求 ' + show());
  }
  ok.end('d437');
})().catch(e => { console.error(e); process.exit(1); });
