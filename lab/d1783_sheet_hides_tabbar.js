// 2026-10-26 路径跟随：pg-plan 已随问138 挪到 pages/add-tool/pg-plan，槽内模块加载路径同步（判定未动）
// d1783 · 2026-10-12 弹层开着时悬浮页签条必须退场——槽内模块里拿不到 #tabbar 的那类漏（物采「结算」页「进项发票核销」弹层，上传按钮被页签条盖住）
// 根因：页签条 z-index 900 高于弹层壳 801，只能靠各页 _tabHide(on) 给页签条 setData({hide}) 藏（class kbhide，「问AI」圆钮 .aib 同一个 hide 一并藏）。
//   settle / myplan / plan 作为槽内模块（components/pg-*，挂在 add / list 外壳页里）时没有 #tabbar，旧 _tabHide 只找 selectComponent('#tabbar') → null → 不藏。
//   pagecomp 已给模块提供 this.getTabBar()（宿主页的真页签条），customer 早就是「#tabbar 找不到就回落 getTabBar」的写法，这三处照同一句补上。
// 覆盖：
//   ① settle / myplan / plan 各两种形态——独立页（有 #tabbar，无 getTabBar）、槽内模块（无 #tabbar，只有宿主 getTabBar，走真 pagecomp + 真 components/pg-*）——
//      真调打开 / 关闭弹层的处理函数，断言页签条 hide 先 true 后 false。
//        settle：openIv/closeIv、openSi/closeSi、openIv → onIvGoSettle（核销跳结算：回）
//        myplan：openStaff/closeStaff
//        plan：_showSummary（核对摘要弹层）→ backToEdit；再开 → confirmSummary
//   ② 组件内部自开的弹层（sales-pick「选择业务经理」，宿主不知道）：开→藏、✕/选人→回、弹层开着组件被卸 → 回；真页签页走 getTabBar、假页签页走 #tabbar。
//   ③ 静态守卫：miniprogram 下所有 _tabHide 的实现必须用 getTabBar（含「#tabbar 找不到回落 getTabBar」），不许只有 selectComponent('#tabbar')。
// 反证（子进程里内存改坏，本仓文件不动）：M1 撤 settle 的回落 → ①的 settle 槽内两条红 + ③红；M2 撤 sales-pick 的藏 → ②红。还原必须绿。
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const MP = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D1783_MUT || '';

if (!process.env.D1783_CHILD) {
  let FAIL = 0;
  const run = mut => { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D1783_CHILD: '1', D1783_MUT: mut || '' }), encoding: 'utf8', timeout: 90000 }); return { out: (r.stdout || '') + (r.stderr || ''), code: r.status }; };
  const g = run('');
  process.stdout.write(g.out);
  if (g.code !== 0) FAIL++;
  console.log('\n══ 反证 ══');
  [['M1', '撤 settle 的 getTabBar 回落（index.js 与 logic.js 同撤）'], ['M2', '撤 sales-pick 开弹层时的藏']].forEach(([k, d]) => {
    const m = run(k); const red = (m.out.match(/❌/g) || []).length; const miss = /MUT_HIT=0/.test(m.out);
    console.log(m.out.split('\n').filter(l => /❌|MUT_HIT/.test(l)).map(l => '    | ' + l).join('\n'));
    const good = red > 0 && !miss && m.code !== 0;
    console.log((good ? '  ✅ ' : '  ❌ ') + k + ' ' + d + ' → 必须红：' + (miss ? '没找到要撤的那处' : red + ' 条红，退出码 ' + m.code));
    if (!good) FAIL++;
  });
  console.log(FAIL ? '\n❌ d1783 有 ' + FAIL + ' 处不对' : '\n✅ d1783 全过');
  process.exit(FAIL ? 1 : 0);
}

// ———————————— 子进程 ————————————
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const later = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('  ❌ 超时'); process.exit(1); }, 60000).unref();
const store = { user_role: 'purchase' };
const base = {
  getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = v; }, removeStorageSync: k => { delete store[k]; },
  getStorageInfoSync: () => ({ keys: Object.keys(store) }), nextTick: cb => Promise.resolve().then(cb),
  getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20, pixelRatio: 2, platform: 'devtools' }),
  getWindowInfo: () => ({ windowWidth: 375, statusBarHeight: 20 }),
  getAccountInfoSync: () => ({ miniProgram: { appId: 'FAKE_app', envVersion: 'develop' } }),
  cloud: { callFunction: () => Promise.resolve({ result: { ok: true, data: [] } }) }
};
globalThis.wx = new Proxy(base, { get(t, k) { if (k in t) return t[k]; if (typeof k === 'string') return function () { return {}; }; } });
const APP = { globalData: {} }; globalThis.getApp = () => APP;
let pages = []; globalThis.getCurrentPages = () => pages;
let captured = null; globalThis.Page = c => { captured = c; }; globalThis.Component = c => { captured = c; };

