// d156 · 「我的 → 业务工具」整合（2026-09-23 待办 1.6，规格-我的页业务工具整合 M1～M8）
// 结构：业务卡首行是申请行、排序照统一排序表、设置单独一张卡、AI 统计和封账关闭进设置弹层、.mic.ginv 有定义；
// 行为（真本页面）：设置弹层里点封账 → 设置先关、封账后开；切视角后 canSettle / canSaleBill / canCustStock / bossOnly 当场跟着变。
const path = require('path'), fs = require('fs');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'mine');
const w = fs.readFileSync(path.join(MP, 'index.wxml'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
const css = fs.readFileSync(path.join(MP, 'index.wxss'), 'utf8');

console.log('\n【d156】「我的 → 业务工具」整合');
console.log('\n① 结构');
const cardStart = w.indexOf('业务工具</view>');
const setCard = w.indexOf('tgi tge');   // 问596：底部设置卡撤了，业务工具面板以斜纹空格格为界
const biz = w.slice(cardStart, setCard);
// 问117：预付额度挪到收发存、装订清单之后，其后接月度回顾、外部寄存、更多工具
const order = ['goApprove', 'goPrices', 'goQuote', 'goSettle', 'goSaleBill', 'goReport', 'goSfc', 'goBinder', 'goClimit', 'goMoreTools'];   // 问1184-02：外部寄存入口（goExtAdmin）随 pages/ext 删除
const pos = order.map(k => biz.indexOf('bindtap="' + k + '"'));
ok(pos.every(p => p > 0), '业务卡里十类行都在（问1184-02：外部寄存入口随 pages/ext 删除）');
ok(w.indexOf('goExtAdmin') < 0 && w.indexOf('goCustStock') < 0, '问1184-02：整页没有外部寄存、客户存货入口');
ok(pos.every((p, i) => i === 0 || p > pos[i - 1]), '顺序照统一排序表：申请 → 指导价 → 出库定价 → 结算 → 开销售结算单 → 经营报告 → 收发存 → 装订清单 → 预付额度 → 更多工具（问117；问1184-02 外部寄存已删）');
// 反证（问117）：旧顺序（预付额度在经营报告前）必须判红
ok(!(biz.indexOf('bindtap="goClimit"') < biz.indexOf('bindtap="goReport"')), '反证：预付额度不再排在经营报告前');
// 问596：旧判据“业务卡里没有设置”“设置单独一张卡”→ 新判据“设置是业务卡末格（恰好一格），AI 统计、封账关闭仍不在业务卡里，整页再没有 setcard 底卡”。
// 不算放宽：AI 统计、封账关闭的“不在业务卡里”一字没松；设置从“另一张卡”挪成“本卡末格”是用户令（问596），新增“恰好一格、排最末、整页无 setcard”三条更严。
ok((biz.match(/bindtap="openSettings"/g) || []).length === 1 && biz.lastIndexOf('bindtap="openSettings"') > biz.lastIndexOf('bindtap="goMoreTools"') && biz.indexOf('goAiStats') < 0 && biz.indexOf('openSeal') < 0, '业务卡里设置恰好一格且排在更多工具之后（末格），AI 统计、封账关闭不在业务卡里');
ok(setCard > 0 && w.indexOf('setcard') < 0 && /<view class="tgi" bindtap="openSettings">/.test(w), '设置不再单独一张卡：整页无 setcard，设置是业务卡里的 .tgi 格');
const sheet = w.slice(w.indexOf('title="设置"'));
ok(/bindtap="setAiStats"/.test(sheet) && /bindtap="setSeal"/.test(sheet) && /wx:if="\{\{isAdmin\}\}" bindtap="setAiStats"/.test(sheet) && /wx:if="\{\{isAdmin\}\}" bindtap="setSeal"/.test(sheet), 'AI 使用统计、封账关闭在设置弹层里，只给运维');
ok(!/\.mic\.ginv\{/.test(css), '问1184-02：客户存货行图标 .mic.ginv 随入口删除（原 M6 断言退役，见退役清单-A组）');
// 问596：旧判据“.setcard .mrow .mic 的 delay 归零”→ 新判据“设置格是 .tgi（不吃 .mrow:nth-child 的起跳延时）、样式里没有任何 setcard 残留”。
// 起因（设置卡首行和业务卡首行同刻起跳双闪）随设置卡撤掉不复存在；新判据同时挡住“设置格被写成 .mrow 又出现同刻起跳”和“setcard 规则残留”，不放宽。
ok(css.indexOf('setcard') < 0 && /<view class="tgi" bindtap="openSettings"><view class="mic gnotice">/.test(w) && !/class="mrow"[^>]*bindtap="openSettings"/.test(w), 'M7：设置格是 .tgi 格（不吃 .mrow 的起跳延时），样式里没有 setcard 残留');
['canPrice', 'canQuote', 'canFund', 'bossOnly', 'canSfc', 'canSettle', 'canSaleBill', 'isBoss'].forEach(k =>
  ok(new RegExp('\\{\\{[^}]*' + k).test(biz), '判定开关 ' + k + ' 照旧在'));

console.log('\n② 行为（真本页面）');
const calls = [];
const pg = mkPage('pages/mine/index.js', { call: async (a) => { calls.push(a); return a === 'qSealable' ? [] : {}; }, modal() {}, alert() {} });
pg.data.isAdmin = true;
pg.openSettings();
ok(pg.data.setOpen === true, '打开设置');
pg.setSeal();
ok(pg.data.setOpen === false && pg.data.sealOpen === true, 'M4：设置里点封账关闭 → 设置先关、封账后开，不叠');
pg.openSettings();
let navTo = '';
global.wx.navigateTo = o => { navTo = o.url; };
pg.setAiStats();
ok(pg.data.setOpen === false && /aistats/.test(navTo), 'M5：设置里点 AI 使用统计 → 设置先关再去统计页');

// M8：切视角后四个漏掉的开关当场跟着变
const src = fs.readFileSync(path.join(MP, 'index.js'), 'utf8');
ok(/function roleFlags\(role(, me)?\)/.test(src)   /* 2026-09-23 待办 1.7 U9：多了 me（分公司领导不出客户存货） */ && (src.replace(/\/\/.*$/gm, '').match(/roleFlags\(/g) || []).length === 3, 'M8：开关只有 roleFlags 一份，render 和 pickRole 都调它');
let lastModal = null;
const pg2 = mkPage('pages/mine/index.js', { call: async () => ({}), modal(o) { lastModal = o; }, alert() {} });
Object.assign(pg2.data, { isAdmin: true, role: 'admin', canSettle: true, canSaleBill: true, canCustStock: true, bossOnly: false });
pg2.getTabBar = () => null; pg2.loadPurchaseView = () => {};
pg2.pickRole({ currentTarget: { dataset: { r: 'keeper' } } });
lastModal.success({ confirm: true });
ok(pg2.data.canSettle === false && pg2.data.canSaleBill === false && pg2.data.canCustStock === true && pg2.data.bossOnly === false && pg2.data.canSfc === true,
   '运维切成库管：结算、开销售结算单当场消失，客户存货、收发存在');
pg2.data.role = 'keeper';
pg2.pickRole({ currentTarget: { dataset: { r: 'boss' } } });
lastModal.success({ confirm: true });
ok(pg2.data.bossOnly === true && pg2.data.canSettle === false, '再切成领导：经营报告出现（bossOnly）');

console.log(bad ? ('\n❌ d156 有 ' + bad + ' 处不对') : '\n✅ d156 全部通过');
process.exit(bad ? 1 : 0);
