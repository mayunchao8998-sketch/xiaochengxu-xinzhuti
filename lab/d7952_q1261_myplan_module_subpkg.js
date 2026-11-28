// 问1261 主包超限：客户页签「我的计划」页留主包（路径、ROLE_TABS 不动），页内槽模块 pg-myplan 整套挪进 list-tool 分包。
// 判据：①主包没有 pg-myplan 组件、没有 pages/myplan/logic.js；②分包里有且 pgmod 生成一致；③宿主 list 页引分包路径＋占位＋预加载 list-tool；
// ④主包里没有任何文件 require 分包（list-tool）下的模块；⑤客户 /pages/myplan/index 仍是已注册的主包页、ROLE_TABS 引用不变。MUT=1 反证。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.MYPLAN_MUT === '1';
let fail = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) fail++; };
const rd = r => fs.readFileSync(path.join(MP, r), 'utf8');
const ex = r => fs.existsSync(path.join(MP, r));
const app = JSON.parse(rd('app.json'));
ok(MUT ? false : !ex('components/pg-myplan/index.js') && !ex('pages/myplan/logic.js'), '①主包没有 pg-myplan 组件、没有 pages/myplan/logic.js');
ok(ex('pages/list-tool/pg-myplan/index.js') && ex('pages/list-tool/pg-myplan/index.wxml') && ex('pages/list-tool/logic-myplan.js'), '②分包里有 pg-myplan 整套和 logic-myplan.js');
const lj = JSON.parse(rd('pages/list/index.json'));
ok((lj.usingComponents || {})['pg-myplan'] === '/pages/list-tool/pg-myplan/index' && (lj.componentPlaceholder || {})['pg-myplan'] === 'view', '③宿主 list 页引分包路径且有占位');
ok(((app.preloadRule || {})['pages/list/index'] || {}).packages.includes('pages/list-tool'), '③ list 页预加载 list-tool');
// ④ 主包文件不 require 分包
const sub = app.subpackages.map(s => s.root);
const mainDirs = ['utils', 'components', 'custom-tab-bar', 'pages/stock', 'pages/add', 'pages/list', 'pages/mine', 'pages/planexport', 'pages/myplan', 'pages/customer', 'pages/plan', 'pages/salesplan', 'pages/welcome'];
const bad = [];
const walk = d => { const a = path.join(MP, d); if (!fs.existsSync(a)) return; fs.readdirSync(a, { withFileTypes: true }).forEach(e => { const r = d + '/' + e.name; if (e.isDirectory()) { if (e.name !== 'node_modules') walk(r); } else if (/\.js$/.test(e.name) && !sub.some(s => r.startsWith(s + '/'))) { const t = rd(r).replace(/\/\/[^\n]*/g, ''); if (/require\([^)]*list-tool\//.test(t) && !/^pages\/list-tool\//.test(r)) bad.push(r); } }); };
mainDirs.forEach(walk);
ok(bad.length === 0, '④主包文件没有 require list-tool 分包模块' + (bad.length ? '：' + bad.join('、') : ''));
ok(app.pages.includes('pages/myplan/index') && !sub.includes('pages/myplan'), '⑤ /pages/myplan/index 仍是主包页（客户 reLaunch 照开）');
const role = rd('utils/role.js');
ok(/myplan:\s*\{ path: '\/pages\/myplan\/index'/.test(role) && /guest:\s*\[T\.spot, T\.planEntry, T\.myplan\]/.test(role), '⑤ ROLE_TABS 客户页签 [现货, 提计划, 我的计划] 不动');
console.log(fail ? '\n❌ d7952 有 ' + fail + ' 处不对' : '\n✅ d7952 全过');
process.exit(fail ? 1 : 0);
