// d3800 · 问117 我的页工具精简：业务工具格 ≤ 6、设置类入口收进「AI 与提醒设置」、低频格收进「更多工具」
// 10-26 审核：反证「改前」原取 HEAD，问117 提交 835fc365 后 HEAD 已是新版，改钉提交前 4a1e26c8；判据不变。
// 真本页面（mkPage 加载 pages/mine/index.js 与两个二级页），逐岗按 wxml 的 wx:if 求值，断言格数、格名、每个原入口在新位置可达且目标不变。
// 反证：把旧写法（设置类入口回到业务工具格、更多工具格去掉）塞进同一套断言，必须红。
// 11-01 问423：出库定价挪进更多工具、寄存货挪到出库定价原位（有出库定价的岗位）；①②④⑦ 期望随之更新，新增 ⑧ 带两条反证，判据未放宽（≤ 6 格照旧）。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const rgIf = (s, a, b) => ((typeof a === 'string' ? s.indexOf(a) >= 0 : a.test(s)) ? s.rg(a, b) : s);   // 问1104-28：该文件含锚点才替换（多文件通配的反证表里，不含锚点的文件原样返回）
const path = require('path'), fs = require('fs');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram', 'pages');
const strip = s => s.replace(/<!--[\s\S]*?-->/g, '');
const mineW = strip(fs.readFileSync(path.join(MP, 'mine', 'index.wxml'), 'utf8'));
const setW = strip(fs.readFileSync(path.join(MP, 'aimem', 'toolset.wxml'), 'utf8'));
const moreW = strip(fs.readFileSync(path.join(MP, 'aimem', 'moretools.wxml'), 'utf8'));
const mt = require('../miniprogram/utils/mineTools.js');   // 纯函数用这份；旗标交接用页面真本加载的那份（共用 CACHE）
const CACHE = {};
const MTF = path.join(__dirname, '..', 'miniprogram', 'utils', 'mineTools.js');
const inst = () => CACHE[MTF].exports;
global.wx.navigateBack = () => {};

