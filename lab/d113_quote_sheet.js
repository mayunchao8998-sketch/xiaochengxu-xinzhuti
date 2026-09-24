// d113 · 客户行情详情就地弹层（2026-09-19 弹层化）：market 整页并进 customer 现货页。
// 由来：客户点一条行情被 navigateTo 甩去 market 整页，那页只有涨跌翻牌+一句判断，看完唯一动作是退回来。
// 跳转总则第 1 条：能在本页做完就不跳。pages/market 保留不删，回退＝把 openQuote 改回 navigateTo。
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const R = p => { try { return fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8'); } catch (e) { return ''; } };

console.log('【d113】客户行情详情弹层');

const j = require('./pagesrc').readPageSrc('pages/customer/index.js'), w = R('pages/customer/index.wxml'), n = R('pages/customer/index.json');
const mj = R('pages/market/index.js');

console.log('\n① 不跳走，就地开');
const oq = (j.match(/openQuote\s*\(e\)\s*\{[\s\S]*?\n  \},/) || [''])[0];
ok(oq && !/navigateTo/.test(oq), 'openQuote 函数体里没有 navigateTo（不跳 market 了）');
ok(!/quotePick/.test(j), '不再往 globalData 塞 quotePick（那是为跨页传参而存在的）');
ok(/openQuote\s*\(e\)\s*\{[\s\S]{0,300}?qIdx:\s*i,\s*qOpen:\s*true/.test(j), 'openQuote 直接 setData 开弹层');
ok(/closeQuote\s*\(\)\s*\{[\s\S]{0,120}?qOpen:\s*false/.test(j), '有 closeQuote');
ok(!/closeQuote\s*\(\)\s*\{[\s\S]{0,120}?qIdx:\s*-1/.test(j), 'closeQuote 不清 qIdx（关闭动画期间还要渲染这一条）');
ok(/qOpen:\s*false,\s*qIdx:\s*-1/.test(j), 'data 里有 qOpen/qIdx 初值');

console.log('\n② 壳接对、数据不新增字段');
ok(/"sheet"\s*:\s*"\/components\/sheet\/index"/.test(n), 'json 注册了通用壳 sheet');
ok(/<sheet[\s\S]{0,200}?show="\{\{qOpen\}\}"[\s\S]{0,200}?bind:close="closeQuote"/.test(w), 'wxml 挂 <sheet show={{qOpen}} bind:close=closeQuote>');
ok(/wx:if="\{\{qIdx >= 0\}\}"/.test(w), 'qIdx<0 时整块不渲染（首次进页不空转）');
['title', 'chgArrow', 'chgSign', 'chgDigits', 'tone'].forEach(f => {
  ok(new RegExp('title:|' + f + ':').test(j) && new RegExp('broadcasts\\[qIdx\\]\\.' + f + '|' + f).test(w),
     '弹层用的 broadcasts.' + f + ' 是 buildBroadcast 现成字段');
});

console.log('\n③ 客户口径不破（撤绝对价那条）');
ok(!/\bmill\b/.test(w) && !/挂牌\s*\{\{/.test(w), '弹层里没有绝对挂牌价，只有涨跌');
const sheetBody = ((w.match(/<sheet[\s\S]*?<\/sheet>/) || [''])[0]).replace(/<!--[\s\S]*?-->/g, '');   // 注释里可以提"不给建议"，看的是渲染出来的字
ok(!/建议/.test(sheetBody), '弹层里没有交易建议（台账 #16）');

console.log('\n④ 页签条要藏（本页页签条是 wxml 里的 #tabbar 组件，不是 getTabBar）');
ok(/_tabHide\s*\(on\)\s*\{/.test(j) && /selectComponent\('#tabbar'\)/.test(j), '_tabHide 走 selectComponent(#tabbar)');
ok(/_tabHide\(true\)/.test(j) && /_tabHide\(false\)/.test(j), '开弹层藏、关弹层恢复');

console.log('\n⑤ 老路保留（回退用）');
ok(!!mj, 'pages/market 整页保留不删');
// 2026-09-24 C2 + 口径审查 3（§98 复核 6：先去掉块注释再认）：客户现货原页只剩一行壳，逻辑在 logic.js；读源码走显式 readPageSrc（不拦截加载）
ok(/^\s*Page\(require\('\.\/logic\.js'\)\(\)\);\s*$/m.test(require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/customer/index.js'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')), 'pages/customer/index.js 确实是 Page(require(\'./logic.js\')())');

console.log(bad ? `\n❌ d113 有 ${bad} 处不对` : '\n✅ d113 全部通过');
process.exit(bad ? 1 : 0);
