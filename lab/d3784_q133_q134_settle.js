// -*- coding: utf-8 -*-
// d3784 问133＋问134 结算页（定稿 docs/设计/问133-134-138-20261025/Q133、Q134）
//   问133：「入库」「导入建龙发货表」合成一行「导入建龙发货表」；物采、运维一律直达 /pages/import/index（09-28 定结算页不再跳入库工具页，d269 G-1）
//   问134：合计卡 6 处数字（合计、未结算、已结算、车数、吨数、缺指导价条）都有绑定、点开各自半屏；半屏顶数格与卡上同源；吨 3 位、元 2 位加千分位
// 反证：suite 吃一套源码文本，对它改坏（内存里改，不动仓库文件）后对应断言必须变红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..'), MP = path.join(ROOT, 'miniprogram'), SD = path.join(MP, 'utils');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
global.wx = global.wx || { getStorageSync() { return ''; }, setStorageSync() {}, cloud: {} };
global.getApp = global.getApp || (() => ({ globalData: {} }));
const REAL = { ps: rd('utils/settlePresheet.js'), en: rd('utils/settleEntry.js'), js: rd('pages/settle/index.js'), wxml: rd('pages/settle/index.wxml'), wxss: rd('pages/settle/index.wxss'),
  mirrorWxml: rd('pages/add-tool/pg-settle/index.wxml') };

function loadMod(code, name) { const f = path.join(SD, name); const m = new Module(f); m.filename = f; m.paths = Module._nodeModulePaths(SD); m._compile(code, f); return m.exports; }
const stub = new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : stub), apply: () => stub });
function loadPage(S, keeper) {
  let page = null; const gone = [];
  const PS = loadMod(S.ps, 'presheet.js'), EN = loadMod(S.en, 'entry.js');
  const req = n => {
    if (n === '../../utils/settlePresheet.js') return PS;
    if (n === '../../utils/settleEntry.js') return EN;
    if (n === '../../utils/role.js') return { isPurchase: () => true, isSales: () => false, isKeeper: () => !!keeper, todoArg: () => ({}) };
    if (n === '../../utils/go.js') return { go: (a, u) => gone.push(u) };
    if (n === '../../utils/price.js') return Object.assign({}, require(path.join(MP, 'utils/price.js')));
    return stub;
  };
  new Function('require', 'Page', 'module', 'exports', 'getApp', 'wx', S.js)(req, o => { page = o; }, { exports: {} }, {}, global.getApp, global.wx);
  const p = Object.assign({}, page);
  p.data = JSON.parse(JSON.stringify(page.data));
  p.setData = function (o) { Object.assign(this.data, o); };
  p.gone = gone;
  p.selectComponent = () => null;   // 2026-10-26 问134：合计卡半屏开关会藏/还页签条（_tabHide 走 selectComponent），桩补一个；不影响任何判定
  return p;
}