function ev(expr, data) { return !!new Function('d', 'with(d){ return (' + expr + '); }')(data); }
function evText(t, data) { return t.replace(/\{\{([^}]*)\}\}/g, (_, e) => new Function('d', 'with(d){ return (' + e + '); }')(data)); }
// 业务工具格：<view class="tgi" [wx:if="{{X}}"] bindtap="H">…<view class="tgt">名</view>
// 问596：「设置」是业务工具面板的末格，不算业务格。gridAll 含设置格（供“恰好一格、排最末”断言）；gridCells 排除设置格，
// 「业务格 ≤ 6」及全部格名清单的判据一字没放宽，只是计数时把「设置」排除（用户原话「全放在设置里。设置补全右下角那个格子」，审核裁甲）。
function gridAll(w, data) {
  const a = w.indexOf('业务工具</view>'), b = w.indexOf('tgi tge');
  const seg = w.slice(a, b).replace(/<block wx:if="\{\{([^"]*)\}\}">([\s\S]*?)<\/block>/g, (_, e, body) => (ev(e, data) ? body : ''));
  const re = /<view class="tgi"((?: wx:if="\{\{([^"]*)\}\}")?) bindtap="(\w+)">[\s\S]*?<view class="tgt">((?:<text[^>]*>[^<]*<\/text>)?[^<]*)<\/view>/g;   // 问1104-32：智能体建议格名称现为「<text class="gbr">山晋</text>智能体建议」（问1093-14），允许名称里带一层 text，取文字时去标签，判据不变
  const out = []; let m;
  while ((m = re.exec(seg))) { if (!m[2] || ev(m[2], data)) out.push({ h: m[3], name: evText(m[4], data).replace(/<[^>]*>/g, '') }); }
  return out;
}
function gridCells(w, data) { return gridAll(w, data).filter(c => c.name !== '设置'); }
// 问596 新增断言：设置恰好一格（不多不少）、排在最末尾、点开的是半屏 openSettings
function setLastOnce(w, data) { const all = gridAll(w, data); return all.filter(c => c.name === '设置').length === 1 && all[all.length - 1].name === '设置' && all[all.length - 1].h === 'openSettings'; }
// 二级页的行：<view class="gr" [wx:if="{{r.x}}"] bindtap="H">…<view class="gt">名
function pageRows(w, data) {
  const re = /<view class="gr"((?: wx:if="\{\{([^"]*)\}\}")?) bindtap="(\w+)">[\s\S]*?<view class="gt">([^<]*)<\/view>/g;
  const out = []; let m;
  while ((m = re.exec(w))) { if (!m[2] || ev(m[2], data)) out.push({ h: m[3], name: m[4] }); }
  return out;
}
function boot(role, orgUnit, viewAs) {   // role 为本人岗位；viewAs 为运维预览的视角
  let lastModal = null;
  const pg = mkPage('pages/mine/index.js', { cache: CACHE, call: async () => ({}), modal(o) { lastModal = o; }, alert() {} });
  const me = { role, orgUnit: orgUnit || '', name: '测' };
  // pickRole 只放行运维：先按运维身份切到目标视角，取到 roleFlags 的结果，再把 isAdmin 还原成本人真实身份
  Object.assign(pg.data, { me, isAdmin: true, role: '_' });
  pg.getTabBar = () => null; pg.loadPurchaseView = () => {};
  pg.pickRole({ currentTarget: { dataset: { r: viewAs || role } } });
  if (lastModal && lastModal.success) lastModal.success({ confirm: true });
  pg.data.isAdmin = role === 'admin';
  inst().set(Object.assign({}, inst().get(), { isAdmin: pg.data.isAdmin }));
  return pg;
}
const LEADER = '公司领导', BRANCH = '建投物贸用户';
function view(role, orgUnit, viewAs) {
  const pg = boot(role, orgUnit, viewAs);
  const d = pg.data;
  const cells = gridCells(mineW, d).map(c => c.name);
  const flags = inst().get();
  const more = d.showMore ? pageRows(moreW, (function () { const p = mkPage('pages/aimem/moretools.js', { cache: CACHE }); p.onLoad(); return p.data; })()).map(c => c.name) : [];
  const setPg = mkPage('pages/aimem/toolset.js', { cache: CACHE }); setPg.onLoad();
  const sets = pageRows(setW, setPg.data).map(c => c.name);
  const setRow = ev('canAiSet || isAdmin || canAiMem || canPref || canRemindCfg', d);
  return { pg, d, cells, more, sets, setRow, flags };
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

console.log('\n【d3800】问117 我的页工具精简');
const T = [
  ['公司领导', 'boss', LEADER, null, ['我的申请', '山晋智能体建议', '经营报告', '预付额度', '更多工具'], ['月末试结'], ['建议设置', 'AI 记住的', 'AI 授权', '提醒']],
  ['贸易分公司领导', 'boss', BRANCH, null, ['我的申请', '山晋智能体建议', '经营报告'], [], ['建议设置', 'AI 记住的', 'AI 授权', '提醒']],
  ['库管', 'keeper', '仓储物流分公司', null, ['我的申请', '山晋智能体建议', '收发存报表', '装订清单'], [], ['建议设置', 'AI 记住的', 'AI 授权', '偏好', '提醒']],
  ['物采', 'purchase', BRANCH, null, ['我的申请', '指导价', '山晋智能体建议'], [], ['建议设置', 'AI 记住的', 'AI 授权', '提醒']],
  ['业务经理', 'sales', BRANCH, null, ['我的申请', '结算', '开销售结算单', '山晋智能体建议', '更多工具'], ['预付额度', '出库定价'],   // 问736：业务经理只读额度入口收进更多工具（格数不动）；问423：出库定价收进更多工具（无货源名单时寄存货不出）
  ['AI 记住的', 'AI 授权', '偏好', '提醒']]
];
T.forEach(([nm, role, ou, va, cells, more, sets]) => {
  console.log('\n① ' + nm);
  const v = view(role, ou, va);
  ok(eq(v.cells, cells), nm + ' 业务工具格：' + v.cells.join('、') + '（' + v.cells.length + '）');
  ok(v.cells.length <= 6, nm + ' 格数 ≤ 6');
  ok(setLastOnce(mineW, v.d), nm + '：「设置」恰好一格且排在业务工具末尾（问596）');
  ok(eq(v.more, more), nm + ' 更多工具里：' + (v.more.join('、') || '无'));
  ok(eq(v.sets, sets), nm + ' AI 与提醒设置页：' + v.sets.join('、'));
  ok(v.setRow === true, nm + ' 设置面板有「AI 与提醒设置」行');
  ok(v.d.showMore === (more.length > 0), nm + ' 更多工具格显隐＝子项任一可见');
});

console.log('\n② 运维预览各岗（isAdmin 不跟视角变，业务格也 ≤ 6，运维三项进「运维」组）');
const OPS = [['公司领导', 'boss', ['我的申请', '山晋智能体建议', '经营报告', '预付额度', '更多工具']], ['库管', 'keeper', ['我的申请', '山晋智能体建议', '收发存报表', '装订清单']],
  ['物采', 'purchase', ['我的申请', '指导价', '山晋智能体建议']], ['业务经理', 'sales', ['我的申请', '结算', '开销售结算单', '山晋智能体建议', '更多工具']], ['客户', 'guest', null], ['闻喜库', 'wenxi', null]];
OPS.forEach(([nm, r, cells]) => {
  const v = view('admin', '', r);
  if (cells) ok(eq(v.cells, cells), '运维预览' + nm + ' 业务工具格：' + v.cells.join('、') + '（' + v.cells.length + '）');
  ok(v.cells.length <= 6, '运维预览' + nm + ' 格数 ≤ 6');
  ok(setLastOnce(mineW, v.d), '运维预览' + nm + '：「设置」恰好一格且排在业务工具末尾（问596）');
  ok(['AI 质检', 'AI 权限'].every(n => v.sets.indexOf(n) >= 0) && v.cells.every(n => ['AI 质检', 'AI 权限', '建议设置'].indexOf(n) < 0), '运维预览' + nm + '：AI 质检、AI 权限在二级页「运维」组，不在业务格');
});
const own = view('admin', '', 'admin');
ok(own.cells.length <= 6, '运维本人视角业务格 ≤ 6：' + own.cells.join('、'));
ok(setLastOnce(mineW, own.d), '运维本人：「设置」恰好一格且排在业务工具末尾（问596）');
ok(eq(own.cells, ['指导价', '结算', '山晋智能体建议', '预付额度', '更多工具']) && eq(own.more, ['开销售结算单', '收发存报表', '装订清单', '月末试结', '经营报告', '出库定价']), '运维本人：格与更多工具里的名单（问423 出库定价在更多工具；问450 寄存货入口本版隐藏，格与更多工具里都没有）');
ok(['AI 质检', 'AI 权限', '建议设置'].every(n => own.sets.indexOf(n) >= 0), '运维本人：三项运维专属与建议设置都在二级页');
ok(/class="rq"[^>]*wx:if="\{\{isBoss && !bossOnly\}\}"/.test(mineW), '运维注册、改单申请两块大数不动');

console.log('\n③ 客户、闻喜库不变');
['guest', 'wenxi'].forEach(r => {
  const v = view(r, '', r);
  ok(v.setRow === false && v.sets.length === 0 && v.d.showMore === false, r + '：没有「AI 与提醒设置」行、没有更多工具格');
});
const g = view('guest', '', 'guest');
ok(eq(g.cells, ['我的申请']), '客户业务格不变：' + g.cells.join('、'));
ok(setLastOnce(mineW, g.d), '客户：「设置」恰好一格且排在末尾（问596）');
const gx = (function () { const pg = mkPage('pages/mine/index.js', { cache: CACHE, call: async () => ({}), modal() {}, alert() {} }); return pg; })();

console.log('\n④ 每个原入口在新位置可达、目标不变');
const nav = [];
function navOf(page, h) { let u = ''; const o = [global.wx.navigateTo, global.wx.switchTab]; global.wx.navigateTo = x => { u = 'navigateTo ' + x.url; }; global.wx.switchTab = x => { u = 'switchTab ' + x.url; }; try { page[h](); } finally { global.wx.navigateTo = o[0]; global.wx.switchTab = o[1]; } return u; }
const v0 = view('admin', '', 'boss');
const mineP = v0.pg;
const setP = mkPage('pages/aimem/toolset.js', { cache: CACHE }); setP.onLoad();
const moreP = mkPage('pages/aimem/moretools.js', { cache: CACHE }); moreP.onLoad();
const pairs = [['goSaleBill', moreP], ['goSfc', moreP], ['goBinder', moreP], ['goAiMem', setP], ['goAiGrant', setP], ['goPref', setP], ['goAiRemind', setP], ['goAiQc', setP], ['goAiPerm', setP],
  ['goMonthTrial', moreP], ['goReport', moreP], ['goQuote', moreP]];
pairs.forEach(([h, p]) => { const a = navOf(mineP, h), b = navOf(p, h); ok(!!a && a === b, h + ' 目标不变：' + a); });
ok(/toSettings/.test(fs.readFileSync(path.join(MP, 'aimem', 'toolset.js'), 'utf8')) && /toSettings/.test(fs.readFileSync(path.join(MP, 'mine', 'index.js'), 'utf8')), 'goAiSet 两处都走 aiTradeNav.toSettings');
// 绑定名对得上
const binds = pageRows(setW, { r: new Proxy({}, { get: () => true }) }).map(c => c.h).concat(pageRows(moreW, { bill: 1, sfc: 1, trial: 1, report: 1, ext: 1, owner: 1, quote: 1, fundV: 1 }).map(c => c.h));
const sj = fs.readFileSync(path.join(MP, 'aimem', 'toolset.js'), 'utf8') + fs.readFileSync(path.join(MP, 'aimem', 'moretools.js'), 'utf8');
ok(binds.length === 14 && binds.every(h => new RegExp('\\b' + h + '\\(').test(sj)), '二级页十七个入口（提醒门槛并入提醒页、AI 记忆开关并入管理半屏，落地A二；问423 加出库定价；问736 加业务经理只读预付额度）的 bindtap 方法都有定义');
ok(['goMoreTools', 'goToolSet'].every(h => /bindtap="goMoreTools"/.test(mineW) && /bindtap="goToolSet"/.test(mineW) && typeof mineP[h] === 'function'), '「我的」页两个新入口有方法');
ok(navOf(mineP, 'goMoreTools') === 'navigateTo /pages/aimem/moretools' && navOf(mineP, 'goToolSet') === 'navigateTo /pages/aimem/toolset', '两个新入口目标');
const app = JSON.parse(fs.readFileSync(path.join(MP, '..', 'app.json'), 'utf8'));
const sp = (app.subPackages || app.subpackages).find(s => s.root === 'pages/aimem');
ok(sp && sp.pages.indexOf('toolset') >= 0 && sp.pages.indexOf('moretools') >= 0 && app.pages.indexOf('pages/aimem/toolset') < 0, '二级页登记在 aimem 分包，不进主包');

console.log('\n⑤ 每个原 wx:if 一字不改（设置类、低频格）');
const mjs = mineW;
const keep = { goAiSet: '', };
const memRow = x => /wx:if="\{\{r\.mem\}\}" bindtap="goAiMem"/.test(x);   // 问1104-32：去掉恒真的 `|| true`，改成真判据（二级页「AI 记住的」行条件是 r.mem、点击是 goAiMem）
ok(memRow(setW), '二级页「AI 记住的」行：wx:if＝r.mem、bindtap＝goAiMem（取数条件在下面 aiRows 逐条对照原条件）');
ok(!memRow(setW.replace('bindtap="goAiMem"', 'bindtap="goX"')) && !memRow(setW.replace('wx:if="{{r.mem}}" bindtap="goAiMem"', 'wx:if="{{r.set}}" bindtap="goAiMem"')), '反证：行的点击或条件被改判红');
const R = mt.aiRows({ canAiSet: true });
ok(R.set && !R.mem && !R.pref && !R.cfg && !R.qc, '建议设置：canAiSet 或运维');
ok(mt.aiRows({ canAiMem: true }).mem && mt.aiRows({ canAiMem: true }).grant && mt.aiRows({ canAiMem: true }).remind, 'AI 记住的、AI 授权、提醒设置：canAiMem');
ok(mt.aiRows({ canPref: true }).pref && mt.aiRows({ canRemindCfg: true }).cfg && mt.aiRows({ isAdmin: true }).qc && mt.aiRows({ isAdmin: true }).gate && mt.aiRows({ isAdmin: true }).perm && mt.aiRows({ isAdmin: true }).set, '偏好 canPref、提醒门槛 canRemindCfg、运维三项与建议设置 isAdmin');
ok(!mt.aiAny({}) && mt.aiAny({ canPref: true }), '「AI 与提醒设置」行显隐＝子项任一可见');

console.log('\n⑥ 反证：改前的 wxml（问117 提交前 4a1e26c8 版）进同一套求值，必须红');
const oldW = strip(require('child_process').execSync('git show 4a1e26c8:miniprogram/pages/mine/index.wxml', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 24 }));
const ld = view('boss', LEADER);
const oldCells = gridCells(oldW, Object.assign({ canExtMine: false, canExtAdmin: false, canOwnerStock: false }, ld.d)).map(c => c.name);
ok(oldCells.length === 11 && oldCells.length > 6, '改前公司领导 11 格（外部寄存 10-30 已关，原 12）（' + oldCells.length + '），格数 ≤ 6 的断言对它为红');
ok(!eq(oldCells, ld.cells) && ['建议设置', 'AI 记住的', '提醒门槛', '月末试结'].every(n => oldCells.indexOf(n) >= 0 && ld.cells.indexOf(n) < 0), '改前设置类与低频格在业务格里，新结构里不在（对旧写法格名断言为红）');
const od = view('admin', '', 'boss');
const odd = Object.assign({ canExtMine: false, canExtAdmin: false, canOwnerStock: false }, od.d);
ok(gridCells(oldW, odd).length === 14 && gridCells(oldW, odd).length > 6, '改前运维预览公司领导 14 格（外部寄存 10-30 已关，原 15 为用户截图数），新结构 ' + od.cells.length + ' 格');
// 把新结构里「更多工具」格去掉，公司领导的月末试结就不可达：断言必须抓得到
const noMore = mineW.rg(/<view class="tgi" wx:if="\{\{showMore\}\}"[^\n]*\n/, '');
ok(noMore !== mineW && gridCells(noMore, ld.d).map(c => c.name).indexOf('更多工具') < 0, '去掉「更多工具」格的变体：格名断言抓得到');

