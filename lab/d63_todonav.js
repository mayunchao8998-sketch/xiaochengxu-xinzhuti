// d63 · 待办点进去必须落到对应的那一页（马超 2026-09-13：「你要确保每一个点击都要跳转到对应位置」）
// 起因：他点「入库单到了，到货通知单还没导出」，弹出的按日导单停在今天 9-13，
//       而那张单是 9-12 的；顺带查出出入库页的跳转表只写了 4 个 go，
//       业务经理点「销项发票还没开」「审批」毫无反应。
const path = require('path'), fs = require('fs');
console.log('读的根路径：' + path.join(__dirname, '..'));
let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };

const ROOT = path.join(__dirname, '..');
const MP = path.join(ROOT, 'miniprogram');
const api = fs.readFileSync(path.join(ROOT, 'cloudfunctions', 'api', 'index.js'), 'utf8');
const nav = fs.readFileSync(path.join(MP, 'utils', 'todonav.js'), 'utf8');
const app = JSON.parse(fs.readFileSync(path.join(MP, 'app.json'), 'utf8'));
const PAGES = require('./apppages.js')(app);   // 含分包（09-28）
const TABS = (app.tabBar && app.tabBar.list || []).map(x => x.pagePath);

// 服务端待办用到的全部 go 值
const gos = new Set();
const seg = api.slice(api.indexOf('function chainPending'), api.indexOf('async function actQTrace'));
seg.replace(/',\s*'([A-Za-z]+)'\)/g, (_, g) => { gos.add(g); return _; });   // 只认「'提示', 'go')」这种前面是字符串提示的最后一个位参；避免把 binderMark(ym,'out') 这类普通调用误当 go 值（2026-09-19）
api.replace(/go:\s*'([A-Za-z]+)'/g, (_, g) => { gos.add(g); return _; });
gos.delete('asc'); gos.delete('desc');

console.log('\n【d63】待办跳转');
console.log('\n══ ① 每个 go 都有落点 ══');
const navTargets = {};
nav.replace(/^\s*([A-Za-z]+):\s*'(\/pages\/[^']+)'/gm, (_, k, u) => { navTargets[k] = u; return _; });
Array.from(gos).sort().forEach(function (g) {
  if (g === 'arrival') {
    ok(/g === 'arrival'/.test(nav) && /openDocRange/.test(nav), 'arrival：留标记去流水页展开按日导单');
    return;
  }
  const u = navTargets[g];
  ok(!!u, g.padEnd(12) + ' 有对应页面　' + (u || '（没有！点了会没反应）'));
  if (!u) return;
  const page = u.replace(/^\//, '').split('?')[0];
  ok(PAGES.indexOf(page) >= 0, g.padEnd(12) + ' 页面在 app.json 里　' + page);
});

console.log('\n══ ② tabBar 页用 switchTab，其余用 navigateTo ══');
Object.keys(navTargets).forEach(function (g) {
  const page = navTargets[g].replace(/^\//, '').split('?')[0];
  if (TABS.indexOf(page) >= 0) {
    // 2026-09-18：todonav 不再自己维护 tabBar 页表，改问 role.js 的 isTabBarPage()
    ok(/isTabBarPage\(p0\)/.test(nav) && /switchTab/.test(nav), g + '（' + page + '）是页签页，走 switchTab');
  }
});
// 2026-09-20：四条跳转改走本文件的 _nav()（统一加 fail 兜底），原来那句 `/wx\.navigateTo/` 是**钉着旧写法**的。
// 按规矩「改口径先搜一遍演练里有没有断言钉着旧行为」——就是这一条，跟着改。
// 改成钉**这件事本身**：非页签页确实是拿 navigateTo 出去的，且这条出口带 fail 兜底。
ok(/_nav\('navigateTo'/.test(nav), '非页签页走 navigateTo（经 _nav）');
// 2026-10-04 乙组 E10（V14-P07）：_nav 改走 go.js 的 go()（栈满 redirectTo、失败出 hard 弹框），兜底在 go.js 里——钉「_nav 交给 go() 且 go() 带 fail」
ok((/function _nav\(fn, url, what\)[\s\S]{0,400}fail:/.test(nav) || (/function _nav\(fn, url, what\)[\s\S]{0,400}require\('\.\/go\.js'\)\.go\(fn, url, \{[^}]*hard: true/.test(nav) && /function go\([\s\S]{0,900}fail:/.test(require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/utils/go.js'), 'utf8')))), '★ _nav 带 fail 兜底——跳转失败时不许静默（微信这三个 API 失败时什么都不发生）');
ok(!/\bwx\.(navigateTo|switchTab|reLaunch)\(/.test(nav.replace(/wx\[fn\]/g, '')), '★ 没有绕过 _nav 的裸跳转（绕过去就等于漏了兜底）');

console.log('\n══ ③ 没登记的 go 要出声，不许点了没反应 ══');
ok(/showToast/.test(nav) && /console\.error/.test(nav), '未知 go 给提示并打日志');

console.log('\n══ ④ 三个页面都走这一份，不再各写各的 ══');
['pages/mine/index.js', 'pages/settle/index.js', 'pages/add/index.js'].forEach(function (f) {
  const s = fs.readFileSync(path.join(MP, f), 'utf8');
  ok(/require\('\.\.\/\.\.\/utils\/todonav\.js'\)/.test(s), f + '：引了 todonav');
  ok(/goTodoNav\(/.test(s), f + '：跳转交给 todonav');
  const own = (s.match(/wx\.navigateTo\(\{\s*url:\s*'\/pages\/'\s*\+\s*go/g) || []).length;
  ok(own === 0, f + '：没有自己再拼一套 /pages/+go 的跳法');
});

console.log('\n══ ⑤ 到货通知单带日期跨度（他点那一下的病根）══');
ok(/dateFrom/.test(api) && /dateTo/.test(api), 'api 待办项带 dateFrom/dateTo');
const li = fs.readFileSync(path.join(MP, 'pages/list/index.js'), 'utf8');
ok(/docStart: f, docEnd: t2/.test(li), '流水页按收到的跨度预填起止日期，不再默认今天');
['pages/mine/index.wxml', 'pages/add/index.wxml'].forEach(function (f) {
  const s = fs.readFileSync(path.join(MP, f), 'utf8');
  // 2026-10-05 甲-2 D09：settle「等我办的」列表换成「今天要处理」卡，日期跨度由 utils/todaycard.js dsOf 带（from / to），见 d966
  if (f === 'pages/settle/index.wxml') { ok(/from: t\.dateFrom \|\| '', to: t\.dateTo \|\| ''/.test(fs.readFileSync(path.join(MP, 'utils/todaycard.js'), 'utf8')), f + '：待办项把日期跨度带上（今天要处理卡经 todaycard.dsOf）'); return; }
  ok(/data-from="\{\{item\.dateFrom\}\}"/.test(s), f + '：待办项把日期跨度带上');
});

// 2026-09-19 真机 bug：运维切角色视角后，徽章/图标都换了、待办没重拉，还挂着旧角色的（物采进项发票）。
// 切换 success 里 setRole/setPreview 之后必须补 this.loadTodo()（reLaunch 早退那条不用）。静态守回归。
{
  const mj = fs.readFileSync(path.join(MP, 'pages/mine/index.js'), 'utf8');
  const seg = mj.slice(mj.indexOf('切换页签视图'), mj.indexOf('已切换'));
  ok(/setRole\(r\)/.test(seg) && /setPreview\(/.test(seg) && /this\.loadTodo\(\)/.test(seg)
     && seg.indexOf('this.loadTodo()') > seg.indexOf('setPreview('),
     'mine 切角色 success 里在 setRole/setPreview 之后补了 this.loadTodo()（待办按新视角重拉）');
}

console.log(FAIL ? `\nd63 不通过：${FAIL} 项` : '\nd63 通过');
process.exit(FAIL ? 1 : 0);