// 示意数：两天、三个规格、已结算／未结算混合、一单两车、两行缺价（盘螺 8 无价）
const PRICES = [{ diameter: 25, category: '螺纹钢', date: '2026-10-20', mill: 4013, spread: 103 }, { diameter: 18, category: '螺纹钢', date: '2026-10-20', mill: 4063, spread: 103 }];
const ORDERS = [
  { code: 'RK-1', date: '2026-10-22', truck: '晋A12345', items: [{ spec: 'Φ25', weight: 28.3141, settled: true, costPrice: 3910, truck: '晋A12345' }] },
  { code: 'RK-2', date: '2026-10-23', truck: '晋A12345 等 2 车', items: [{ spec: 'Φ25', weight: 20.5, truck: '晋A12345' }, { spec: 'Φ18', weight: 12.25, truck: '晋B67890' }] },
  { code: 'RK-3', date: '2026-10-23', truck: '晋D00001', items: [{ spec: '盘螺Φ8', weight: 30.999, truck: '晋D00001' }, { spec: 'Φ18', weight: 0, truck: '晋D00001' }] },
  { code: 'RK-4', date: '2026-10-24', truck: '', items: [{ spec: 'Φ18', weight: 33.0391 }] }
];
const money2 = n => String(Math.round(Number(n || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const num = s => Number(String(s).replace(/,/g, ''));
const has2 = s => /^-?\d{1,3}(,\d{3})*\.\d{2}$|^-?\d+\.\d{2}$/.test(s), has3 = s => /^-?\d+\.\d{3}$/.test(s);

function suite(S) {
  const r = {};
  const pg = loadPage(S, false);
  pg.buildPre(ORDERS, PRICES);
  const pre = pg.data.pre;
  const sheet = k => { pg.openPs({ currentTarget: { dataset: { k } } }); return pg.data.ps; };
  const tops = {};
  ['total', 'est', 'done', 'cars', 'weight', 'noprice'].forEach(k => { tops[k] = sheet(k); });
  // A 六处都开得出半屏（psShow、有标题、有数格）
  r.A = Object.keys(tops).every(k => tops[k] && pg.openPs && tops[k].title && tops[k].top.length === 3) && pg.data.psShow === true;
  // B 半屏顶数格 ＝ 卡上数
  const rounded = v => money2(num(v));
  r.B = rounded(tops.total.top[0].v) === pre.total && rounded(tops.total.top[1].v) === pre.est && rounded(tops.total.top[2].v) === pre.done
    && rounded(tops.est.top[0].v) === pre.est && rounded(tops.done.top[0].v) === pre.done
    && tops.cars.top[0].v === String(pre.cars) && tops.weight.top[0].v === pre.weight && tops.noprice.top[0].v === String(pre.noPrice)
    && tops.total.top[0].v !== '' && pre.noPrice === 1 && pre.cars === 5;
  // C 卡上金额保持取整元（照定稿），半屏 2 位；吨 3 位
  r.C = /^[\d,]+$/.test(pre.total) && has2(tops.total.top[0].v) && has2(tops.est.top[0].v) && has2(tops.done.top[0].v) && has3(tops.weight.top[0].v) && has3(tops.noprice.top[1].v)
    && tops.total.rows.every(x => has3(x.c[2]) && has2(x.c[3])) && tops.est.rows.every(x => has3(x.c[3]) && has2(x.c[5])) && tops.cars.rows.every(x => has3(x.c[3]))
    && tops.weight.rows.every(x => x.c.slice(1).every(has3)) && tops.weight.top.every(c => has3(c.v));
  // D 明细行与顶数格自洽：合计按日行金额和＝顶数、未结算行吨和＝吨数格、车行数＝车数、按规格合计和＝总吨
  const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
  r.D = Math.abs(sum(tops.total.rows, x => num(x.c[3])) - num(tops.total.top[0].v)) < 0.011
    && Math.abs(sum(tops.est.rows, x => num(x.c[3])) - num(tops.est.top[2].v)) < 0.0011
    && tops.cars.rows.length === pre.cars && Math.abs(sum(tops.cars.rows, x => num(x.c[3])) - num(pre.weight)) < 0.0011
    && Math.abs(sum(tops.weight.rows, x => num(x.c[3])) - num(pre.weight)) < 0.0011
    && tops.noprice.rows.length === pre.noPrice;
  // E 缺价行：未结算页高亮标记；缺价半屏有「去补价」，点它与底部按钮都跳指导价页
  r.E = tops.est.rows.filter(x => x.am).length === 1 && tops.noprice.rows.every(x => x.go && /去补价/.test(x.tag)) && tops.noprice.foot === true && tops.total.foot === false;
  pg.goPrices();
  r.E2 = pg.gone.length === 1 && pg.gone[0] === '/pages/prices/index' && pg.data.psShow === false;
  // F 取价口径不变：未结算金额＝吨×就近指导价（RK-2 Φ25：20.5×3910）
  r.F = tops.est.rows.some(x => x.c[0] === 'RK-2' && x.c[4] === '3910' && x.c[5] === '80,155.00');
  // G 问133 入口分岗
  const pk = loadPage(S, false), kp = loadPage(S, true);
  const EN = loadMod(S.en, 'entry.js');
  r.G = EN.inUrl(false) === '/pages/import/index' && EN.inUrl(true) === '/pages/import/index' && !/add-tool/.test(S.en);   // 10-25 审核：09-28 定结算页不跳入库工具页，运维也直达导入页
  // H 页面 onShow 把去向写进 data（用真 onShow 太重，核源码接线）
  r.H = /inUrl:\s*ENTRY\.inUrl\(isKeeper\(\)\)/.test(S.js) && /isKeeper/.test(S.js.split('\n').filter(l => /require\('\.\.\/\.\.\/utils\/role\.js'\)/.test(l))[0] || '');
  // I wxml：只剩一行「导入建龙发货表」且 url 走 inUrl，没有「入库」行；六处绑定
  const W = S.wxml;
  r.I = (W.match(/<view class="tn">导入建龙发货表<\/view>/g) || []).length === 1 && /<navigator class="imp" wx:if="\{\{isPurchase\}\}" url="\{\{inUrl\}\}"/.test(W) && !/<view class="tn">入库<\/view>/.test(W) && !/url="\/pages\/import\/index"/.test(W);
  const bound = k => new RegExp('data-k="' + k + '"[^>]*bindtap="openPs"|bindtap="openPs"[^>]*data-k="' + k + '"').test(W);
  r.J = ['total', 'est', 'done', 'cars', 'weight', 'noprice'].every(bound) && (W.match(/bindtap="openPs"/g) || []).length === 6;
  // K 半屏：中性玻璃、pull、有数格表、底部按钮绑 goPrices；不写说明性灰字（半屏内没有 hint/tip 类）
  const sh = (W.match(/<sheet neutral="\{\{true\}\}" pull="\{\{true\}\}" show="\{\{psShow\}\}"[\s\S]*?<\/sheet>/) || [''])[0];
  r.K = !!sh && /bind:close="closePs"/.test(sh) && /class="tri3-btn ps-btn" bindtap="goPrices"/.test(sh) && !/noMoney/.test(sh) && !/tone=|hint|tip|snote/.test(sh);
  // L 热区 ≥88rpx、不加底色（半屏样式里没有 .sheet 的底色覆盖）、数格对齐
  const X = S.wxss;
  r.L = /\.psg\{ ?min-height:88rpx; ?\}/.test(X) && /\.ps-tag\.go\{[^}]*min-height:88rpx/.test(X) && !/\.sheet[^{]*\{[^}]*background/.test(X.split('问134')[1] || '') && /\.ps-k2 \.ps-c:nth-child\(n\+4\)\{[^}]*text-align:right/.test(X);
  // M 镜像（槽内模块 pg-settle）与原页一致
  r.M = S.mirrorWxml === S.wxml.replace(/^\s*<custom-tab-bar id="tabbar"\s*\/>\s*\n/m, '');
  return r;
}
const NAMES = {
  A: '六处半屏都开得出来（有标题、三格数、psShow 置真）', B: '半屏顶数格与卡上数一致（合计／未结算／已结算／车数／吨数／缺价行）', C: '卡上取整元不变、半屏元 2 位加千分位、吨 3 位',
  D: '明细行合计回到顶数格（金额、吨、车行数、按规格吨）', E: '缺价行高亮、去补价行与底部按钮', E2: '去补价／去维护指导价跳 /pages/prices/index 并关半屏', F: '取价口径不变（吨×就近指导价）',
  G: '问133 去向：物采、运维一律→导入页，不跳入库工具页', H: 'onShow 把 inUrl 按 isKeeper 写进 data', I: 'wxml 只剩一行「导入建龙发货表」、url 走 inUrl、无「入库」行', J: '合计卡六处都有 openPs 绑定',
  K: '半屏壳：neutral＋pull、底部按钮、无说明性灰字', L: '热区≥88rpx、半屏不加底色、列右对齐', M: 'pg-settle 镜像与原页同步'
};
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const base = suite(REAL);
Object.keys(NAMES).forEach(k => ok(base[k] === true, NAMES[k]));

// 反证：改坏一处，指名的断言必须变红
const mut = (what, key, f) => {
  const S = Object.assign({}, REAL); f(S);
  let r; try { r = suite(S); } catch (e) { r = {}; r[key] = false; }
  ok(r[key] !== true, '反证 ' + what + ' → ' + key + ' 变红');
};
mut('合计取整后再相加（顶数格走错口径）', 'B', S => { S.ps = S.ps.rg("cell('合计（元）', yuan(t.est + t.done))", "cell('合计（元）', yuan(Math.round(t.est) + Math.round(t.done) + 1))"); });
mut('半屏金额改成取整', 'C', S => { S.ps = S.ps.rg("function yuan(n) { return th(n, 2); }", "function yuan(n) { return th(Math.round(n), 0) + '.00'.slice(0, 0); }"); });
mut('吨数改 2 位', 'C', S => { S.ps = S.ps.rg("function f3(n) { return Number(n || 0).toFixed(3); }", "function f3(n) { return Number(n || 0).toFixed(2); }"); });
mut('逐车少算一辆', 'D', S => { S.ps = S.ps.rg("while (plates.length < nCar) plates.push('—');", ""); });
mut('缺价行不再标高亮', 'E', S => { S.ps = S.ps.rg("{ am: x.noPrice,", "{ am: false,"); });
mut('去补价不跳指导价', 'E2', S => { S.js = S.js.rg("'/pages/prices/index'", "'/pages/stock/index'"); });
mut('取价改用结算价口径', 'F', S => { S.ps = S.ps.rg("const pr = priceOf(prices, ln.spec, d);", "const pr = priceOf(prices, ln.spec, d) + 1;"); });
mut('运维又分去入库工具页', 'G', S => { S.en = S.en.rg("function inUrl() {\n  return '/pages/import/index';", "function inUrl(keeper) {\n  return keeper ? '/pages/add-tool/index?from=settle' : '/pages/import/index';"); });
mut('onShow 不写 inUrl', 'H', S => { S.js = S.js.rg("inUrl: ENTRY.inUrl(isKeeper())", "inUrl: ENTRY.inUrl(false)"); });
mut('把「入库」行加回来', 'I', S => { S.wxml = S.wxml.rg('<view class="tn">导入建龙发货表</view>', '<view class="tn">入库</view></view><view class="tl"><view class="tn">导入建龙发货表</view>'); });
mut('url 写死导入页', 'I', S => { S.wxml = S.wxml.rg('url="{{inUrl}}"', 'url="/pages/import/index"'); });
mut('吨数格去掉点开', 'J', S => { S.wxml = S.wxml.rg('data-k="weight" bindtap="openPs"', 'data-k="weight"'); });
mut('缺价条去掉点开', 'J', S => { S.wxml = S.wxml.rg('data-k="noprice" bindtap="openPs"', 'data-k="noprice"'); });
mut('半屏加说明性灰字', 'K', S => { S.wxml = S.wxml.rg('<block wx:if="{{ps}}">', '<block wx:if="{{ps}}"><view class="hint">点一行看明细</view>'); });
mut('热区缩到 64rpx', 'L', S => { S.wxss = S.wxss.rg('.psg{min-height:88rpx;}', '.psg{min-height:64rpx;}'); });
mut('镜像漂移', 'M', S => { S.mirrorWxml = S.mirrorWxml + ' '; });

console.log(bad ? '\n❌ d3784 有 ' + bad + ' 处不对' : '\n✅ d3784 全部通过'); process.exit(bad ? 1 : 0);
