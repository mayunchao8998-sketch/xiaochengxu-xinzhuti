// 2026-10-29 问108-P4 补齐（问155-02）：pages/stock 基线 eec91ba4 → b62b05dd（本月利润半屏 kx* 样式／wxml 半屏块／js 数格，看板首屏 wxml 与 a051a14e 零差异、wxtask／role.js 零差异，见 d3842／d3855），只换基线，判定条件不变。
// 2026-10-28 问108-P 重放到 a051a14e 之上：pages/stock 基线换成 b62b05dd（stock/index.js 仅 openKpi 本月利润段接 qMoneyHint 并行等齐，wxml／wxss／json 零差异，依据审核裁定），只换基线，判定条件不变。
// 10-26 审核：问146 授权改 pages/stock 三文件（8ce6d5f4），只把这三文件基线改钉到 8ce6d5f4，其余冻结文件基线不变。  问108-P 第二轮（10-27）：看板资金卡六格入口＋本月利润半屏新增，pages/stock 基线再钉到 f73ae50d（判据不变）。
// d2563 · 问084 小程序加载慢（⑨ 云函数冷启动 ⑩ 名录按需 ⑪ 首屏错峰）
//   ⑨ 懒加载模块每条路由仍取得到；route_meta.js 与 index.js 一致（生成器 --check）；ROUTE_ACTS 与旧的运行时抽取逐项相同
//   ⑩ 免读名录的动作：不调 loadPeople，且与「每次都读名录」的基线逐项同结果（多岗位）；要用名录的动作仍读
//   ⑪ app.json 看板入口不再触发预下载；页签条红点请求排在首屏 qBoot 之后
//   反证：D2563_MUT 内存替换（route_meta 两条为临时落盘后还原），逐条撤掉后本演练必须变红。
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d2563_load_cold_people_stagger.js
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.D2563_MUT ? JSON.parse(process.env.D2563_MUT) : null;
const rd = f => { let t = fs.readFileSync(path.join(ROOT, f), 'utf8'); (MUT ? MUT.list : []).forEach(u => { if (u.file === f) { if (t.indexOf(u.from) < 0) { console.log('反证锚点没找到：' + f); process.exit(3); } t = t.split(u.from).join(u.to); } }); return t; };
const muts = f => (MUT ? MUT.list : []).filter(u => u.file === f).map(u => ({ from: u.from, to: u.to }));
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const API = 'cloudfunctions/api/index.js';
const GATE = 'if (!peopleFree(action)) await loadPeople();';
const HEAD = 'async function loadPeople() {\n';

