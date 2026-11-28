// d1308 · 2026-10-10 Pa 路（Codex 0003 第二节 9，P109）：导出成功戳——深色回执卡没有批准原文，不当作视觉完整；
// 按最新批准图（10-05 五页预览 exportsign-现在改后.png「改后」：画布单据轮廓＋印章，下面标题＋车数 / 吨数数格，只有一个数不套数格）修视觉；
// 功能保留：组件 receipt 分支原样留着（默认 false），导出成功仍弹、仍带车数 / 吨数、收场回调照走。
const fs = require('fs'), path = require('path');
const { mkPage } = require('./mpload');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(R, f), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d1308】导出成功戳：按批准图走画布单据轮廓＋印章＋数格');
for (const f of ['pages/planexport/index.wxml', 'pages/pickup-tool/index.wxml']) {
  const w = rd(f), tag = (w.match(/<exportsign [^>]*\/>/) || [''])[0];
  ok(!!tag && !/receipt=/.test(tag) && /id="es"/.test(tag) && /lite="\{\{lite\}\}"/.test(tag), f + '：不再传 receipt，走画布分支（' + tag + '）');
}
const cw = rd('pages/pickup-tool/exportsign/index.wxml');
ok(/wx:if="\{\{!receipt\}\}"[\s\S]*?<canvas type="2d" id="escv"[\s\S]*?seal-logo\.png/.test(cw), '组件画布分支：单据轮廓 canvas ＋ 印章图');
ok(/class="cells" wx:if="\{\{cells\.length > 1\}\}"[\s\S]*?class="cl">\{\{item\.k\}\}[\s\S]*?class="cv">/.test(cw) && /cells\.length === 1/.test(cw), '两个数走数格（标签在上数字在下），一个数不套数格');
ok(/wx:if="\{\{receipt\}\}"/.test(cw) && /receipt: \{ type: Boolean, value: false \}/.test(rd('pages/pickup-tool/exportsign/index.js')), '功能保留：receipt 分支还在、默认 false');
const pj = rd('pages/planexport/index.js');
ok(/es\.play\(\{ text: '提货申请单已导出', cells: \[\{ k: '车数'[\s\S]{0,60}\{ k: '吨数'/.test(pj), '导出成功仍弹、仍带车数 / 吨数');
// 跑一遍组件：非 receipt 时会描线，收场回调照走
const c = mkPage('pages/pickup-tool/exportsign/index.js', { call: async () => null });
if (c.methods) Object.assign(c, c.methods);
c.properties = { receipt: false, lite: false };
let drew = 0; c.draw = () => { drew++; };
const T = global.setTimeout; const q = []; global.setTimeout = (fn) => { q.push(fn); return q.length; };
const nt = global.wx.nextTick; global.wx.nextTick = fn => fn();
let done = 0;
c.play({ text: '提货申请单已导出', cells: [{ k: '车数', v: 3, u: '车' }, { k: '吨数', v: '84.359', u: '吨' }] }, () => { done++; });
q.forEach(fn => fn());
global.setTimeout = T; global.wx.nextTick = nt;
ok(drew === 1 && done === 1, '画布分支：描线一次，收场回调照走（描 ' + drew + '，回调 ' + done + '）');
console.log(bad === 0 ? '\n✅ d1308 全过' : ('\n❌ d1308 有 ' + bad + ' 处不对'));
process.exit(bad === 0 ? 0 : 1);
