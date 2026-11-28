// d449b · 槽内模块首次进入不卡「正在载入…」（2026-10-06 修件 wff；用户报：客户「提计划」页签一直卡在「正在载入计划…」）
// 根因：utils/pagecomp.js 只把 opts 里的函数拷进 methods，非函数顶层键（pages/plan 的 _draftKeys 数组）在组件实例上是 undefined；
//   plan onLoad 末行 DB.attach(this,'plan',this._draftKeys,…) 在 utils/draftbar.js keys.forEach 抛 TypeError，
//   slothost 的 setData 回调里 m.query() 抛出后 m.show() 不执行 → onShow / loadPlans 不跑 → loading 永远 true。
// 修法：pagecomp created 里把非函数、非 data、非生命周期的顶层键深拷挂到实例（照 Page 的样子）。
// 本演练走真链路：真 utils/slothost.js 外壳页（pages/add|list|planexport/index.js）+ 真 utils/pagecomp.js 包出来的 Component
//   （components/pg-*/index.js）+ 真 utils/api.js / draft.js / draftbar.js，只桩 wx（云调用按 action 喂数据）。
//   d269 用 mkPage 走的是 Page 原页（_draftKeys 在 Page 上本来就在），测不出这条。
// 断言：
//   A pg-plan（guest 在 add 槽）：首次进入不抛异常；onShow 跑到；loadPlans 被调（myPlans 发出）；myPlans 正常返回后 loading=false、列表有数；
//     模块模式下草稿三件都通：__db 已设且 keys = _draftKeys；恢复条「接着填 …」照样出、草稿内容照样填回；动手改 → 收条、1 秒后自动存进本机；
//     有没存的改动时开原生返回提醒、外壳 canLeave 转给模块弹「保存草稿 / 继续编辑 / 放弃」，选保存 → 存好、放行。
//   B pg-myplan（guest/list）、pg-salesplan（sales/planexport）、pg-settle（purchase/add）、pg-approve（boss/planexport）：首次进入不抛异常、loading 最终为 false。
// 反证：子进程里把 pagecomp 那一行在内存里撤掉（本仓文件不动），A 必须红；还原必须绿。
const fs = require('fs'), path = require('path'), vm = require('vm'), Module = require('module'), cp = require('child_process');
const MP = path.join(__dirname, '..', 'miniprogram');
const FIX_LINE = /\n[ \t]*\/\/ 2026-10-06 修件 [a-z]+：非函数的顶层键[^\n]*\n[ \t]*Object\.keys\(opts\)\.forEach\(k => \{ if \(k !== 'data' && !LIFE\[k\][^\n]*\n/;
const CASES = [
  ['pg-plan', 'guest', '/pages/add/index'],
  ['pg-myplan', 'guest', '/pages/list/index'],
  ['pg-salesplan', 'sales', '/pages/planexport/index'],
  ['pg-settle', 'purchase', '/pages/add/index'],
  ['pg-approve', 'boss', '/pages/planexport/index']
];

if (!process.env.D449B_CHILD) {
  let FAIL = 0;
  const run = (c, mut) => {
    const r = cp.spawnSync(process.execPath, [__filename].concat(c), { env: Object.assign({}, process.env, { D449B_CHILD: '1', D449B_MUT: mut || '' }), encoding: 'utf8', timeout: 60000 });
    return { out: (r.stdout || '') + (r.stderr || ''), code: r.status };
  };
  console.log('\n【d449b】槽内模块首次进入（Component + pagecomp + slothost 真链路）');
  CASES.forEach(c => { const r = run(c); process.stdout.write(r.out); if (r.code !== 0) FAIL++; });
  console.log('\n══ 反证 ══');
  const m = run(CASES[0], 'R1'); const red = (m.out.match(/❌/g) || []).length; const miss = /MUT_HIT=0/.test(m.out);
  console.log(m.out.split('\n').filter(l => /❌|MUT_HIT|★/.test(l)).map(l => '    | ' + l).join('\n'));
  console.log((red > 0 && !miss && m.code !== 0 ? '  ✅ ' : '  ❌ ') + 'R1 撤掉 pagecomp 挂非函数顶层键那一行 → pg-plan 必须红：' + (miss ? '没找到要撤的那行' : red + ' 条红'));
  if (!(red > 0) || miss || m.code === 0) FAIL++;
  const g = run(CASES[0], ''); const gr = (g.out.match(/❌/g) || []).length;
  console.log((gr === 0 && g.code === 0 ? '  ✅ ' : '  ❌ ') + '还原 → pg-plan 绿（' + gr + ' 条红）');
  if (gr || g.code !== 0) FAIL++;
  console.log(FAIL ? '\n❌ d449b 有 ' + FAIL + ' 处不对' : '\n✅ d449b 全过');
  process.exit(FAIL ? 1 : 0);
}

// ———————————— 子进程：跑一个模块 ————————————
const [COMP, ROLE, PHYS] = process.argv.slice(2);
const MUT = process.env.D449B_MUT || '';
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
const errs = [];
process.on('uncaughtException', e => { errs.push('uncaught: ' + (e && e.message)); });
process.on('unhandledRejection', e => { errs.push('unhandledRejection: ' + (e && e.message)); });
const later = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { console.log('  ❌ 超时'); process.exit(1); }, 30000).unref();

const ME = { _openid: 'FAKE_o_' + ROLE, companyKey: 'FAKE_公司', company: 'FAKE_公司', role: ROLE, status: 'active', name: 'FAKE_甲', orgUnit: '' };
const store = { user_role: ROLE };
const calls = [], sheets = [], alerts = [];
const PLAN_ROW = { _id: 'FAKE_p1', schemeCode: 'FAKE_JH1', status: 'customer_submitted', st: { label: '待确认', tone: 'amber' }, totalWeight: 3 };
const base = {
  getStorageSync: k => (k in store ? store[k] : ''), setStorageSync: (k, v) => { store[k] = JSON.parse(JSON.stringify(v)); }, removeStorageSync: k => { delete store[k]; },
  getStorageInfoSync: () => ({ keys: Object.keys(store) }),
  nextTick: cb => Promise.resolve().then(cb),
  getSystemInfoSync: () => ({ windowWidth: 375, statusBarHeight: 20, pixelRatio: 2, platform: 'devtools' }),
  getWindowInfo: () => ({ windowWidth: 375, statusBarHeight: 20 }),
  getAccountInfoSync: () => ({ miniProgram: { appId: 'FAKE_app', envVersion: 'develop' } }),
  showActionSheet: o => { sheets.push(o); },
  enableAlertBeforeUnload: () => { alerts.push('on'); }, disableAlertBeforeUnload: () => { alerts.push('off'); },
  cloud: { callFunction: ({ name, data }) => {
    const a = data && data.action; calls.push(a);
    if (a === 'me') return Promise.resolve({ result: { ok: true, data: { user: ME } } });
    if (a === 'myPlans') return Promise.resolve({ result: { ok: true, data: [PLAN_ROW] } });
    return Promise.resolve({ result: { ok: true, data: [] } });
  } }
};
// 没列到的 wx.* 一律给空函数（真基础库都有，这里只看链路），记下来便于排查
const missing = new Set();
globalThis.wx = new Proxy(base, { get(t, k) { if (k in t) return t[k]; if (typeof k === 'string') { missing.add(k); return function () { return {}; }; } } });
const APP = { globalData: {} }; globalThis.getApp = () => APP;
let pages = []; globalThis.getCurrentPages = () => pages;
let captured = null; globalThis.Page = c => { captured = c; }; globalThis.Component = c => { captured = c; };

let mutHit = -1;
const cache = {};
function load(f) {
  f = fs.existsSync(f) && fs.statSync(f).isFile() ? f : f + '.js';
  if (cache[f]) return cache[f].exports;
  const m = { exports: {} }; cache[f] = m;
  let src = fs.readFileSync(f, 'utf8');
  if (MUT === 'R1' && /utils\/pagecomp\.js$/.test(f)) { mutHit = FIX_LINE.test(src) ? 1 : 0; src = src.replace(FIX_LINE, '\n'); }
  const fn = vm.runInThisContext(Module.wrap(src), { filename: f });
  fn.call(m.exports, m.exports, i => load(path.resolve(path.dirname(f), i)), m, f, path.dirname(f));
  return m.exports;
}
// setData：同步落数据，回调在下一轮（同真机「渲染后」）
function mkSetData(inst) {
  return function (o, cb) {
    Object.keys(o || {}).forEach(k => {
      if (k.indexOf('.') < 0 && k.indexOf('[') < 0) { inst.data[k] = o[k]; return; }
      const ps = k.match(/[^.[\]]+/g) || []; let t = inst.data;
      for (let i = 0; i < ps.length - 1; i++) { if (t[ps[i]] == null) t[ps[i]] = /^\d+$/.test(ps[i + 1]) ? [] : {}; t = t[ps[i]]; }
      t[ps[ps.length - 1]] = o[k];
    });
    if (typeof cb === 'function') setTimeout(() => { try { cb.call(inst); } catch (e) { errs.push('setData 回调: ' + e.message); } }, 0);
  };
}
const q = () => { const x = { select: () => x, selectAll: () => x, in: () => x, boundingClientRect: () => x, scrollOffset: () => x, fields: () => x, exec: cb => cb && cb([]) }; return x; };

// —— 组件实例：照基础库，methods 挂到 this，data 深拷，created → attached
captured = null; load(path.join(MP, (COMP === 'pg-settle' || COMP === 'pg-plan') ? 'pages/add-tool' : COMP === 'pg-salesplan' ? 'pages/pickup-tool' : COMP === 'pg-myplan' ? 'pages/list-tool' : 'components', COMP, 'index.js')); const cdef = captured;
const comp = Object.assign({}, cdef.methods);
comp.data = JSON.parse(JSON.stringify(cdef.data || {})); comp.setData = mkSetData(comp);
comp.selectComponent = () => null; comp.selectAllComponents = () => []; comp.createSelectorQuery = q; comp.animate = function () {};
cdef.lifetimes.created.call(comp); if (cdef.lifetimes.attached) cdef.lifetimes.attached.call(comp);
// —— 宿主页：真 slothost 外壳
captured = null; load(path.join(MP, PHYS.replace(/^\//, '') + '.js')); const pdef = captured;
const page = Object.assign({}, pdef); page.data = JSON.parse(JSON.stringify(pdef.data || {})); page.setData = mkSetData(page); page.route = PHYS.slice(1);
page.selectComponent = sel => (sel === '#mod' && page.data.modKey ? comp : null);
page.getTabBar = () => ({ refresh() {}, loadTodo() {} });
pages = [page];

const draft = load(path.join(MP, 'utils', 'draft.js'));
const guard = (n, f) => { try { f(); } catch (e) { errs.push(n + ': ' + e.message); } };

(async () => {
  console.log('\n== ' + COMP + '（' + ROLE + ' 在 ' + PHYS + ' 槽）' + (MUT ? ' 【反证 ' + MUT + '】' : ''));
  if (MUT) console.log('  MUT_HIT=' + (mutHit === 1 ? 1 : 0));
  const isPlan = COMP === 'pg-plan';
  let dkey = '';
  if (isPlan) {
    // 本机先放一份「上次填到一半」的草稿（同真机被回收重进）
    store.draft_owner = draft.ownerOf(Object.assign({}, ME));
    dkey = draft.keyFor(ME, 'plan');
    store[dkey] = { t: Date.now() - 60000, d: { mode: 'single', carCount: 1, cars: [{ truck: 'FAKE_晋A1', driver: 'FAKE_乙' }], customerName: 'FAKE_客户甲', projectName: 'FAKE_工地' } };
  }
  // 基础库：外壳 onLoad → onShow；slothost 在 setData 回调里 query → show
  guard('host.onLoad', () => page.onLoad({}));
  guard('host.onShow', () => page.onShow());
  await later(300);
  ok(page.data.modKey && comp._loaded === true, '外壳挂上模块并 query 过（modKey=' + page.data.modKey + '，_loaded=' + comp._loaded + '）');
  ok(errs.length === 0, '首次进入不抛异常' + (errs.length ? '（' + errs.join(' / ') + '）' : ''));
  ok(comp._shown === true, '模块 onShow 跑到（_shown=' + comp._shown + '）');
  ok(comp.data.loading === false || (comp.data.loading === undefined && COMP === 'pg-settle'), 'loading 最终为 false（得 ' + comp.data.loading + '）');

  if (isPlan) {
    ok(calls.indexOf('myPlans') >= 0, 'loadPlans 被调用（myPlans 已发出；调过：' + calls.join(',') + '）');
    ok(comp.data.error === false && (comp.data.plans || []).length === 1 && comp.data.plans[0].schemeCode === 'FAKE_JH1', 'myPlans 正常返回 → 列表 1 条、不报错');
    ok(Array.isArray(comp._draftKeys) && comp._draftKeys.indexOf('cars') >= 0, '模块实例上有 _draftKeys（同 Page 原页）');
    ok(comp.__db && comp.__db.key === 'plan' && JSON.stringify(comp.__db.keys) === JSON.stringify(comp._draftKeys), 'draftbar __db 已设（key=plan，keys = _draftKeys）');
    // 恢复条
    ok(/^继续填写　\d\d:\d\d 存的，1 车$/.test(comp.data.draftBar || ''), '恢复条照样出（「' + comp.data.draftBar + '」）');
    ok(comp.data.customerName === 'FAKE_客户甲' && (comp.data.cars || [])[0] && comp.data.cars[0].truck === 'FAKE_晋A1', '草稿内容填回表单');
    ok(!(comp.__db && comp.__db.dirty), '恢复不算动手改（dirty=false）');
    // 自动存
    guard('edit', () => comp.setData({ customerName: 'FAKE_客户乙' }));
    ok(comp.data.draftBar === '' && comp.__db && comp.__db.dirty === true, '动手改 → 恢复条收起、记为有没存的改动');
    ok(alerts[alerts.length - 1] === 'on', '有没存的改动 → 开原生返回提醒');
    await later(1300);
    ok(store[dkey] && store[dkey].d && store[dkey].d.customerName === 'FAKE_客户乙', '停 1 秒自动存进本机草稿');
    ok(!!comp.__db && comp.__db.dirty === false && alerts[alerts.length - 1] === 'off', '存好后关返回提醒');
    // 离开提醒：外壳 canLeave 转给模块
    guard('edit2', () => comp.setData({ projectName: 'FAKE_工地2' }));
    let left = 0; let r;
    guard('host.canLeave', () => { r = page.canLeave(() => { left++; }); });
    ok(r === false && sheets.length === 1 && JSON.stringify(sheets[0].itemList) === JSON.stringify(['保存草稿', '继续编辑', '放弃']), '切页签：外壳 canLeave 转给模块，弹「保存草稿 / 继续编辑 / 放弃」');
    if (sheets[0]) guard('sheet', () => sheets[0].success({ tapIndex: 0 }));
    ok(left === 1 && !!store[dkey] && store[dkey].d.projectName === 'FAKE_工地2' && !!comp.__db && comp.__db.dirty === false, '选「保存草稿」→ 存好、放行');
    ok(errs.length === 0, '草稿三件全程不抛异常' + (errs.length ? '（' + errs.join(' / ') + '）' : ''));
  }
  // 切走再切回
  guard('host.onHide', () => page.onHide());
  guard('host.onShow#2', () => page.onShow());
  await later(300);
  ok(errs.length === 0 && comp.data.loading !== true, '切走再切回：不抛异常、loading 不卡（得 ' + comp.data.loading + '）');
  if (missing.size) console.log('  （桩里没写、被调到的 wx.*：' + [...missing].join(',') + '）');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.log('  ❌ 演练本身中途抛错：' + (e && e.message)); process.exit(1); });