let mutHit = 0;
const cache = {};
function load(f) {
  f = fs.existsSync(f) && fs.statSync(f).isFile() ? f : f + '.js';
  if (cache[f]) return cache[f].exports;
  const m = { exports: {} }; cache[f] = m;
  let src = fs.readFileSync(f, 'utf8');
  if (MUT === 'M1' && /pages\/(settle\/(index|logic)|add-tool\/logic-settle)\.js$/.test(f)) {
    const re = / \|\| \(typeof this\.getTabBar === 'function' && this\.getTabBar\(\)\)/;
    if (re.test(src)) mutHit++; src = src.replace(re, '');
  }
  if (MUT === 'M2' && /components\/sales-pick\/index\.js$/.test(f)) {
    const re = /show\(\) \{ this\.setData\(\{ open: true \}\); this\._tabHide\(true\); \}/;
    if (re.test(src)) mutHit++; src = src.replace(re, 'show() { this.setData({ open: true }); }');
  }
  const fn = vm.runInThisContext(Module.wrap(src), { filename: f });
  const rq = Object.assign(i => load(path.resolve(path.dirname(f), i)), { async: i => Promise.resolve().then(() => load(path.resolve(path.dirname(f), i))) });   // 问1007：真机 require.async 的桩（plan 的 _showSummary 方法体在分包模块）
  fn.call(m.exports, m.exports, rq, m, f, path.dirname(f));
  return m.exports;
}
function mkSetData(inst) {
  return function (o, cb) {
    Object.keys(o || {}).forEach(k => { inst.data[k] = o[k]; });
    if (typeof cb === 'function') setTimeout(() => cb.call(inst), 0);
  };
}
const mkTb = () => ({ data: { hide: false }, setData(o) { Object.assign(this.data, o); }, refresh() {}, loadTodo() {} });
const q = () => { const x = { select: () => x, selectAll: () => x, in: () => x, boundingClientRect: () => x, scrollOffset: () => x, fields: () => x, exec: cb => cb && cb([]) }; return x; };

// 独立页：真 pages/X/index.js 的 Page 配置；有 #tabbar（selectComponent），没有 getTabBar（非 tabBar 页的真实情况）
function standalone(name) {
  captured = null; load(path.join(MP, 'pages', name, 'index.js'));
  const inst = Object.assign({}, captured); inst.data = JSON.parse(JSON.stringify(captured.data || {}));
  inst.setData = mkSetData(inst); const tb = mkTb();
  inst.selectComponent = sel => (sel === '#tabbar' ? tb : null); inst.selectAllComponents = () => []; inst.createSelectorQuery = q; inst.animate = function () {};
  delete inst.getTabBar; inst.route = 'pages/' + name + '/index';
  pages = [inst];
  return { inst, tb };
}
// 槽内模块：真 components/pg-X/index.js（pagecomp 包出来的 Component）；无 #tabbar；getTabBar 是 pagecomp 给的，转问宿主页（当前页栈顶）
function slotModule(name, hostRoute) {
  captured = null; load(path.join(MP, (name === 'settle' || name === 'plan') ? 'pages/add-tool' : 'pages/list-tool', 'pg-' + name, 'index.js'));
  const cdef = captured, comp = Object.assign({}, cdef.methods);
  comp.data = JSON.parse(JSON.stringify(cdef.data || {})); comp.setData = mkSetData(comp);
  comp.selectComponent = () => null; comp.selectAllComponents = () => []; comp.createSelectorQuery = q; comp.animate = function () {};
  cdef.lifetimes.created.call(comp);
  const tb = mkTb(); const host = { route: hostRoute, getTabBar: () => tb };   // 宿主页（add / list 外壳）的真页签条
  pages = [host];
  return { inst: comp, tb };
}