const main = async () => {
  const src = rd(API);
  // ---------- ⑨ 懒加载 ----------
  const lazies = []; const re = /const (\w+) = lazyMod\(function \(\) \{ return require\('\.\/([\w.]+)'\); \}\);/g; let m;
  while ((m = re.exec(src))) lazies.push([m[1], m[2]]);
  ok('A1', lazies.length >= 16, '懒加载模块 ' + lazies.length + ' 个（≥16）：' + lazies.map(x => x[0]).join('、'));
  // 每个懒加载模块：文件存在、能 require、index.js 里用到的 X.成员 全在导出里（每条路由取得到）
  let missing = [];
  lazies.forEach(([name, file]) => {
    const fp = path.join(ROOT, 'cloudfunctions/api', file);
    if (!fs.existsSync(fp)) { missing.push(name + '→文件不存在'); return; }
    let ex; try { ex = require(fp); } catch (e) { missing.push(name + '→require 报错 ' + e.message); return; }
    const used = new Set(); const r2 = new RegExp('\\b' + name + '\\.(\\w+)', 'g'); let k; while ((k = r2.exec(src))) used.add(k[1]);
    used.forEach(p => { if (!(p in ex)) missing.push(name + '.' + p); });
  });
  ok('A2', missing.length === 0, '懒加载模块的文件都在、用到的成员都导出了' + (missing.length ? '：缺 ' + missing.join('、') : ''));
  // 真加载：代理能取到真成员（经 lab/load 的 vm 加载 index.js，再从源里取一个模块用一下）
  process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
  const { load, S, as } = require('./load');
  let proxyOk = false;
  try {
    const probe = load(API, { replace: muts(API).concat([{ from: 'exports.main = async (event) => {', to: 'exports.__lazyProbe = function () { return [' + lazies.map(x => x[0]).join(',') + ']; };\nexports.main = async (event) => {' }]).filter((x, i, a) => a.findIndex(y => y.from === x.from) === i) });
    const mods = probe.__lazyProbe ? probe.__lazyProbe() : [];
    proxyOk = mods.length === lazies.length && mods.every((md, i) => {
      const real = require(path.join(ROOT, 'cloudfunctions/api', lazies[i][1]));
      const ks = Object.keys(real); return ks.length > 0 && ks.every(kk => typeof md[kk] === typeof real[kk]) && Object.keys(md).length === ks.length;
    });
  } catch (e) { console.log('    ' + e.message); }
  if (!proxyOk && process.env.D84_DBG) console.log('A3 dbg');
  ok('A3', proxyOk, '懒加载代理：每个模块经代理取到的成员与真模块逐项同类型、个数一致');
  // 生成器核对
  const g = cp.spawnSync(process.execPath, ['--expose-internals', path.join(ROOT, 'tools/gen_route_meta.js'), '--check'], { cwd: ROOT, encoding: 'utf8', timeout: 120000 });
  ok('B1', g.status === 0, 'tools/gen_route_meta.js --check 通过：' + String(g.stdout || g.stderr).trim().split('\n').pop());
  // ROUTE_ACTS：与旧的运行时抽取逐项相同（旧抽取逻辑原样在 index.js 回退分支里，这里照其规则独立算一遍）
  const a0 = src.lastIndexOf('exports.main = async'), a1 = src.indexOf("default:               return fail('未知操作 ' + action);", a0);
  const old = {}; if (a0 > 0 && a1 > a0) { const body = src.slice(a0, a1); let q; const r3 = /case '([\w]+)':/g; while ((q = r3.exec(body))) old[q[1]] = 1; const r4 = /action === '([\w]+)'/g; while ((q = r4.exec(body))) old[q[1]] = 1; }
  const metaTxt = rd('cloudfunctions/api/route_meta.js'); const meta = { exports: {} }; new Function('module', metaTxt)(meta);
  const ra = meta.exports.ROUTE_ACTS || {}, np = meta.exports.NO_PEOPLE_ACTS || {};
  ok('B2', Object.keys(old).length > 200 && JSON.stringify(Object.keys(old).sort()) === JSON.stringify(Object.keys(ra).sort()), 'route_meta 的 ROUTE_ACTS（' + Object.keys(ra).length + '）与分发源码独立抽取（' + Object.keys(old).length + '）逐项相同');
  ok('B3', Object.keys(np).every(k => ra[k]) && Object.keys(np).length > 100 && !np.qBoot && !np.qTodo && !np.qOrders && !np.getConfig, '免读名录 ' + Object.keys(np).length + ' 个，都是真动作，且不含 qBoot／qTodo／qOrders／getConfig');

  const WX = /wenxi|wxtask|millstock|warehousebill/i, wxActs = Object.keys(ra).filter(k => WX.test(k));
  ok('B4', wxActs.length >= 7 && wxActs.every(k => !np[k]), '闻喜库链路动作（' + wxActs.join('、') + '）全部不在免读名单（问084-⑬）');
  // ---------- ⑩ 名录按需：与基线逐项同结果 ----------
  const users = [
    { _id: 'u-boss', _openid: 'o-boss', role: 'boss', name: '领导甲', orgUnit: '公司领导', status: 'active', phoneVerified: true },
    { _id: 'u-admin', _openid: 'o-admin', role: 'admin', name: '运维甲', status: 'active', phoneVerified: true },
    { _id: 'u-sales', _openid: 'o-sales', role: 'sales', name: '业务乙', orgUnit: '电商分公司', status: 'active', phoneVerified: true },
    { _id: 'u-keeper', _openid: 'o-keeper', role: 'keeper', name: '库管丙', status: 'active', phoneVerified: true },
    { _id: 'u-pur', _openid: 'o-pur', role: 'purchase', name: '采购丁', status: 'active', phoneVerified: true },
    { _id: 'u-guest', _openid: 'o-guest', role: 'guest', name: '客户戊', company: '某某贸易', companyKey: 'CK1', status: 'active', phoneVerified: true }
  ];
  const seed = () => { S.users = users.map(u => Object.assign({}, u)); S.orders = []; S.prices = []; S.plans = []; S.millstock = []; S.requests = []; };
  seed();
  const instr = [{ from: HEAD, to: HEAD + '  globalThis.__PL84 = (globalThis.__PL84 || 0) + 1;\n' }];
  const newer = load(API, { replace: muts(API).concat(instr) });
  const baseR = muts(API).filter(u => u.from !== GATE).concat([{ from: GATE, to: 'await loadPeople();' }]);
  const base = load(API, { replace: baseR.concat(instr) });
  const roles = ['o-boss', 'o-admin', 'o-sales', 'o-keeper', 'o-pur', 'o-guest'];
  const cleanReads = Object.keys(np).filter(a => /^(q[A-Z]|list[A-Z])/.test(a));
  const tainted = ['qBoot', 'qTodo', 'qOrders', 'getConfig'];
  const run = async (inst, act, who) => {
    as(who); seed(); globalThis.__PL84 = 0;
    let r; try { r = await inst.main({ action: act }); } catch (e) { r = { threw: String(e && e.message) }; }
    return { r: JSON.stringify(r, (k, v) => (typeof v === 'number' && /At$|Time$|ts$/.test(k) ? 0 : v)), n: globalThis.__PL84 };
  };
  let diff = [], clean0 = 0, cleanN = 0, taintedRead = 0, taintedN = 0;
  for (const who of roles) {
    for (const act of cleanReads) {
      const a = await run(newer, act, who), b = await run(base, act, who);
      cleanN++; if (a.n === 0) clean0++; if (a.r !== b.r) diff.push(who + '/' + act);
    }
    for (const act of tainted) {
      if (who === 'o-guest') continue;   // 客户账号在读名录之前就被拒，基线同样，不在此比
      const a = await run(newer, act, who), b = await run(base, act, who);
      taintedN++; if (a.n >= 1) taintedRead++; else if (process.env.D84_DBG) console.log('NOREAD', who, act, a.r.slice(0, 120)); if (a.r !== b.r) diff.push(who + '/' + act);
    }
  }
  ok('C1', cleanN > 200 && diff.length === 0, '六个岗位 × 免读只读动作 + 四个要名录的动作，结果与「每次都读名录」基线逐项一致（' + (cleanN + taintedN) + ' 组）' + (diff.length ? '；不一致：' + diff.slice(0, 8).join('、') : ''));
  ok('C2', clean0 === cleanN, '免读名录的动作一次 loadPeople 都不调（' + clean0 + '/' + cleanN + '）');
  let wxRead = 0, wxN = 0;
  for (const act of wxActs) for (const who of ['o-boss', 'o-admin', 'o-keeper']) { const a = await run(newer, act, who), b = await run(base, act, who); wxN++; if (a.n >= 1 && a.r === b.r) wxRead++; }
  ok('C6', wxN > 0 && wxRead === wxN, '闻喜库链路动作运行时照旧读名录，且结果与基线一致（' + wxRead + '/' + wxN + '）');
  ok('C3', taintedRead === taintedN, '要名录的动作（qBoot／qTodo／qOrders／getConfig）仍读名录（' + taintedRead + '/' + taintedN + '）');
  // 标签与脱敏：带人名的单据，qOrders／qBoot 对多个岗位的输出逐项一致（含 withPeopleLbl、piiScrub 结果）
  const seed2 = () => { seed(); S.orders = [{ _id: 'od1', no: 'A001', status: 'approved', salesManager: '业务乙', operator: '库管丙', createdBy: '采购丁', customer: '客户戊', company: '某某贸易', companyKey: 'CK1', weight: 10, createdAt: 1792291000000 }]; };
  let lblDiff = [], lblSeen = 0;
  for (const who of roles) for (const act of ['qOrders', 'qBoot', 'qTodo']) {
    const go = async inst => { as(who); seed2(); let r; try { r = await inst.main({ action: act, start: '2020-01-01', end: '2099-12-31', today: '2026-10-18' }); } catch (e) { r = { threw: String(e && e.message) }; } return JSON.stringify(r); };
    const a = await go(newer), b = await go(base);
    if (a !== b) { lblDiff.push(who + '/' + act); if (process.env.D84_DBG) { let i = 0; while (a[i] === b[i]) i++; console.log('DIFF', who, act, a.slice(Math.max(0, i - 80), i + 120), '|||', b.slice(Math.max(0, i - 80), i + 120)); } } if (/（|业务乙|库管丙/.test(a)) lblSeen++;
  }
  ok('C4', lblDiff.length === 0 && lblSeen > 0, '带人名的单据：多岗位 qOrders／qBoot／qTodo 的标签与脱敏输出与基线逐项一致（' + roles.length * 3 + ' 组，含人名 ' + lblSeen + ' 组）' + (lblDiff.length ? '：' + lblDiff.join('、') : ''));
  ok('C5', src.split(GATE).length === 2 && src.split('await loadPeople()').length === 2 + 0 || src.split('loadPeople()').length <= 4, 'loadPeople 只有 main 一个调用点，且带免读门');

  // ---------- ⑪ 首屏错峰 ----------
  const app = JSON.parse(rd('miniprogram/app.json')), pr = app.preloadRule || {};
  ok('D1', !pr['pages/stock/index'], 'app.json 的 preloadRule 里没有看板入口（不再进看板就抢 qBoot 的带宽）');
  const pre = {}; Object.keys(pr).forEach(k => (pr[k].packages || []).forEach(p => { pre[p] = 1; }));
  ok('D2', pre['pages/detail'] && pre['pages/approve'] && pre['pages/inventory'], '原看板预下载的 detail／approve／inventory 仍由其他页预下载（挪到二级触发，没丢）');
  const tb = rd('miniprogram/custom-tab-bar/index.js'), ap = rd('miniprogram/utils/api.js');
  ok('D3', /afterBoot\(\(\) => this\._sendTodo\(role, who, fresh\)\)/.test(tb) && /_sendTodo\(role, who, fresh\) \{\n\s+if \(require\('\.\.\/utils\/user\.js'\)\.loggedOutLocal\(\)\) return;[^\n]*\n\s+require\('\.\.\/utils\/notice\.js'\)\.unread\(fresh\)/.test(tb) && /call\('qTodo', todoArg\(\)\)/.test(tb), '页签条：notice.unread 与 qTodo 都挪进 _sendTodo，由 afterBoot 排在 qBoot 之后');
  ok('D4', /if \(action === 'qBoot'\) bootTrack\(p\);/.test(ap) && /const BOOT_WAIT_MAX = 4000;/.test(ap), 'api.js：qBoot 在途登记，afterBoot 有 4 秒兜底');
  ok('D5', /const gap = \(role === 'boss' \|\| role === 'admin'\) \? 8000 : 30000;/.test(tb) && /now - this\._todoAt < gap\) return;/.test(tb), '节流间隔不变（领导／运维 8 秒，其余 30 秒）');
  // 行为：模拟 api.js 的 afterBoot（真代码在 vm 里跑）
  {
    const vm = require('vm');
    const piece = ap.slice(ap.indexOf('const BOOT_WAIT_MAX'), ap.indexOf('function call_('));
    const box = { setTimeout, Promise, out: [] }; vm.createContext(box);
    vm.runInContext(piece + '\nthis.bootTrack = bootTrack; this.afterBoot = afterBoot;', box);
    let res; const p = new Promise(r => { res = r; });
    box.afterBoot(() => box.out.push('free'));   // 无在途：立刻
    box.bootTrack(p); box.afterBoot(() => box.out.push('later'));
    const early = box.out.slice(); res(1); await new Promise(r => setTimeout(r, 10));
    ok('D6', early.join() === 'free' && box.out.join() === 'free,later', 'afterBoot 行为：无 qBoot 在途立刻跑；有在途等它回来才跑');
    const p2 = Promise.reject(new Error('x')); p2.catch(() => {}); box.bootTrack(p2); box.afterBoot(() => box.out.push('afterFail')); await new Promise(r => setTimeout(r, 10));
    ok('D7', box.out.indexOf('afterFail') >= 0, 'qBoot 失败也放行红点请求（不饿死）');
  }
  // 冻结面
  // 10-25 审核：看板 pages/stock 基线换到 8651d34b——之后再无改动；此前差异只有问099、问093-6、问108-41、问093-6-02、问108-13/14/15 五件合法改看板，只换基线，wxtask／role.js 照旧，判定不变
  // 11-03 问495 Fable：看板基线再换到 07847c9f（之后再无改动）；此前差异只有用户已看过定稿的问426／问447／问431／问432／问445 合并，只换基线不放宽
  // 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
  // 问1184-02／问1167-01：role.js 对起点只许少 custstock 入口一行（-U0 逐行恰等于这一行），多一字即红
  const roleDiff = () => { const l = cp.execSync('git diff -U0 c5bebaf9 -- miniprogram/utils/role.js', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(x => /^[+-]/.test(x) && !/^(\+\+\+|---) /.test(x)); return (l.length === 0 || (l.length === 1 && /^-\s+custstock: \{ path: '\/pages\/unitstock\/index',\s+text: '单位寄存货', icon: 'spot' \},$/.test(l[0]))) ? '' : l.join('\n'); };
  const frz = (require('./_wx1017.js').only1017('c5bebaf9') ? '' : cp.execSync('git diff c5bebaf9 -- miniprogram/pages/wxtask', { cwd: ROOT, encoding: 'utf8' })) + roleDiff() + require('./_stock_pin.js').diff()   /* 问1293-02：对钉点恰只多 bookepoch.stamp 一行才算零差异，多一字节即红 */;
  ok('E1', frz === '', 'wxtask、看板页、role.js 相对本任务起点 c5bebaf9 零差异');
  const tbd = cp.execSync('git diff c5bebaf9 -- miniprogram/custom-tab-bar', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(l => /^[+-][^+-]/.test(l));
  // 2026-11-15 问1081-45-18：页签条对 c5bebaf9 的差异分两笔登记——index.js 仅 79587decc（问084-⑪，原判据：≤12 行、不碰 ROLE_TABS／tabsOf）；
  //   index.wxss 仅 cf2257c4b（问795／796／797：半屏弹窗开着藏浮动问AI，+2 行：注释＋.aib.kbhide 一条规则，逐行核）；index.wxml 零差异；文件恰好两个
  const tbOf = f => cp.execSync('git diff -U0 c5bebaf9 -- miniprogram/custom-tab-bar/' + f, { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(l => /^[+-][^+-]/.test(l));
  const tbJs = tbOf('index.js'), tbCss = tbOf('index.wxss'), tbMl = tbOf('index.wxml');
  const tbFiles = cp.execSync('git diff --name-only c5bebaf9 -- miniprogram/custom-tab-bar', { cwd: ROOT, encoding: 'utf8' }).split('\n').filter(Boolean);
  const cssOk = c => c.length === 2 && c.every(l => l[0] === '+') && /问795/.test(c[0]) && /^\+\.aib\.kbhide \{ animation: none; opacity: 0; pointer-events: none; \}$/.test(c[1]);
  const jsOk = j => j.length > 0 && j.length <= 12 && !j.some(l => /ROLE_TABS|tabsOf\(/.test(l) && /^\+/.test(l) && !/tabsOf\(role\)/.test(l));
  ok('E2', jsOk(tbJs) && cssOk(tbCss) && tbMl.length === 0 && tbFiles.length === 2 && tbFiles.every(f => /custom-tab-bar\/index\.(js|wxss)$/.test(f)), '页签条相对 c5bebaf9：index.js ' + tbJs.length + ' 行（79587decc 问084-⑪，≤12）＋index.wxss 恰为已登记 +2 行（cf2257c4b 问795／796／797），wxml 零差异，文件恰好两个');
  ok('E2f', !cssOk(tbCss.concat(['+.evil{}'])) && !cssOk(['+/* 问795 */', '+.aib.kbhide { animation: none; }']) && !jsOk(tbJs.concat(['+  ROLE_TABS.x = 1;'])) , '反证：wxss 多一行或规则被改、js 动 ROLE_TABS，E2 判红');
  console.log(bad ? '失败 ' + bad : '全部通过');
};

const RM = path.join(ROOT, 'cloudfunctions/api/route_meta.js');
const MUTS = [
  ['M1 去掉免读门（每次都读名录）', [{ file: API, from: GATE, to: 'await loadPeople();' }], null],
  ['M2 懒加载代理取不到成员', [{ file: API, from: 'get: function (_, k) { return real()[k]; }', to: 'get: function (_, k) { return undefined; }' }], null],
  ['M3 页签条红点请求不等 qBoot', [{ file: 'miniprogram/custom-tab-bar/index.js', from: 'afterBoot(() => this._sendTodo(role, who, fresh));', to: 'this._sendTodo(role, who, fresh);' }], null],
  ['M4 qBoot 不登记在途', [{ file: 'miniprogram/utils/api.js', from: "if (action === 'qBoot') bootTrack(p);", to: '' }], null],
  ['M5 看板入口又挂预下载', [{ file: 'miniprogram/app.json', from: '"preloadRule": {\n', to: '"preloadRule": {\n    "pages/stock/index": { "network": "all", "packages": ["pages/detail"] },\n' }], null],
  ['M6 红点节流间隔被改', [{ file: 'miniprogram/custom-tab-bar/index.js', from: '? 8000 : 30000', to: '? 8000 : 3000' }], null],
  ['M7 免读判定放过要名录的 qOrders', [{ file: API, from: "function peopleFree(a) { return typeof a === 'string' &&", to: "function peopleFree(a) { return a === 'qOrders' || typeof a === 'string' &&" }], null],
  ['M8 route_meta 少一个动作（生成物与源码对不上）', [], { from: '    acceptGap: 1,\n', to: '' }],
  ['M10 route_meta 免读名录混进闻喜库动作', [], { from: 'NO_PEOPLE_ACTS: {\n', to: 'NO_PEOPLE_ACTS: {\n    qWenxiTasks: 1,\n    uploadWenxiBill: 1,\n' }],
  ['M9 route_meta 免读名录混进 qBoot', [], { from: 'NO_PEOPLE_ACTS: {\n', to: 'NO_PEOPLE_ACTS: {\n    qBoot: 1,\n' }]
];
if (MUT) main().then(() => process.exit(bad ? 1 : 0)).catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
else main().then(() => {
  if (bad) { process.exit(1); }
  let red = 0;
  MUTS.forEach(([name, list, disk]) => {
    let bak = null;
    try {
      if (disk) { bak = fs.readFileSync(RM, 'utf8'); if (bak.indexOf(disk.from) < 0) { console.log('  ❌ 反证 ' + name + '：锚点没找到'); return; } fs.writeFileSync(RM, bak.replace(disk.from, disk.to)); }
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D2563_MUT: JSON.stringify({ list }) }), encoding: 'utf8', timeout: 280000 });
      const isRed = r.status !== 0 && r.status !== 3;
      if (isRed) red++;
      console.log('  ' + (isRed ? '✅' : '❌') + ' 反证 ' + name + '：撤掉修复后' + (isRed ? '变红' : (r.status === 3 ? '锚点没找到' : '仍然通过')));
    } finally { if (bak !== null) fs.writeFileSync(RM, bak); }
  });
  console.log(red === MUTS.length ? '✅ d2563 反证 ' + red + '/' + MUTS.length + ' 全红' : '❌ d2563 反证只红了 ' + red + '/' + MUTS.length);
  process.exit(red === MUTS.length ? 0 : 1);
}).catch(e => { console.log('❌ 崩：' + (e && e.stack || e)); process.exit(1); });
