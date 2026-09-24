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
const setCard = w.indexOf('setcard');
const biz = w.slice(cardStart, setCard);
const order = ['goApprove', 'goPrices', 'goQuote', 'goSettle', 'goSaleBill', 'goCustStock', 'goClimit', 'goReport', 'goSfc', 'goBinder'];
const pos = order.map(k => biz.indexOf('bindtap="' + k + '"'));
ok(pos.every(p => p > 0), '业务卡里十类行都在');
ok(pos.every((p, i) => i === 0 || p > pos[i - 1]), '顺序照统一排序表：申请 → 指导价 → 出库定价 → 结算 → 开销售结算单 → 客户存货 → 预付额度 → 经营报告 → 收发存 → 装订清单');
ok(biz.indexOf('openSettings') < 0 && biz.indexOf('goAiStats') < 0 && biz.indexOf('openSeal') < 0, '业务卡里没有设置、AI 统计、封账关闭');
ok(setCard > 0 && /setcard[\s\S]{0,200}bindtap="openSettings"/.test(w), '设置单独一张卡');
const sheet = w.slice(w.indexOf('title="设置"'));
ok(/bindtap="setAiStats"/.test(sheet) && /bindtap="setSeal"/.test(sheet) && /wx:if="\{\{isAdmin\}\}" bindtap="setAiStats"/.test(sheet) && /wx:if="\{\{isAdmin\}\}" bindtap="setSeal"/.test(sheet), 'AI 使用统计、封账关闭在设置弹层里，只给运维');
ok(/\.mic\.ginv\{background-image/.test(css), 'M6：.mic.ginv 有定义（客户存货行图标不再空）');
ok(/\.setcard \.mrow \.mic\{ animation-delay:0s; \}/.test(css), 'M7：设置卡图标不和业务卡第一行同步起跳');
['canCustStock', 'canPrice', 'canQuote', 'canFund', 'bossOnly', 'canSfc', 'canSettle', 'canSaleBill', 'isBoss'].forEach(k =>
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
