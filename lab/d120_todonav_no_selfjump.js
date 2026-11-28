// d120 · 待办：目标页就是当前页时，一步都不许跳（2026-09-20 查出的真 bug）。
// 病根：settle 页把 go:'settle' 的待办显示在自己页顶（settle:158 SETTLE_GO），
// 而 todonav「目标是本岗自己的页签页就 reLaunch」会把**他正看着的这一页整页重建**——
// 滚动没了、展开没了、列表回顶，**而他什么也没办成**。撞 §0.5 铁律二「回到顶部＝不合格」。
const fs = require('fs'), path = require('path');
const Module = require('module'), vm = require('vm');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram');

console.log('【d120】待办不许把人在原地弹一次');

// 真跑 todonav：把 wx / getCurrentPages / require 全桩掉，记录它到底调了哪个跳转 API
function run(curRoute, go, role) {
  const calls = [];
  const wxStub = {
    switchTab: o => calls.push(['switchTab', o.url]),
    reLaunch: o => calls.push(['reLaunch', o.url]),
    navigateTo: o => calls.push(['navigateTo', o.url]),
    redirectTo: o => calls.push(['redirectTo', o.url]),
    navigateBack: () => calls.push(['navigateBack', '']),
    showToast: () => {}, setStorageSync: () => {}, getStorageSync: () => '', removeStorageSync: () => {}
  };
  const file = path.join(MP, 'utils', 'todonav.js');
  const src = fs.readFileSync(file, 'utf8');
  const sandboxRequire = (id) => {
    if (/role/.test(id)) return {
      isTabBarPage: p => ['/pages/stock/index', '/pages/add/index', '/pages/list/index',
                          '/pages/planexport/index', '/pages/mine/index'].indexOf(p) >= 0,
      getRole: () => role,
      tabsOf: () => [{ path: '/pages/settle/index' }, { path: '/pages/list/index' }]
    };
    if (/todolocate/.test(id)) return { dropLocate: () => {} };
    if (/go(\.js)?$/.test(id)) return { go: require(path.join(MP, 'utils/go.js')).go, goTab: p => calls.push(['goTab', p]) };   // go() 使用真实跳转包装，只隔离页签映射
    return {};
  };
  const m = { exports: {} };
  const fn = vm.runInThisContext(Module.wrap(src), { filename: file });
  const oldWx = global.wx, oldGcp = global.getCurrentPages;
  global.wx = wxStub;
  global.getCurrentPages = () => [{ route: curRoute }];
  try { fn.call(m.exports, m.exports, sandboxRequire, m, file, path.dirname(file)); m.exports.goTodo(go, { items: [], n: 0 }); }
  finally { global.wx = oldWx; global.getCurrentPages = oldGcp; }
  return calls;
}

console.log('\n① 人已经在目标页上：一个跳转 API 都不许调');
const same = run('pages/settle/index', 'settle', 'purchase');
ok(same.length === 0, '物采在结算页点 go:settle 的待办 → 不跳　实际调用：' + (JSON.stringify(same) || '无'));
const same2 = run('pages/list/index', 'list', 'keeper');
ok(same2.length === 0, '库管在流水页点 go:list 的待办 → 不跳　实际调用：' + (JSON.stringify(same2) || '无'));

console.log('\n② 不在目标页上：照常跳，闸没有把正常的路也堵死');
const go1 = run('pages/mine/index', 'settle', 'purchase');
ok(go1.length === 1 && /settle/.test(go1[0][1]), '从「我的」点 go:settle → 照常跳　' + JSON.stringify(go1));
const go2 = run('pages/mine/index', 'planexport', 'keeper');
ok(go2.length === 1 && go2[0][0] === 'switchTab', 'tabBar 页仍走 switchTab　' + JSON.stringify(go2));

console.log('\n③ arrival：正路是宿主就地开弹层；**走到 todonav 说明宿主没接住，那就退回老行为**');
// 2026-09-20 改回：接不住就落 openDocRange 钥匙 + 去流水页（跟改之前一模一样，能办事），
// 不许在这里写「请到 XX 页点开」——指路比老行为更糟（§0.4：凡出现「请到 XX 页」都是没干完活）。
const arr = run('pages/mine/index', 'arrival', 'keeper');
ok(arr.length === 1 && arr[0][0] === 'navigateTo' && arr[0][1] === '/pages/list-tool/index',   // 问837：流水二级页，不再 switchTab
   'arrival 兜底＝退回老行为（落钥匙 + 去流水页）　' + JSON.stringify(arr));
const navSrc = fs.readFileSync(path.join(MP, 'utils', 'todonav.js'), 'utf8');
const arrBlk = (navSrc.match(/if \(g === 'arrival'\)[\s\S]*?\n  \}/) || [''])[0];
ok(!/showToast/.test(arrBlk), 'arrival 分支里没有"请到 XX 页点开"这类指路 toast');
ok(/openDocRange/.test(arrBlk), '兜底用的还是那把现成的钥匙，没新造机制');

console.log('\n④ 没登记的 go：说一声，不许点了没反应');
const nope = run('pages/mine/index', 'nosuchgo', 'keeper');
ok(nope.length === 0, '没登记的 go 不乱跳（toast 提示，见 todonav 源码）');

console.log(bad ? `\n❌ d120 有 ${bad} 处不对` : '\n✅ d120 全部通过');
process.exit(bad ? 1 : 0);
