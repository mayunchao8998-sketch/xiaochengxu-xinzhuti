// 问001 K02 按下回弹 kpress／光泽 ksheen：关键帧存在、token 带光泽层、控件挂上、减弱动效与 .lite 降级关掉（撤修＝删掉后同一判断转红）。
const K = require('./_kcheck.js'); const { ruleSpec, textSpec } = K;
const A = 'app.wxss', F = 'pages/aiask/index.wxss';
const specs = [
  textSpec(A, /@keyframes kpress\{0%\{transform:scale\(1\)\}35%\{transform:scale\(\.96\)\}100%\{transform:scale\(1\)\}\}/, 'kpress 关键帧：1→.96→1'),
  textSpec(A, /@keyframes ksheen\{0%\{background-position-x:150%,2rpx,0,0\}100%\{background-position-x:-50%,2rpx,0,0\}\}/, 'ksheen 关键帧：光泽层 150%→-50%，其余三层不动'),
  textSpec(A, /--ksn:linear-gradient\(105deg,transparent 38%,rgba\(255,255,255,\.66\) 50%,transparent 62%\) 150% 0\/250% 100% no-repeat;/, '光泽层 token --ksn'),
  textSpec(A, /--kbp:var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgp\);--kbs:var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgs\);--kbf:var\(--ksn\),var\(--khp\),var\(--krh\),var\(--kgf\);--kbc:var\(--ksn\),var\(--khw\),var\(--krh\),var\(--kgc\);/, '主／选中／雾／次四档第一层都是光泽层'),
  textSpec(A, /\.lite\{--ksn:none;--kbp:#CDE5E4;/, '.lite 降级光泽层 none'),
  { msg: 'V2 共享主胶囊两处规则（V2-17 主规则与 vb 系）都带光泽层、阴影回落 --kshp', f: A, test: s => s.split('background:var(--ksn),var(--phl,').length - 1 >= 2 && s.split('box-shadow:var(--psh,var(--kshp))').length - 1 >= 2, mut: s => s.split('background:var(--ksn),var(--phl,').join('background:var(--phl,') },
  { msg: '问329 滑块入场光泽已撤：页内无 .sg.on 规则', f: F, test: s => !/\.sg\.on/.test(s.replace(/\/\*[\s\S]*?\*\//g, '')), mut: s => s + '\n.page.v8 .sg.on{ animation:ksheen .6s; }' },
  // 问164：.pl 改无底灰字钮，不再有胶囊光泽／入场动画，按下只淡出
  ruleSpec(F, '.page.v8 .pl', ['animation:none', 'background:none'], '动作钮 .pl 无光泽无入场（无底灰字钮）'),
  ruleSpec(F, '.page.v8 .ic:active', ['animation:kpress .3s'], '👍👎 按下回弹'),
  ruleSpec(F, '.page.v8 .pl:active', ['animation:none', 'opacity:.55'], '动作钮按下只淡出、不回弹'),
  ruleSpec(F, '.page.v8 .tst.st-stuck', ['ksheen .6s'], '卡住提示光泽'),
  ruleSpec(F, '.page.v8 .tst.st-stuck:active', ['kpress .3s'], '卡住提示按下回弹'),
  ruleSpec(F, '.page.v8 .tbtn', ['ksheen .6s'], '步骤按钮光泽'),
  // 问164：我的数叠卡改分组列表，.sc-sand 只剩色点变量，不再有卡面光泽
  // 问1000 尾 ④：依据 问439／440 去「我的数」，样式随功能删除；旧判据原文留作注释，新判据＝.sc-sand 在 aiask wxss 里不得存在（只许更严）
  // 旧判据原文：{ msg: '库存行 .sc-sand 只剩色点变量，无光泽层无动画', f: F, test: s => { const rs = K.rules(s).filter(r => r.sels.includes('.sc-sand')); return rs.length > 0 && rs.every(r => !/ksn|ksheen|animation|background/.test(r.body)); }, mut: s => s + '\n.sc-sand{ background:var(--ksn),var(--khp); animation:ksheen .6s; }' },
  { msg: '库存行 .sc-sand 在 aiask wxss 不得存在（问1000尾：无规则则必无光泽层与动画；反证：加回带光泽的 .sc-sand 即红）', f: F, test: s => !K.rules(s).some(r => r.sels.some(x => /\.sc-sand(?![\w-])/.test(x))), mut: s => s + '\n.sc-sand{ background:var(--ksn),var(--khp); animation:ksheen .6s; }' },
  ruleSpec(F, '.shb', ['animation:ksheen .6s', 'background:var(--kbp)'], '.shb 主档＋光泽'),
  ruleSpec(F, '.shb:active', ['animation:kpress .3s'], '.shb 按下回弹'),
  ruleSpec(F, '.rs .r.on', ['animation:ksheen .6s', 'background:var(--kbs)'], '.rs .r.on 选中档＋光泽'),
  ruleSpec(F, '.fb.pri', ['ksheen .6s', 'background:var(--kbp)'], '.fb.pri 主档＋光泽'),
  ruleSpec(F, '.rembtn', ['animation:ksheen .6s', 'background:var(--kbp)'], '.rembtn 主档＋光泽'),
  ruleSpec('pages/binder/index.wxss', '.v9.v9 .save.wht', ['background:linear-gradient(180deg,rgba(255,255,255,.98),rgba(250,250,252,.86))', 'box-shadow:var(--sh-glass),var(--sh-float)', 'color:var(--sand-12)'], 'K05-11 次档（问351-13 定稿改白中性：白玻璃＋黑字）'),
  ruleSpec('pages/import/index.wxss', '.v13.v13 .dbtn.ghost', ['background:rgba(255,255,255,.92)', 'box-shadow:var(--sh-ring)', 'color:var(--sand-12)'], 'K05-15 次档（问267-7 定稿改白中性：白玻璃＋细环＋黑字）'),
  ruleSpec('pages/lookup/index.wxss', '.cap.main', ['background:var(--kbp)', 'box-shadow:var(--kshp)'], 'K05-27 主档 token'),
  ruleSpec('pages/outimport/index.wxss', '.cap.main', ['background:var(--g1)', 'color:var(--cel-ink)'], 'K05-27 outimport 主档（问1044：中性液态玻璃＋深灰字）'),
  ruleSpec('pages/aitrade/detail.wxss', '.btn.main', ['background:var(--kbp)', 'box-shadow:var(--kshp)'], 'K05-21 主档 token'),
];
// 审核裁定：kpop 入场与 kpress 按下并存。kpop 留在元素本身，:active 的动画表保留 kpop／ksheen，kpress 排最后（同改 transform 时后者生效，kpop 不重播）。
const POP = 'kpop .5s cubic-bezier(.2,.9,.3,1.2) both, ksheen .6s ease-out both';
for (const sel of ['.page.v8 .tst.st-stuck', '.fb.pri']) {
  specs.push(ruleSpec(F, sel, ['animation:' + POP], '挂了 kpress 的控件保留 kpop 入场：' + sel));
  specs.push(ruleSpec(F, sel + ':active', ['animation:' + POP + ', kpress .3s ease-out both'], '按下态 kpop／ksheen 不丢、kpress 排最后：' + sel + ':active'));
}
// 减弱动效：十四个控件（含上面三组及其 :active）animation:none，且该媒体块排在所有 kpop 声明之后，同优先级时后者生效，kpop 与 kpress 都是 none。
const MQ = '@media (prefers-reduced-motion:reduce){ .page.v8 .tst.st-stuck';
specs.push({ msg: '减弱动效：媒体块排在最后一处 kpop 声明之后，kpop 与 kpress 都被 animation:none 盖住', f: F,
  test: s => s.indexOf(MQ) > s.lastIndexOf('animation:kpop') && s.lastIndexOf('animation:kpop') > 0,
  mut: s => { const i = s.indexOf(MQ); if (i < 0) return s; const j = s.indexOf('\n', i); return s.slice(i, j) + '\n' + s.slice(0, i) + s.slice(j); } });
const SEL = ['.tst.st-stuck', '.tst.st-stuck:active', '.pl', '.ic:active', '.pl:active', '.tbtn', '.shb', '.shb:active', '.rs .r.on', '.rs .r.on:active', '.fb.pri', '.fb.pri:active', '.rembtn', '.rembtn:active'];
const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
specs.push(textSpec(F, new RegExp('@media \\(prefers-reduced-motion:reduce\\)\\{ ' + SEL.map(x => '\\.page\\.v8 ' + esc(x)).join(', ') + '\\{ animation:none; \\} \\}'), '减弱动效：十四个动画控件全部 animation:none'));
specs.push(textSpec(F, new RegExp('\\n' + SEL.map(x => '\\.page\\.v8\\.lite ' + esc(x)).join(', ') + '\\{ animation:none; \\}'), '.lite 降级：十四个动画控件全部 animation:none'));
K.main('d2589', specs, ok => {
  // 加严：outimport 主钮不得有深色实底（问1044 中性玻璃）
  ok(K.hit(K.read('pages/outimport/index.wxss'), '.cap.main', ['background:']).every(r => !/#21201C|#3A3935|background:var\(--sand-12\)/i.test(r.body)), 'K05-27 outimport 主钮无深色实底');
});
