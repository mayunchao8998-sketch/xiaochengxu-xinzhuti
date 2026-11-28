// 演练七十八 · 2026-09-17：「问AI」入口只在各岗位首页页签显示；AI 关着整个不渲染
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx;
let role = '', aiOn = true, route = '';
W.getStorageSync = k => (k === 'user_role' ? role : '');
W.cloud.callFunction = async ({ name, data }) => (name === 'ai' && data.action === 'aiConfig'
  ? (aiOn === 'fail' ? Promise.reject(new Error('no fn')) : { result: { ok: true, data: { on: aiOn } } }) : { result: { ok: true, data: 0 } });
globalThis.getCurrentPages = () => [{ route }];
const HOME = { boss: 'pages/planapprove/index', admin: 'pages/stock/index', sales: 'pages/stock/index', purchase: 'pages/stock/index',
  keeper: 'pages/stock/index', guest: 'pages/customer/index', wenxi: 'pages/wxtask/index' };
const OTHER = { boss: 'pages/list/index', admin: 'pages/mine/index', sales: 'pages/salesplan/index', purchase: 'pages/settle/index',
  keeper: 'pages/planexport/index', guest: 'pages/plan/index', wenxi: '' };
async function bar(r, rt, on) {
  role = r; route = rt; aiOn = on;
  const c = mkPage('custom-tab-bar/index.js', { call: async () => 0 });
  Object.assign(c, c.methods);
  c.refresh(); await sleep(120);
  return c.data;
}
(async () => {
  console.log('\n【d78】问AI 入口');
  for (const r of Object.keys(HOME)) {
    let d = await bar(r, HOME[r], true);
    if (r === 'wenxi') { ok(d.aiShow === false, 'wenxi：闻喜库不放「问AI」（马超 09-17）'); continue; }
    ok(d.aiShow === true, r + '：首页（' + HOME[r] + '）显示「问AI」');
    if (r === 'boss') { d = await bar(r, 'pages/stock/index', true); ok(d.aiShow === true, 'boss：看板页也显示「问AI」'); }
    // 2026-09-24 C2 口径审核 1：领导「审批」挂在 planexport 槽（物理路由 planexport）——按逻辑页认，照样是首页签
    if (r === 'boss') { d = await bar(r, 'pages/planexport/index', true); ok(d.aiShow === true, 'boss：审批挂在 planexport 槽里，首页签照样显示「问AI」'); }
    if (OTHER[r]) { d = await bar(r, OTHER[r], true); ok(d.aiShow === false, r + '：其他页签（' + OTHER[r] + '）不显示'); }
    d = await bar(r, HOME[r], false);
    ok(d.aiShow === false, r + '：AI 关着 → 不渲染');
    d = await bar(r, HOME[r], 'fail');
    ok(d.aiShow === false && d.list.length > 0, r + '：ai 云函数没部署 → 不渲染，页签照常');
  }
  const fs = require('fs'), path = require('path');
  const wxml = fs.readFileSync(path.join(__dirname, '../miniprogram/custom-tab-bar/index.wxml'), 'utf8');
  // 2026-09-20：两个 wx:if 都加了 !stacked——**navigateTo 钻进来的页面不渲页签条，也不渲这颗圆**
  // （有返回箭头就不该有页签条；两个后果相反的出口长得一样近，他不会停下来分辨）。
  ok(/class="aib[^"]*" wx:if="\{\{aiShow && !stacked\}\}"/.test(wxml) && /\{\{aiShow \? 'withai' : ''\}\}/.test(wxml), '按钮 wx:if=aiShow（且钻进来的页不渲）；页签条只在 aiShow 时让位');
  const before = wxml.slice(0, wxml.indexOf('class="aib')).replace(/<!--[\s\S]*?-->/g, '');
  const depth = (before.match(/<view\b/g) || []).length - (before.match(/<\/view>/g) || []).length;
  ok(/class="bar[^>]*wx:if="\{\{list.length > 1 && !stacked\}\}"/.test(wxml) && depth === 1, '按钮不在页签条里（闻喜库只有一个页签、页签条不画时按钮照样浮在左下）');
  console.log(bad === 0 ? '\n✅ d78 全部通过' : ('\n❌ d78 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
