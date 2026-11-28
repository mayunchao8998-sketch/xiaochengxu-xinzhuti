// 问1017：闻喜库任务列表和上传半屏各加一行「出货单位」（d869 已登记 w1 指纹）。静态核：云端下发字段、两处 wxml、圆点三色，反证改坏各报红。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
function checks(src) {
  return [
    ['云端任务下发 shipUnit（订单取 orgUnit）', /shipUnit: String\(order\.orgUnit \|\| ''\)/.test(src.api)],
    ['单位寄存货任务下发 shipUnit', /shipUnit:j\.unit/.test(src.us)],
    ['列表行在提货日期之前', /wt-ship" wx:if="\{\{t\.shipUnit\}\}">出货单位[\s\S]*?<view class="wt-meta">提货日期/.test(src.wxml)],
    ['半屏行在「装车以库房实数」之前', /cur\.shipUnit\}\}">出货单位[\s\S]*?装车以库房实数为准/.test(src.wxml)],
    ['圆点三色 贸易 #5E9A78 物贸 #C58B52 集采 #5B8DB8', /wt-dot-ty\{ color:#5E9A78/.test(src.wxss) && /wt-dot-wm\{ color:#C58B52/.test(src.wxss) && /wt-dot-jc\{ color:#5B8DB8/.test(src.wxss)],
    ['js 透传到列表和半屏两处', (src.js.match(/shipDot: shipDotOf\(t\.shipUnit\)/g) || []).length === 2]
  ];
}
const real = { api: rd('cloudfunctions/api/index.js'), us: rd('cloudfunctions/api/unitstock.js'), wxml: rd('miniprogram/pages/wxtask/index.wxml'), wxss: rd('miniprogram/pages/wxtask/index.wxss'), js: rd('miniprogram/pages/wxtask/index.js') };
checks(real).forEach(([m, c]) => ok(c, m));
console.log('== 反证：各动一处必须红');
const muts = [['api', /shipUnit: String\(order\.orgUnit \|\| ''\)/, ''], ['wxml', /出货单位 <text class="wt-dot \{\{t\.shipDot\}\}">/, '出货 <text class="wt-dot {{t.shipDot}}">'], ['wxss', /#5E9A78/, '#000000'], ['js', /shipDot: shipDotOf\(t\.shipUnit\), /, '']];
muts.forEach(([k, re, to]) => { const m = Object.assign({}, real); m[k] = m[k].replace(re, to); ok(checks(m).some(x => !x[1]), '改坏 ' + k + ' 报红'); });
console.log(bad ? '❌ 有 ' + bad + ' 处不对' : '✅ 全部通过');
process.exit(bad ? 1 : 0);
