// 问001 热区与动效：被改的胶囊类元素原热区 ::after 保留；新动画 kslide／kpop 在减少动态效果与 .lite 下关闭；:active 缩放不超过 .97。
const K = require('./_kcheck.js'); const { textSpec, ruleSpec } = K;
const F = 'pages/aiask/index.wxss';
const specs = [
  textSpec('pages/aitrade/remind.wxss', /\.chip::after\{ content:''; position:absolute; left:0; right:0; top:-8rpx; bottom:-8rpx; \}/, 'remind .chip 热区保留'),
  textSpec('pages/list/index.wxss', /\.siact::after,\.fchip::after\{content:"";position:absolute;inset:-32rpx 0;?\}/, 'list .fchip 热区保留'),
  textSpec('pages/plan/index.wxss', /\.addspec::after,\.sbtn::after\{content:"";position:absolute;inset:-16rpx 0;?\}/, 'plan .sbtn 热区保留'),
  textSpec('pages/aitrade/remind.wxss', /\.go2::after\{ content:''; position:absolute; left:0; right:0; top:-26rpx; bottom:-26rpx; \}/, 'remind .go2 热区保留'),
  { msg: '问329 .sg.on 青瓷滑块及 kslide 已撤：页内无 .sg.on 规则', f: F, test: s => !/\.sg\.on/.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), mut: s => s + '\n.page.v8.lite .sg.on{ animation:none; }' },
  ruleSpec(F, '.page.v8.lite .tst.st-stuck', ['animation:none'], 'lite 下 kpop 关闭'),
  textSpec(F, /@media \(prefers-reduced-motion:reduce\)\{ \.page\.v8 \.tst\.st-stuck, [^{}]*\{ animation:none; \} \}/, '减少动态效果下 kpop 关闭'),
  ruleSpec(F, '.page.v8 .ic:active', ['animation:kpress .3s'], '按压回弹走 kpress（.96，与 kover 一致）'),
];
K.main('d2588', specs);
