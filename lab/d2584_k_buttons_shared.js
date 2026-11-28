// 问001 K04-3/4/5/6～9 灰主按钮改主档青瓷（remind-strip、loss-confirm、approve/aisug、opsfix 四页）。
const K = require('./_kcheck.js'); const { ruleSpec, textSpec } = K;
const P = ['background:var(--kbp)', 'box-shadow:var(--kshp)', 'color:var(--cel-ink)'];
const specs = [
  ruleSpec('components/remind-strip/index.wxss', '.rs-btn', P, 'K04-3 去办 主档'),
  ruleSpec('components/remind-strip/index.wxss', '.lite .rs-btn', ['background:var(--kbp)'], 'K04-3 .lite'),
  ruleSpec('components/loss-confirm/index.wxss', '.lc-btn.lc-w', P, 'K04-4 知道亏照出 主档'),
  ruleSpec('components/loss-confirm/index.wxss', '.lite .lc-btn.lc-w', ['background:var(--kbp)'], 'K04-4 .lite'),
  ruleSpec('pages/approve/aisug/index.wxss', '.bt', P.map(x => x + ' !important'), 'K04-5 去处理 主档'),
  ruleSpec('pages/approve/aisug/index.wxss', '.lite .bt', ['background:var(--kbp) !important'], 'K04-5 .lite 压过原 !important 深灰'),
  ruleSpec('pages/opsfix/merge.wxss', '.btn:not(.danger)', ['color:var(--cel-ink)', 'background:var(--g1)', 'box-shadow:var(--sh-glass),var(--sh-ring),var(--sh-float)'], 'K04-8 merge 主档（问1044 gcap 胶囊承载底色）'),
  ruleSpec('pages/opsfix/phone.wxss', '.btn:not(.danger):not(.off)', P, 'K04-9 phone 主档'),
  ruleSpec('pages/opsfix/plan.wxss', '.btn:not(.danger):not(.off)', ['color:var(--cel-ink)'], 'K04-10 plan 主档（问1044 gcap 胶囊承载底色）'),
  // K04-10 不许只剩 color（问1081-38-14）：plan 的 .btn 本身去底（background:none；底色由外层 gcap 胶囊承载，同审批页问1024d），所以中性玻璃钉在三处：
  //   ① plan.wxss 的 .btn 去底去影＋青瓷墨字；② plan.wxml 里 .btn 确实包在 gcap full 里；③ app.wxss 的 .gcap 带玻璃高光底色与玻璃阴影三件（sh-glass／sh-ring／sh-float）。
  ruleSpec('pages/opsfix/plan.wxss', '.btn:not(.danger):not(.off)', ['background:none', 'box-shadow:none', 'color:var(--cel-ink)'], 'K04-10 plan .btn 去底去影（底色交外层 gcap）'),
  textSpec('pages/opsfix/plan.wxml', /<view class="gcap full"><view class="gcap-b btn /, 'K04-10 plan .btn 包在 gcap full 玻璃胶囊里'),
  ruleSpec('app.wxss', '.gcap', ['background:linear-gradient(180deg,rgba(255,255,255,.88),rgba(255,255,255,.7))', 'box-shadow:var(--sh-glass),var(--sh-ring),var(--sh-float)'], 'K04-10 .gcap 玻璃底色＋玻璃阴影（中性，非青瓷实底）'),
  ruleSpec('pages/opsfix/transfer.wxss', '.btn:not(.danger):not(.off)', P, 'K04-9 transfer 主档'),
];
K.main('d2584', specs, ok => {
  for (const f of ['phone', 'transfer']) ok(/\.btn\.off\{[^}]*#BAB5AD/.test(K.read(`pages/opsfix/${f}.wxss`)), `opsfix/${f} 禁用态灰与危险态红保持不变`);
  ok(/\.btn\.off\{[^}]*opacity:\.4/.test(K.read('pages/opsfix/plan.wxss')), 'opsfix/plan 禁用态压淡（问1044 改 opacity:.4）');
  ok(!/var\(--kbp\)/.test(K.read('pages/opsfix/plan.wxss')), 'opsfix/plan 不得回到青瓷实底 var(--kbp)');
});