(async () => {
  const FORMS = [['独立页（有 #tabbar）', standalone], ['槽内模块（无 #tabbar，只有宿主 getTabBar）', slotModule]];
  const hostOf = { settle: 'pages/add/index', myplan: 'pages/list/index', plan: 'pages/add/index' };
  for (const [label, mk] of FORMS) {
    console.log('\n① ' + label);
    const mkOf = n => (mk === slotModule ? mk(n, hostOf[n]) : mk(n));

    let { inst, tb } = mkOf('settle'); const h = () => tb.data.hide;
    inst.openIv(); const a = h(); inst.closeIv(); const b = h();
    ok(a === true && b === false, 'settle 进项发票核销：openIv → hide=' + a + '，closeIv → hide=' + b);
    inst.openSi(); const c = h(); inst.closeSi(); const d = h();
    ok(c === true && d === false, 'settle 销项发票导入：openSi → hide=' + c + '，closeSi → hide=' + d);
    inst.openIv(); const e = h(); inst.onIvGoSettle(); const f = h();
    ok(e === true && f === false, 'settle 核销里点「去结算」：打开 hide=' + e + '，onIvGoSettle → hide=' + f);

    ({ inst, tb } = mkOf('myplan'));
    inst.setData({ co: { isOwner: true } }); inst._askedSub = true;
    inst.openStaff(); const g = tb.data.hide; inst.closeStaff(); const i = tb.data.hide;
    ok(g === true && i === false, 'myplan 员工管理：openStaff → hide=' + g + '，closeStaff → hide=' + i);

    ({ inst, tb } = mkOf('plan'));
    inst._showSummary([], { planDate: '2026-10-12', projectName: 'FAKE_工地' }); await later(30);
    const j = tb.data.hide && inst.data.summaryShow; inst.backToEdit(); const k = tb.data.hide;
    ok(j === true && k === false && !inst.data.summaryShow, 'plan 提交前核对：_showSummary → hide=' + j + '，backToEdit → hide=' + k);
    inst.submit = function () {};   // 只看弹层进退，不走真提交
    inst._showSummary([], { planDate: '2026-10-12' }); await later(30);
    const l = tb.data.hide; inst.confirmSummary(); const m = tb.data.hide;
    ok(l === true && m === false, 'plan 核对里点确认提交：打开 hide=' + l + '，confirmSummary → hide=' + m);
  }

  console.log('\n② 组件内部自开的弹层：sales-pick（宿主不知道）');
  for (const [label, kind] of [['真页签页（getTabBar）', 'tab'], ['假页签页（#tabbar）', 'fake']]) {
    delete cache[path.join(MP, 'components', 'sales-pick', 'index.js')]; captured = null; load(path.join(MP, 'components', 'sales-pick', 'index.js'));
    const cdef = captured, sp = Object.assign({}, cdef.methods); sp.data = JSON.parse(JSON.stringify(cdef.data || {})); sp.setData = mkSetData(sp); sp.triggerEvent = function () {};
    const tb = mkTb();
    pages = [kind === 'tab' ? { route: 'pages/add/index', getTabBar: () => tb } : { route: 'pages/plan/index', selectComponent: s => (s === '#tabbar' ? tb : null) }];
    sp.show(); const a = tb.data.hide; sp.hide(); const b = tb.data.hide;
    sp.show(); sp.pick({ currentTarget: { dataset: { u: '' } } }); const c = tb.data.hide;
    sp.show(); cdef.lifetimes.detached.call(sp); const d = tb.data.hide;
    ok(a === true && b === false && c === false && d === false, label + '：show → ' + a + '；✕ → ' + b + '；选人 → ' + c + '；开着被卸 → ' + d);
  }

  console.log('\n③ 静态守卫：每个 _tabHide 实现都得拿得到槽内的宿主页签条');
  const files = [];
  (function walk(dir) { fs.readdirSync(dir, { withFileTypes: true }).forEach(e => { const p = path.join(dir, e.name); if (e.isDirectory()) { if (e.name !== 'node_modules') walk(p); } else if (/\.js$/.test(e.name)) files.push(p); }); })(MP);
  let impl = 0; const badImpl = [];
  files.forEach(f => {
    const s = fs.readFileSync(f, 'utf8'); const re = /\b_tabHide\s*\(\s*on\s*\)\s*\{/g; let mm;
    while ((mm = re.exec(s))) {
      let depth = 1, i = re.lastIndex; while (i < s.length && depth) { if (s[i] === '{') depth++; else if (s[i] === '}') depth--; i++; }
      const body = s.slice(re.lastIndex, i - 1); impl++;
      if (!/getTabBar/.test(body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/[^\n]*/g, ''))) badImpl.push(path.relative(MP, f));
    }
  });
  ok(impl > 0 && badImpl.length === 0, '_tabHide 实现共 ' + impl + ' 处，全部带 getTabBar' + (badImpl.length ? '；只有 #tabbar 的：' + badImpl.join('、') : ''));
  const settleSrc = fs.readFileSync(path.join(MP, 'pages/add-tool/logic-settle.js'), 'utf8') + fs.readFileSync(path.join(MP, 'pages/settle/index.js'), 'utf8');
  ok(!/_tabHide\(on\) \{\s*const tb = this\.selectComponent\('#tabbar'\);\s*if \(tb\)/.test(settleSrc), 'settle 的 _tabHide 不是旧的「只找 #tabbar」写法');

  if (MUT) console.log('  MUT_HIT=' + (mutHit > 0 ? mutHit : 0));
  console.log(bad ? '\n❌ 子进程 ' + bad + ' 条不对' : '\n✅ 子进程全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常 ' + (e && e.stack)); process.exit(1); });
