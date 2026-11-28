// d722 · 10-04 客户存货页撤销，入口全部落「单位寄存货」：无死链、标题统一、服务端能力不动
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const NEW = '/pages/unitstock/index';

ok(!fs.existsSync(path.join(MP, 'pages/custstock')), '1 pages/custstock 目录已删');
const app = JSON.parse(rd('miniprogram/app.json'));
const subs = (app.subpackages || app.subPackages || []).filter(x => x.root === 'pages/unitstock');
ok(JSON.stringify(app).indexOf('custstock') < 0 && subs.length === 1 && subs[0].pages.indexOf('index') >= 0, '2 app.json 无 custstock、unitstock 分包在册');
// 全仓无指向旧页的路径（kind 字符串 'custstock'、from=custstock 不是页面路径，不在此列）
const walk = d => fs.readdirSync(d).flatMap(n => { const p = path.join(d, n); return fs.statSync(p).isDirectory() ? (n === 'node_modules' ? [] : walk(p)) : [p]; });
const hits = walk(MP).concat([path.join(ROOT, 'cloudfunctions/api/index.js')]).filter(f => /\.(js|wxml|json)$/.test(f) && /pages\/custstock/.test(fs.readFileSync(f, 'utf8')));
ok(!hits.length, '3 小程序＋云函数里没有 pages/custstock 字面量' + (hits.length ? '：' + hits.join('、') : ''));
ok(!/unitstock/.test(rd('miniprogram/utils/role.js')) && !/custstock/.test(rd('miniprogram/utils/role.js').replace(/\/\/[^\n]*/g, '')), '4 role.js 不再有 custstock／unitstock 页签元数据（问1184-02 寄存货删后改严，原为落单位寄存货）');
const go = rd('miniprogram/utils/go.js');
ok(!/unitstock/.test(go) && !/custstock\/index/.test(go) && !/guest: \[/.test(go.split('\n').filter(l => /EXTRA_PARENT = /.test(l))[0]), '5 go.js 父页白名单不含单位寄存货、客户一项已去（问1184-02 改严，原为白名单换单位寄存货）');
// §八-13（用户 10-04「1，裁撤」）：客户侧入口全撤；内部岗位入口不动。判据写成函数，下面用变异证它会红
const appS = rd('miniprogram/app.js'), cuW13 = rd('miniprogram/pages/customer/index.wxml'), cuL13 = rd('miniprogram/pages/customer/logic.js'),
  pgS13 = rd('miniprogram/components/pg-spot/index.wxml'), mineW13 = rd('miniprogram/pages/mine/index.wxml'), welS13 = rd('miniprogram/pages/welcome/index.js');
const strip = t => t.replace(/<!--[\s\S]*?-->/g, '');
const chk13 = (o) => ({
  '6a app.js 客户全局闸不放行 unitstock（直接打开被 reLaunch 回现货槽）': /GUEST_SUB = \[/.test(o.app) && !/GUEST_SUB = \[[^\]]*unitstock/.test(o.app) && /allow\.indexOf\(lroute\) < 0 && GUEST_SUB\.indexOf\(lroute\) < 0[^\n]*\n[^\n]*wx\.reLaunch\(\{ url: SLT\.slotOf\('\/' \+ allow\[0\]\) \}\)/.test(o.app),
  '6b 现货页（页与槽内组件）找不到「我的存货」入口': !/goMine|cu-mine|我的存货/.test(strip(o.cu)) && !/goMine|cu-mine|我的存货/.test(strip(o.pg)),
  '6c 现货页逻辑不再取 custStockList、不再有 goMine': !/goMine|custStockList|mineText/.test(o.cuL),
  '6d 内部岗位「我的」里不再有单位寄存货入口（10-14 并进主流程）': !/goUnitStock/.test(o.mine) && !/单位寄存货/.test(o.mine),
  '6e 欢迎页不再有 pages/unitstock 路径（问1184-02 寄存货删后改严；原为客户通知落现货槽、不进单位寄存货）': !/pages\/unitstock/.test(o.wel)
});
const base13 = { app: appS, cu: cuW13, pg: pgS13, cuL: cuL13, mine: mineW13, wel: welS13 };
const r13 = chk13(base13);
Object.keys(r13).forEach(k => ok(r13[k], k));
// 变异：每一条判据各拆一次，必须变红
const muts13 = [
  ['6a', { app: appS.replace("var GUEST_SUB = ['pages/market/index'", "var GUEST_SUB = ['pages/unitstock/index', 'pages/market/index'") }],
  ['6b', { cu: cuW13.replace('<!-- 查型号看余量 -->', '<view bindtap="goMine">我的存货</view>\n<!-- 查型号看余量 -->') }],
  ['6c', { cuL: cuL13 + '\n// goMine() {}' }],
  ['6d', { mine: mineW13 + '<view bindtap="goUnitStock">单位寄存货</view>' }],
  ['6e', { wel: welS13 + "\n// '/pages/unitstock/index'" }]
];
muts13.forEach(([k, patch]) => {
  const before = Object.keys(chk13(base13)).filter(x => x.indexOf(k) === 0)[0];
  ok(before && !chk13(Object.assign({}, base13, patch))[before], '变异 ' + k + '：把客户入口放回去 / 拆掉守卫，断言变红');
});
ok(!/unitstock/.test(rd('miniprogram/utils/todonav.js').replace(/\/\/[^\n]*/g, '')), '7 todonav 待办落点不再有单位寄存货（问1184-02 改严；原为落单位寄存货）');
const det = rd('miniprogram/pages/detail/index.js');
ok(!/pages\/unitstock/.test(det), '8 详情「改了重提」不再去单位寄存货（问1184-02 改严；原为去单位寄存货）');
// 标题
ok(!/单位寄存货/.test(rd('miniprogram/pages/mine/index.wxml')), '9 我的页不再有「单位寄存货」入口（10-14 并进主流程）');
ok(!/单位寄存货|只记数量/.test(rd('miniprogram/pages/unitstock/index.wxml')) && !['detail', 'apply', 'orders', 'owners', 'fixes', 'opening'].some(n => fs.existsSync(path.join(MP, 'pages/unitstock/' + n + '.js'))), '10 unitstock 只剩跳转桩：页内没有「单位寄存货」标题，子页都已删（问1184-02 改严；原为页内标题「单位寄存货」）');
ok(!/class="tgt">客户存货</.test(rd('miniprogram/pages/mine/index.wxml')), '11 我的页没有「客户存货」入口文字');
ok(/goCustStock/.test(rd('miniprogram/pages/mine/index.js')) === false, '12 mine.js 没有指向旧页的 goCustStock');
// 服务端：能力不动、落点换
const sv = rd('cloudfunctions/api/index.js');
ok(/cs: \{ guest: '\/pages\/customer\/index', keeper: '\/pages\/mine\/index'/.test(sv) && /LOCATABLE = \{[^}]*\}/.test(sv) && !/LOCATABLE = \{[^}]*unitstock/.test(sv) && !/LOCATABLE = \{[^}]*custstock/.test(sv), '13 服务端 cs 父页落客户页／我的，LOCATABLE 不含单位寄存货也不含旧客户存货页（问1184-02 改严；原为 cs 落单位寄存货、LOCATABLE 含之）');
ok(/submitCustStock/.test(sv) && /COIL_MAX_T/.test(sv), '14 submitCustStock 与 60 吨闸原样保留（动作仍有别处用）');
// 单位寄存货运行时 :46 不动
const ur = rd('cloudfunctions/api/unitstock_runtime.js').split('\n');
ok(ur.length > 46, '15 unitstock_runtime.js 在（第 46 行不改，由 git diff 为空另证）');
// 预检路由表
ok(!/'\/pages\/custstock\/index'/.test(rd('lab/preflight.py')), '16 preflight 路由集不含旧页');
console.log(bad ? '\n❌ d722 有 ' + bad + ' 处不对' : '\n【d722】✅ 全过');
process.exit(bad ? 1 : 0);