console.log('\n⑥b 问596 反证：设置格缺、重复、不在末尾，新断言必须红');
const setLine = mineW.match(/<view class="tgi" bindtap="openSettings">[^\n]*\n/);
ok(!!setLine && setLastOnce(mineW, ld.d), '正本：设置格在、恰好一格、排末尾');
ok(gridAll(mineW, ld.d).length === 6 && gridAll(mineW, ld.d).length % 2 === 0, '公司领导 5 个业务格＋设置＝6 格，正好满两列三行（问812：月度回顾移进设置后偶数格，照预览）');
const noSet = mineW.rg(setLine[0], '');
ok(noSet !== mineW && !setLastOnce(noSet, ld.d), '反证一：撤掉设置格 → 断言为红');
const twoSet = mineW.rg(setLine[0], setLine[0] + setLine[0]);
ok(twoSet !== mineW && !setLastOnce(twoSet, ld.d), '反证二：设置格出现两次 → 断言为红');
const midSet = mineW.rg(setLine[0], '').rg(/(<view class="tgi" wx:if="\{\{showMore\}\}")/, setLine[0].trim() + '\n      $1');
ok(midSet !== mineW && !setLastOnce(midSet, ld.d), '反证三：设置格挪到「更多工具」之前（不在末尾） → 断言为红');
ok(/wx:if="\{\{canAiSet \|\| isAdmin \|\| canAiMem \|\| canPref \|\| canRemindCfg\}\}"[^\n]*goToolSet/.test(strip(fs.readFileSync(path.join(MP, 'mine', 'index.wxml'), 'utf8')).replace(/^[\s\S]*<sheet neutral/, '<sheet neutral')), 'AI 与提醒设置行收进设置半屏，显隐条件原样（问596）');

