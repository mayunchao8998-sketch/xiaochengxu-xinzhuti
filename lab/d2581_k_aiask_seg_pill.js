// 问001 K01 分段滑块、K02 回答卡动作胶囊与 👍👎（pages/aiask）：青瓷档位、亮边走 ::before、热区 ::after 不动。
const K = require('./_kcheck.js'); const { ruleSpec, textSpec } = K;
const F = 'pages/aiask/index.wxss'; const W = 'pages/aiask/index.wxml';
const specs = [
  textSpec(W, /class="segs segt[ "][^>]*>\s*<view class="sg segi \{\{seg === item\.k/, 'K01(问329) 滑块改共享类 segt／segi：灰轨道＋白玻璃选中，不再青瓷'),
  { msg: 'K01(问329) 页内不再有 .sg.on 青瓷选中／kslide 规则', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /\.sg\.on/.test(x))), mut: s => s + '\n.page.v8 .sg.on{ background:var(--kbs); animation:kslide .3s; }' },
  textSpec('app.wxss', /\.segi\.on,\.segc\.on\{ color:var\(--sand-12\); font-weight:600;/, 'K01(问329) 共享选中档：深字加粗＋白玻璃抬起'),
  // 问164（10-29 用户「这个白色竖条不要」）：操作行 .pl 改一排无底灰字钮，去 ::before 竖条；原「次档白玻璃」「亮边走 ::before」两条换成「无底无影无白竖条」
  ruleSpec(F, '.page.v8 .pl', ['background:none', 'box-shadow:none', 'backdrop-filter:none', 'color:var(--ink3)'], 'K02(问164) 动作 .pl 无底灰字钮（无底、无影、无模糊）'),
  ruleSpec(F, '.page.v8 .acts .pl', ['background:transparent', 'box-shadow:none', 'border-radius:0', 'height:88rpx', 'margin-right:32rpx'], 'K02(问164) 操作行 .pl 无底、热区高 88rpx、间距 32rpx'),
  { msg: 'K02(问164) .pl 不再有 ::before 白竖条规则', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /(^|[ ])\.pl::?before$/.test(x))), mut: s => s + '\n.page.v8 .pl::before{ box-shadow:var(--kec); }' },
  ruleSpec(F, '.page.v8 .ic', ['background-color:rgba(250,251,251,.62)', 'box-shadow:var(--kshc)'], 'K02 👍👎 .ic 玻璃垫底、不覆盖图标背景图'),
  ruleSpec(F, '.page.v8 .ic.on', ['box-shadow:var(--ksht)'], 'K02 .ic.on 选中档'),
  ruleSpec(F, '.page.v8.lite .pl', ['background:none', 'border:0'], 'K02(问164) .lite 降级 .pl 同样无底'),
  textSpec('app.wxss', /\.segi\{ position:relative; flex:1 1 0; min-width:0; min-height:88rpx;/, '问329 分段项热区 ≥88rpx'),
  textSpec(F, /\.pl::after\{ content:''; position:absolute; left:-8rpx; right:-8rpx; top:50%; height:88rpx; min-height:88rpx;/, '热区 .pl::after 原样保留'),
  textSpec(F, /\.ic::after\{ content:''; position:absolute; top:-8rpx;/, '热区 .ic::after 原样保留'),
  textSpec('app.wxss', /\.segi\{ position:relative; flex:1 1 0; min-width:0; min-height:88rpx;/, '问329 分段项热区 ≥88rpx'),
  textSpec('app.wxss', /\.segt\{ display:flex; align-items:stretch; padding:8rpx;/, '问329 分段轨道内边距 8rpx、项高 88rpx'),
];
K.main('d2581', specs);