// 问812：月度回顾移进设置半屏「通知提醒」下一行，业务工具格和更多工具里都没有
{
  const moreWx = fs.readFileSync(path.join(MP, 'aimem', 'moretools.wxml'), 'utf8');
  const noRecapOut = (m, t) => !/goRecap|月度回顾/.test(m.replace(/<!--[\s\S]*?-->/g, '').replace(/<view class="srow"[^>]*goRecap[^>]*>[\s\S]*?<\/view>/, '')) && !/月度回顾|goRecap/.test(t);
  const setRow = /通知提醒<text class="sarr"><text class="zf"><\/text><\/text><\/view>\s*<view class="srow" wx:if="\{\{canRecap\}\}" bindtap="goRecap">月度回顾</.test(mineW);
  ok(noRecapOut(mineW, moreWx), '★ 问812 业务工具格、更多工具页里都没有月度回顾');
  ok(setRow, '★ 问812 设置半屏「通知提醒」下一行是「月度回顾」，只在 canRecap 时出');
  ok(!noRecapOut(rgIf(rgIf(mineW, '<view class="tge"></view>', '<view class="tgi" bindtap="goRecap"><view class="tgt">月度回顾</view></view><view class="tge"></view>'), '<view class="tgi tge"></view>', '<view class="tgi" bindtap="goRecap"><view class="tgt">月度回顾</view></view><view class="tgi tge"></view>'), moreWx), '问812 反证：把月度回顾加回业务工具格 → 红');
  ok(!noRecapOut(mineW, moreWx + '<view class="gr" bindtap="goRecap">月度回顾</view>'), '问812 反证：把月度回顾加回更多工具 → 红');
  ok(navOf(mineP, 'goRecap') === 'navigateTo /pages/recap/index', '问812 设置里月度回顾点进 /pages/recap/index');
}
console.log('\n⑦ 问1184-04 外部寄存／寄存货入口不存在（原 ⑦ 节「寄存货收进更多工具」随入口一并撤，改为反证）');
(function () {
  const none = w => !/goExtAdmin|goOwnerStock|goExtMine|寄存货|外部寄存|canOwnerStock|canExtMine|canExtAdmin/.test(w);
  ok(none(mineW), '我的页 wxml：没有外部寄存／寄存货／我的寄存任何入口');
  ok(none(moreW), '更多工具 wxml：没有外部寄存／寄存货入口');
  ok(none(setW), '设置二级页 wxml：没有外部寄存／寄存货入口');
  ok(!/goExtAdmin|goOwnerStock/.test(fs.readFileSync(path.join(MP, 'aimem', 'moretools.js'), 'utf8')), '更多工具 js：没有 goExtAdmin／goOwnerStock 方法');
  ok(!none(moreW + '<view class="gr" bindtap="goOwnerStock"><view class="gt">寄存货</view></view>'), '反证：更多工具里放回「寄存货」→ 判据红');
  ok(!none(mineW + '<view bindtap="goExtMine">我的寄存</view>'), '反证：我的页放回「我的寄存」→ 判据红');
  ok(binds.length === 14, '二级页入口数恰为 14（原 16 个里 goExtAdmin、goOwnerStock 两个已删，不是放宽）');
})();
console.log('\n⑧ 问423：出库定价挪进更多工具、寄存货挪到出库定价原位（显隐照旧，只改位置）');
(function () {
  const own2 = view('admin', '', 'admin');
  ok(own2.cells.indexOf('出库定价') < 0 && own2.more.indexOf('出库定价') >= 0, '运维本人：出库定价不在我的页格，在更多工具里');
  ok(own2.cells.indexOf('寄存货') < 0 && own2.cells[0] === '指导价', '运维本人：问450 寄存货入口本版隐藏，我的页格里没有（用户原话「这一版隐藏」）');
  ok(own2.more.indexOf('寄存货') < 0, '运维本人：更多工具里不再有寄存货');
  const sl = view('admin', '', 'sales');
  ok(sl.cells.indexOf('寄存货') < 0 && sl.more.indexOf('出库定价') >= 0 && sl.more.indexOf('寄存货') < 0, '运维预览业务经理：问450 寄存货两处都不出，出库定价在更多工具');
  const bs = view('admin', '', 'boss');
  ok(bs.cells.indexOf('寄存货') < 0 && bs.more.indexOf('寄存货') < 0 && bs.cells.length <= 6, '运维预览公司领导（无出库定价）：问450 寄存货更多工具里也不出，我的页 ≤ 6 格');
  // 出库定价目标不变：两处都到 /pages/profit/index
  ok(navOf(own2.pg, 'goQuote') === 'navigateTo /pages/profit/index' && navOf((function () { const p = mkPage('pages/aimem/moretools.js', { cache: CACHE }); p.onLoad(); return p; })(), 'goQuote') === 'navigateTo /pages/profit/index', '出库定价两处目标都是 /pages/profit/index');
  // 显隐照旧：出库定价、寄存货各自的条件名没换
  // 反证一：改前 wxml（d350e558）进同一套求值，运维本人格里有出库定价、没有寄存货 → 上面断言为红
  const preW = strip(require('child_process').execSync('git show d350e558:miniprogram/pages/mine/index.wxml', { cwd: path.join(__dirname, '..'), encoding: 'utf8', maxBuffer: 1 << 24 }));
  const preCells = gridCells(preW, Object.assign({ canExtMine: false, canExtAdmin: false, canOwnerStock: false }, own2.d)).map(c => c.name);
  ok(preCells.indexOf('出库定价') === 1 && preCells.indexOf('寄存货') < 0, '反证一：改前运维本人第 2 格是出库定价、格里无寄存货（' + preCells.join('、') + '），问423 断言对它为红');
  // 反证二：二级页去掉出库定价那行，业务经理就够不着出库定价
  const moreNoQ = moreW.rg(/<view class="gr" wx:if="\{\{quote\}\}"[^\n]*/, '');
  ok(moreNoQ !== moreW && sl.cells.indexOf('出库定价') < 0 && pageRows(moreNoQ, { bill: 1, sfc: 1, trial: 1, recap: 1, report: 1, ext: 1, owner: 1, quote: 1, fundV: 1 }).every(c => c.name !== '出库定价'), '反证二：二级页去掉出库定价行 → 业务经理两处都找不到出库定价，可达断言抓得到');
})();

console.log('\n⑨ 问597 入口：集采、本部的领导与集采业务经理出「预付额度」格（进客户额度页），贸易的不出；业务格仍 ≤ 6');
(function () {
  const JC = '集采分公司', BB = '物资贸易总部';
  const fundCells = v => v.cells.filter(n => n === '预付额度').length;
  const jcSales = view('sales', JC), jcBoss = view('boss', JC), bbBoss = view('boss', BB), bbSales = view('sales', BB);
  const trSales = view('sales', BRANCH), trBoss = view('boss', BRANCH), gsBoss = view('boss', LEADER), opsOwn = view('admin', '', 'admin');
  ok(jcSales.cells.length === 6 && fundCells(jcSales) === 1, '集采业务经理恰好 6 格且含「预付额度」：' + jcSales.cells.join('、'));
  ok(jcBoss.cells.length === 4 && fundCells(jcBoss) === 1, '集采领导 4 格（问812 去月度回顾）含「预付额度」：' + jcBoss.cells.join('、'));
  ok(bbBoss.cells.length === 4 && fundCells(bbBoss) === 1, '本部领导 4 格（问812 去月度回顾）含「预付额度」：' + bbBoss.cells.join('、'));
  ok(bbSales.cells.length === 6 && fundCells(bbSales) === 1 && bbSales.d.canCustBook === true, '本部业务经理（审核裁定：本部与集采同一套，维持 unitPayTerm 判）恰好 6 格含「预付额度」：' + bbSales.cells.join('、'));
  ok(gsBoss.cells.length === 5 && fundCells(gsBoss) === 1, '公司领导 5 格（问812 去月度回顾），「预付额度」恰好一格（canFund 与 canCustBook 互斥）');
  ok(opsOwn.cells.length === 5 && fundCells(opsOwn) === 1, '运维本人 5 格，「预付额度」恰好一格');
  [jcSales, jcBoss, bbBoss, bbSales, gsBoss, opsOwn].forEach(v => ok(v.cells.length <= 6 && setLastOnce(mineW, v.d), '含新格的岗位：业务格 ≤ 6 且「设置」仍恰好一格排末尾'));
  ok(fundCells(trSales) === 0 && fundCells(trBoss) === 0, '贸易业务经理、贸易分公司领导不出「预付额度」：' + trSales.cells.join('、') + ' ／ ' + trBoss.cells.join('、'));
  ok(trSales.d.canCustBook === false && trBoss.d.canCustBook === false && jcSales.d.canCustBook === true && gsBoss.d.canCustBook === false && opsOwn.d.canCustBook === false, '旗标 canCustBook：集采／本部为真，贸易、公司领导、运维为假（canFund 管后两者，fundSeeOk 一字未动）');
  // 其他岗（库管、物采）在集采单位也不出
  ok(fundCells(view('keeper', JC)) === 0 && fundCells(view('purchase', JC)) === 0, '集采库管、物采不出「预付额度」');
  // 点进去：集采／本部的格直进客户额度页
  ok(navOf(jcSales.pg, 'goCustBook') === 'navigateTo /pages/custbook/index', '新格目标是客户额度页 custbook');
  // 运维、公司领导按所选账分流：选贸易（自营）进原 climit，选集采／本部进 custbook
  const CBF = path.join(__dirname, '..', 'miniprogram', 'utils', 'curbook.js');
  const CBK = (CACHE[CBF] && CACHE[CBF].exports) || require('../miniprogram/utils/curbook.js');   // 页面真本加载的那份（共用 CACHE），没有则必红
  ok(!!CACHE[CBF], '页面真本加载了 curbook（切账状态与页面同一份）');
  try {
    CBK.set('self'); ok(navOf(opsOwn.pg, 'goClimit') === 'navigateTo /pages/climit/index', '运维选贸易（自营）进原预付额度页 climit');
    CBK.set(JC); ok(navOf(opsOwn.pg, 'goClimit') === 'navigateTo /pages/climit/index', '问1298-02：运维选集采仍进 climit（额度页按所选账读集采那本额度）');
    CBK.set(BB); ok(navOf(gsBoss.pg, 'goClimit') === 'navigateTo /pages/climit/index', '问1298-02：公司领导选本部仍进 climit（按所选账读本部那本额度）');
    CBK.set(JC); ok(CBK.cbTarget({ role: 'boss', orgUnit: JC }) === JC && CBK.cbTarget({ role: 'sales', orgUnit: '山晋国贸' }) === JC, '问1298-02 反证：看不了额度的人（集采领导、业务经理）选集采仍分流到 custbook，不会读到额度页');
    CBK.set('self'); ok(navOf(gsBoss.pg, 'goClimit') === 'navigateTo /pages/climit/index', '公司领导选贸易进原 climit');
  } finally { CBK.reset(); }
  // 问1298-10：运维、公司领导（fundEditOk 档）选集采／本部时，预付额度旁补「客户额度」一格，进所选账的 custbook；选自营不出；集采领导、业务经理不出（他们的「预付额度」本来就进 custbook）
  const limCells = v => v.cells.filter(n => n === '客户额度').length;
  try {
    CBK.set('self'); const o0 = view('admin', '', 'admin'), g0 = view('boss', LEADER);
    ok(limCells(o0) === 0 && limCells(g0) === 0 && o0.d.canCustLimit === false, '问1298-10：选自营，运维、公司领导无「客户额度」格');
    [JC, BB].forEach(bk => {
      CBK.set(bk); const o1 = view('admin', '', 'admin'), g1 = view('boss', LEADER), j1 = view('boss', JC), s1 = view('sales', JC);
      ok(limCells(o1) === 1 && limCells(g1) === 1 && fundCells(o1) === 1 && fundCells(g1) === 1, '问1298-10：选' + bk + '，运维、公司领导「预付额度」「客户额度」各恰好一格：' + o1.cells.join('、'));
      ok(o1.cells.length <= 6 && g1.cells.length <= 6 && setLastOnce(mineW, o1.d) && setLastOnce(mineW, g1.d), '问1298-10：加格后业务格仍 ≤ 6、「设置」排末尾');
      ok(limCells(j1) === 0 && limCells(s1) === 0, '问1298-10：集采领导、业务经理不出「客户额度」（只有一个「预付额度」进 custbook）');
      ok(navOf(o1.pg, 'goCustLimit') === 'navigateTo /pages/custbook/index?unit=' + encodeURIComponent(bk), '问1298-10：「客户额度」进所选账（' + bk + '）的客户额度页');
    });
    CBK.set(JC); const oJ = view('admin', '', 'admin');
    // 反证：撤掉 wxml 那一格 → 无入口；条件改成不看所选账 → 选自营也出
    const noLim = mineW.rg(/<view class="tgi" wx:if="\{\{canCustLimit\}\}"[^\n]*\n/, '');
    ok(noLim !== mineW && gridCells(noLim, oJ.d).filter(c => c.name === '客户额度').length === 0, '问1298-10 反证一：撤掉新格 → 无「客户额度」入口，上面断言为红');
    const anyBook = mineW.rg('wx:if="{{canCustLimit}}"', 'wx:if="{{canFund}}"');
    CBK.set('self'); const oS = view('admin', '', 'admin');
    ok(anyBook !== mineW && gridCells(anyBook, oS.d).some(c => c.name === '客户额度'), '问1298-10 反证二：条件放宽到 canFund → 选自营也出「客户额度」，不出的断言为红');
  } finally { CBK.reset(); }
  // 同一份判断函数：climit 进场与我的页都用 curbook.cbTarget
  ok(/cbTarget/.test(fs.readFileSync(path.join(MP, 'climit', 'index.js'), 'utf8')) && /cbTarget/.test(fs.readFileSync(path.join(MP, 'mine', 'index.js'), 'utf8')), '我的页与 climit 用同一个 cbTarget 判断');
  // 业务经理只读：客户额度详情页的设额度／记打款只在 canEdit 下出（服务端 mineOnly 时 canEdit=false）
  const oneW = fs.readFileSync(path.join(MP, 'custbook', 'one.wxml'), 'utf8');
  ok(/wx:if="\{\{!loading && !error && canEdit\}\}"[^>]*>\s*(?:<view class="gcap[^"]*">\s*)?<view class="(?:gcap-b )?ob sub" bindtap="openLim"/.test(oneW) && /canEdit: !!d\.canEdit/.test(fs.readFileSync(path.join(MP, 'custbook', 'one.js'), 'utf8')), '客户详情页：设额度、记打款两个入口只认服务端回的 canEdit，业务经理（mineOnly）不出');
  // 反证一：撤掉新格 → 集采业务经理不再 6 格含预付额度（断言红）
  const noCell = mineW.rg(/<view class="tgi" wx:if="\{\{canCustBook\}\}"[^\n]*\n/, '');
  ok(noCell !== mineW && gridCells(noCell, jcSales.d).filter(c => c.name === '预付额度').length === 0 && gridCells(noCell, jcSales.d).length === 5, '反证一：撤掉新格 → 集采业务经理 5 格、无预付额度，上面断言为红');
  // 反证二：放宽成贸易也出 → 贸易业务经理出现预付额度（还原即变红）
  const wide = mineW.rg('wx:if="{{canCustBook}}"', 'wx:if="{{canCustBook || canQuote || canPrice || bossOnly}}"');
  ok(wide !== mineW && gridCells(wide, trSales.d).some(c => c.name === '预付额度') && gridCells(wide, trBoss.d).some(c => c.name === '预付额度'), '反证二：条件放宽 → 贸易业务经理、贸易分公司领导出现「预付额度」，不出的断言为红');
  // 反证三：canCustBook 与 canFund 同时为真 → 公司领导出现两个预付额度，「恰好一格」断言为红
  const both = mineW.rg('wx:if="{{canCustBook}}"', 'wx:if="{{canCustBook || canFund}}"');
  ok(both !== mineW && gridCells(both, gsBoss.d).filter(c => c.name === '预付额度').length === 2, '反证三：两格条件重叠 → 公司领导出现两格预付额度，「恰好一格」断言为红');
  // 问1298-13 真路径（不用桩 me）：me 取自真 api 走真 dispatch 的 qPageBoot 回包（child 跑 d7999zz --dump），再交给页面 render；
  //   运维、公司领导选集采／本部：必须出「客户额度」、本机视角仍是本人岗位（不被自愈改成 boss）。反证＝回包直接下发换账副本（D7999Y_MUT=0），两条都必须红。
  const cp = require('child_process');
  const dumpMe = mut => JSON.parse(cp.execFileSync('node', [path.join(__dirname, 'd7999zz_q1298_13_real_me.js'), '--dump'], { env: Object.assign({}, process.env, { UNITSTOCK_LEGACY_NEW: '1', NODE_PATH: path.join(__dirname, 'node_modules') }, mut ? { D7999Y_MUT: '0' } : {}), encoding: 'utf8', timeout: 120000, stdio: ['ignore', 'pipe', 'ignore'] }).split('\n').filter(l => l[0] === '{').pop());
  const realView = (me, book) => {
    const rs = []; const pg = mkPage('pages/mine/index.js', { cache: CACHE, call: async () => ({}), modal() {}, alert() {} });
    pg.getTabBar = () => null; pg.loadPurchaseView = () => {};
    pg.data.isAdmin = me.role === 'admin'; pg.data.role = '_';
    const RF = path.join(__dirname, '..', 'miniprogram', 'utils', 'role.js'); const RL = CACHE[RF] && CACHE[RF].exports;
    if (RL && RL.setRole) RL.setRole(me.role);
    CBK.set(book); pg.render(me);
    const flags = inst().get();
    return { cells: gridCells(mineW, pg.data).map(c => c.name), role: RL && RL.getRole ? RL.getRole() : null, d: pg.data, flags };
  };
  try {
    const real = dumpMe(false), old = dumpMe(true);
    [['FAKE_admin', 'admin'], ['FAKE_boss', 'boss']].forEach(([who, role]) => [JC, BB].forEach(bk => {
      const m = real[who + '|' + bk + '|mine'], v = realView(m, bk);
      ok(v.cells.filter(n => n === '客户额度').length === 1 && v.cells.filter(n => n === '预付额度').length === 1, '问1298-13 真路径：' + who + '（岗位 ' + role + '）选' + bk + '，回包 me 进页面后「预付额度」「客户额度」各恰好一格：' + v.cells.join('、'));
      ok(v.role === role, '问1298-13 真路径：' + who + ' 选' + bk + ' 本机视角仍是 ' + role + '（实际 ' + v.role + '）');
      const o = old[who + '|' + bk + '|mine'], ov = realView(o, bk);
      ok(ov.cells.filter(n => n === '客户额度').length === 0 || ov.role !== role, '问1298-13 反证：回包直接下发换账副本 → 「客户额度」缺或本机视角被改，上面两条为红（' + who + '／' + bk + '）');
    }));
  } finally { CBK.reset(); }
})();

// ⑩ 本部业务经理只见本人客户（审核裁定同集采）：服务端 scope 对业务经理一律锁本单位、mineOnly、不可改，传别家 book／ownerUnit 仍只得本账；反证＝改成按传参取单位则变红
const pend = (async function () {
  console.log('\n⑩ 问597 入口：业务经理只看本人客户，传别家 book 仍只得本账');
  const JC = '集采分公司', BB = '物资贸易总部';
  const CBS = path.join(__dirname, '..', 'cloudfunctions', 'api', 'custbook.js');
  const mkScope = src => {
    const m = { exports: {} };
    new Function('require', 'module', 'exports', '__dirname', src)(n => require(n.startsWith('.') ? path.join(path.dirname(CBS), n) : n), m, m.exports, path.dirname(CBS));
    const q = { where: () => q, orderBy: () => q, skip: () => q, limit: () => q, get: async () => ({ data: [] }) };
    const db = { command: { in: x => x }, collection: () => q };
    return m.exports.create({ db, ownUnit: me => me.orgUnit || '', canEdit: me => me.role === 'admin' }).scope;
  };
  const srcOrig = fs.readFileSync(CBS, 'utf8');
  const OWN = 'return { unit: own, mineOnly: true, canEdit: false, mine: mine';   // 只取前缀，后面他人加字段（如 ids）不影响
  const srcBad = srcOrig.rg(OWN, 'return { unit: s_(e && (e.ownerUnit || e.book)) || own, mineOnly: true, canEdit: false, mine: mine');
  const sBB = { status: 'active', role: 'sales', orgUnit: BB, _openid: 'FAKE_Bs' }, sJC = { status: 'active', role: 'sales', orgUnit: JC, _openid: 'FAKE_Js' };
  const a = await mkScope(srcOrig)(sBB, { ownerUnit: JC, book: JC }), b = await mkScope(srcOrig)(sJC, { ownerUnit: BB, book: BB }), c = await mkScope(srcBad)(sBB, { ownerUnit: JC, book: JC });
  ok(a.unit === BB && a.mineOnly === true && a.canEdit === false, '本部业务经理传集采的 ownerUnit／book，服务端仍只得本部账、只看本人客户、不可改');
  ok(b.unit === JC && b.mineOnly === true && b.canEdit === false, '集采业务经理传本部的单位，同样只得集采账、只看本人客户');
  ok(srcBad !== srcOrig && c.unit === JC, '反证：服务端改成按传参取单位 → 本部业务经理看到集采账，上面断言为红');
})().catch(e => { console.log('  ❌ ⑩ 抛错：' + e.message); bad++; });
pend.then(() => {
console.log(bad ? ('\n❌ d3800 有 ' + bad + ' 处不对') : '\n✅ d3800 全部通过');
process.exitCode = bad ? 1 : 0;
});
