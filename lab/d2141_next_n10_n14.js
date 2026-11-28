// d2141 下一版 N10 头像动起来 / N11 提醒卡删除（只逻辑）/ N12 等待边缘光 / N13 审批空状态 / N14 回答页排版
const fs = require('fs'), path = require('path');
const mp = path.join(__dirname, '..', 'miniprogram');
const rd = (f) => fs.readFileSync(path.join(mp, f), 'utf8');
let bad = 0, n = 0;
function ok(name, cond) { n++; if (!cond) { console.log('✗ ' + name); bad++; } }
const S = {
  wxml: rd('pages/aiask/index.wxml'), css: rd('pages/aiask/index.wxss'), js: rd('pages/aiask/index.js'),
  edw: rd('components/emptydraw/index.wxml'), edc: rd('components/emptydraw/index.wxss'), edj: rd('components/emptydraw/index.js'),
  apw: rd('pages/approve/index.wxml'), orbcss: rd('pages/aiask/components/ai-orb/index.wxss'),
};
const C = {
  // 2026-11-21 问1169 分诊：问700 的 .w7rig 已不在页面（AI 页 11-13 冻结为 .hero 吉祥物，图在 /pages/aiask/rig/），n10_layers／live_gate／w7_* 五钉改钉现行 .hero 写法，判据同样严（撤掉任一处都红，下方反证同步改）
  // N10：头像拆成躯干＋头两层＋光晕，三段动画；live=false / .lite / 减弱动态 全静止
  // 2026-10-18 集成合并修复：问085-c1（后出返工定稿）取代 aipage P83 的 ai-orb，n10_layers／n10_live_gate 复原为 aiux 版（钉躯干＋头两层＋光晕、.hero 随 live 才动），另立 n10_aura_css 钉 aura 动画
  // 2026-10-17 P83 改（AI 页重做：头像拆层换成液态玻璃光球 ai-orb）：改前 n10_layers 钉躯干＋头两层＋光晕，n10_live_gate 钉 .hero 随 live 才动；
  //   改后 n10_layers 钉页面用 ai-orb 且思考态绑 thinking，n10_live_gate 钉光球降级帧（.lite 无动画）和减弱动态两处收动效；严格度不变：撤掉任一处都红
  n10_layers: (s) => /class="mk"[^>]*>.*class="tor" src="\/pages\/aiask\/rig\/ai-torso\.png".*class="arm" src="\/pages\/aiask\/rig\/ai-arm\.png".*class="hd" src="\/pages\/aiask\/rig\/ai-head\.png"/.test(s.wxml.replace(/\n/g, '')) && !/class="aura"/.test(s.wxml) && /\.hero\.mv \.mk\{ animation:mkf 3s/.test(s.css),
  // 2026-10-29 问173（用户「重新设计，太丑」，规格 docs/设计/问173：玻璃球去 .aura，吉祥物 PNG／骨架／动画不动）：n10_layers 由「光晕元素在」改「光晕元素不在、躯干＋手＋头三层不变」；反证 n10_layers 另加：把 aura 放回页面必须变红
  // 2026-11-07 问700 旧演练重钉：首屏小人由 .hero（欢迎块内）改为 .w7rig（压在输入条上沿，问666／问692 通过稿）；「随 live 才动」不变：wxml 绑 live→mv，躯干／手 mkb 3s、头 mkh 6s 只在 .mv 下动；另加两条——lite 降级帧、减少动效都收掉 .w7rig 动画（原本只钉 .hero.mv .mk 浮动，.w7rig 不带整体浮动，故该条换为 lite／减少动效两条，条数 4→7）
  n10_live_gate: (s) => /class="hero \{\{small \? 'sm' : ''\}\} \{\{live \? 'mv' : ''\}\}"/.test(s.wxml) && /\.hero\.mv \.tor, \.hero\.mv \.arm\{ animation:mkb 3s/.test(s.css) && /\.hero\.mv \.hd\{ animation:mkh 6s/.test(s.css),
  n10_w7_lite: (s) => /\.page\.v8\.lite \.hero\.mv \.mk, \.page\.v8\.lite \.hero\.mv \.tor, \.page\.v8\.lite \.hero\.mv \.arm, \.page\.v8\.lite \.hero\.mv \.hd\{ animation:none; \}/.test(s.css),
  n10_w7_rm: (s) => /prefers-reduced-motion:reduce\)\{\s*\.hero\.mv \.mk, \.hero\.mv \.tor, \.hero\.mv \.arm, \.hero\.mv \.hd[^\n]*animation:none/.test(s.css),
  n10_w7_arm: (s) => /\.hero\.mv \.tor, \.hero\.mv \.arm\{ animation:mkb 3s/.test(s.css),
  n10_static: (s) => /\.page\.v8\.lite \.hero\.mv \.hd\{ animation:none; \}/.test(s.css) && /\.page\.v8\.lite \.hero \.aura\{ display:none; \}/.test(s.css) && /\.page\.v8\.lite \.hero \.gico\{ background:#D9DDE3; box-shadow:none;/.test(s.css) && /\.hero \.gico\{[^}]*conic-gradient\(from 20deg,#AFC0E6,#E6D3B4,#B7D6C4,#CDBDE8,#F0C9CF,#AFC0E6\)/.test(s.css) && !/rgba\(139,92,246/.test(s.css.slice(s.css.indexOf('.hero .aura{'), s.css.indexOf('.hero.sm .aura{'))) && /prefers-reduced-motion:reduce\)\{\s*\.hero\.mv \.mk/.test(s.css),
  n10_aura_css: (s) => /\.hero\.mv \.aura\{ animation:aur 3s ease-in-out infinite; \}/.test(s.css),
  n10_keyframes: (s) => /@keyframes mkf\{[^\n]*-6rpx/.test(s.css) && /@keyframes mkh\{/.test(s.css) && /@keyframes aur\{/.test(s.css),
  // N11：删除（逻辑与交互，不改卡片外观）
  n11_markup: (s) => /class="rmdel" data-i="\{\{index\}\}" catchtap="deckDel" aria-role="button">不看了<\/view>/.test(s.wxml) && /bindtouchstart="deckTs" bindtouchend="deckTe"/.test(s.wxml) && !/class="xb"/.test(s.wxml) && !/今天的 \{\{deckN\}\} 条/.test(s.wxml) && !/\{\{deckN\}\} \/ 3/.test(s.wxml) && /class="dtst \{\{undo \? '' : 'hide'\}\}"/.test(s.wxml) && /bindtap="deckUndo"/.test(s.wxml),
  n11_empty: (s) => /wx:if="\{\{remNone \|\| delNone\}\}">眼下无事，有新的我盯着/.test(s.wxml) && /delNone: !deck\.length && d\.shown\.length > 0/.test(s.js),
  n11_persist: (s) => /const DIS_KEY = 'aiDeckDismiss'/.test(s.js) && /v\.day === dayKey\(\) && v\.idk === aiKey\(\)/.test(s.js) && /d\.shown\.filter\(e => dis\.indexOf\(RD\.contentOf\(e\.x\)\) < 0\)/.test(s.js),
  n11_logic: (s) => /setTimeout\(\(\) => \{ this\._undoT = 0; this\._undoKey = ''; this\.setData\(\{ undo: false \}\); \}, 4000\)/.test(s.js) && /u2\['deck\[' \+ j \+ '\]\.no'\] = out \? 0 : n/.test(s.js) && /u2\.deckN = n/.test(s.js) && /deckUndo\(\) \{/.test(s.js) && /this\.deckSync\(\)/.test(s.js.slice(s.js.indexOf('deckUndo() {'))),
  // 2026-10-29 问164：提醒行删除由小 × 改左滑露出「不看了」（规格 docs/设计/问164 表第 37 行）；热区由 44rpx＋外扩改成整行高、宽 88rpx（≥88 热区），露出位移与钮宽同为 88rpx
  n11_hit44: (s) => /\.rmdel\{[^}]*position:absolute; right:0; top:0; bottom:0; width:88rpx;/.test(s.css) && /\.rmrow\.sw \.q\{ transform:translateX\(-88rpx\); \}/.test(s.css) && /\.rmrow\.sw \.rmdel\{ opacity:1; \}/.test(s.css) && /\.rmrow\.out\{[^}]*translateX\(56rpx\)/.test(s.css) && !/\.xb\{/.test(s.css),
  // 2026-10-17：e1f22abc（d720）提醒卡 .rt* 已随卡片下线（wxml 里 0 处 rtcard），按 lab/deadcss.py 删了死样式；改判：卡片还在页里时外观不动，卡片不在页里时样式也不许残留
  n11_look_untouched: (s) => /rtcard/.test(s.wxml) ? (!/\.rtcard\{[^}]*(xb|out)/.test(s.css) && /\.rmbd \.rtcard\{ margin:0; \}/.test(s.css)) : !/\.rtcard\{/.test(s.css),
  // N12：边缘光新结构，live=false 暂停，.lite 静态软边
  // 2026-10-18 问085-z：N12 定稿（色带 7s、柔光 11s 反向、亮度 2.8s）取代 C03 的 4.6/6.3/3.5/2.4；转盘类名由 .sp 改 .esp（避开四角星 clip-path）
  n12_markup: (s) => /class="edge \{\{live \? '' : 'paused'\}\}"[^>]*><view class="edgl"><view class="m"><view class="esp"><\/view><\/view><\/view><view class="rg"><view class="m"><view class="esp"><\/view><\/view><\/view><\/view>/.test(s.wxml) && !/class="gw"/.test(s.wxml) && !/class="e1"/.test(s.wxml),
  // 问924 二修 11-12：色标再调位置 72/145/252→60/149/260（只调位置，色与色序不变；返修钉 72deg／145deg／252deg）；旧钉 conic-gradient(from 0deg,#FF9A4D,#FF6FB5,#B36BFF,#4D8BFF,#84C7E1,#FF9A4D)
  // 问924 三修 11-12：青蓝照预览源 g924.js L5 原值 #3FB6C8、色标等分 72/144/216/288；二修钉 #84C7E1、60/149/260/300 留作注释
  n12_css: (s) => /\.edge \.esp\{[^}]*conic-gradient\(from 0deg,#FF9A4D 0deg,#FF6FB5 72deg,#B36BFF 144deg,#4D8BFF 216deg,#3FB6C8 288deg,#FF9A4D 360deg\)/.test(s.css) && /animation:espin 6s linear infinite/.test(s.css) && !/animation-duration:(11|15)s|animation-direction:reverse/.test(s.css) && /\.edge \.rg\{[^}]*animation:ebrl 2\.8s/.test(s.css) && /\.edge\{[^}]*z-index:31/.test(s.css) && !/\.edge\{[^}]*border-radius/.test(s.css) && /mask-composite:xor/.test(s.css) && /\.edge\.paused[^{]*\{ animation-play-state:paused; \}/.test(s.css) && /@keyframes espin/.test(s.css),
  // 问924 四修 11-12：lite 光带 opacity .55→.37（旧钉 opacity:\.55），随预览源 lite 重量
  n12_lite: (s) => /\.page\.v8\.lite \.edge, \.page\.v8\.lite \.edge \.esp, \.page\.v8\.lite \.edge \.rg\{ animation:none; \}/.test(s.css) && /\.page\.v8\.lite \.edge \.rg\{ filter:none; opacity:\.37; \}/.test(s.css) && !/\.page\.v8\.lite \.edge[^{]*\{[^}]*display:none/.test(s.css.replace(/\.page\.v8\.lite \.edge \.edgl\{ display:none; \}/, '')),
  // N13：审批「待办」空态顶部完成态（无 AI 建议）
  n13_wire: (s) => /<emptydraw v2="\{\{true\}\}" done="\{\{true\}\}"[^>]*show="\{\{!loading && !loadErr && !total\}\}"/.test(s.apw) && /done: \{ type: Boolean, value: false \}/.test(s.edj) && /wx:elif="\{\{show && done\}\}"/.test(s.edw) && /待办<text wx:if="\{\{total \|\| \(!loading && !loadErr\)\}\}"> \{\{total\}\}<\/text>/.test(s.apw),
  n13_anim: (s) => /animate/.test(decodeURIComponent(s.edc.match(/\.dn \.dn-svg\.an\{[^\n]*/)[0])),
  n13_pop_fade: (s) => /animation:dnpop \.5s ease-out \.15s both/.test(s.edc) && /animation:dnfu \.4s ease-out \.55s both/.test(s.edc),
  n13_static: (s) => /\.dn\.lite \.dn-ring\{[^}]*animation:none/.test(s.edc) && /'st' : 'an'/.test(s.edw) && /prefers-reduced-motion:reduce\)\{ \.dn \.dn-ring, \.dn \.dn-tx\{ animation:none; \}/.test(s.edc) && !/<animate/.test(decodeURIComponent(s.edc.match(/\.dn \.dn-svg\.st\{[^\n]*/)[0])),
  n13_no_ai: (s) => !/AI 建议/.test(s.edw) && !/AI 建议/.test(s.edc),
  // N14：结论气泡＋总答卡＋无卡分块
  n14_tpl: (s) => /<template name="ansnl">/.test(s.wxml) && /class="cb" wx:if="\{\{z\.c\.length\}\}"/.test(s.wxml) && /class="oc" wx:if=/.test(s.wxml) && /class="usedc/.test(s.wxml) && /bindtap="toggleUsed"[^>]*>[^<]*<text class="usedt">已查/.test(s.wxml) && /wx:for="\{\{z\.g\}\}"/.test(s.wxml),
  n14_wire: (s) => /<block wx:if="\{\{item\.nl\}\}">\s*<template is="ansnl"/.test(s.wxml) && /const nl = !s\.cash && !s\.wk && !s\.pc && !s\.sh/.test(s.js) && /toggleUsed\(e\)/.test(s.js) && /typeZ: zOf\(tb\)/.test(s.js),
  // 2026-11-02 问469：字重 600/700 全封 500，小标题 .nah 改钉 500，并加「不许 600/700」
  n14_nocard_sections: (s) => /\.nlw \.nah\{[^}]*font-weight:500/.test(s.css) && !/\.nlw \.(nah|nap|ocp)\{[^}]*font-weight:[67]00/.test(s.css) && !/\.nlw \.(nah|nap)\{[^}]*(background|border|box-shadow)/.test(s.css) && /\.nlw \.ocp, \.nlw \.nap\{[^}]*line-height:1\.7/.test(s.css),
  n14_spacing: (s) => /\.nlw\{[^}]*gap:16rpx[^}]*margin:0 -8rpx/.test(s.css),
  n14_keep_feedback: (s) => /aria-label="有用"/.test(s.wxml) && /aria-label="没用"/.test(s.wxml),
  // 2026-10-29 问164（回答没有气泡没有框，正文直接排版）：结论 .cb、总答卡 .oc、分块 .nsec 不再有卡面，lite 与常态同形；改钉「卡面全无」——.cb 无底无框无阴影，.oc／.nsec（含 lite）统一压成透明底无框无阴影无模糊
  n14_lite: (s) => /\.page\.v8 \.nlw \.oc, \.page\.v8\.lite \.nlw \.oc, \.page\.v8 \.nlw \.nsec, \.page\.v8\.lite \.nlw \.nsec\{[^}]*padding:0; border-radius:0; background:transparent; border:none; box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none;/.test(s.css) && !/^\.nlw \.cb\{[^}]*(background|border:|box-shadow|backdrop-filter)/m.test(s.css),
};
for (const k of Object.keys(C)) ok('现状 ' + k, C[k](S));
// 反证：把落地处还原，检查必须变红
const R = {
  n10_layers: (s) => ({ ...s, wxml: s.wxml.replace('class="tor"', 'class="torx"') }),
  n10_live_gate: (s) => ({ ...s, wxml: s.wxml.replace("{{live ? 'mv' : ''}}", "mv") }),
  n10_w7_lite: (s) => ({ ...s, css: s.css.replace('.page.v8.lite .hero.mv .hd{ animation:none; }', '.page.v8.lite .hero.mv .hd{ }') }),
  n10_w7_rm: (s) => ({ ...s, css: s.css.replace('.hero.mv .hd, .hero.mv .aura, .edge, .edge .esp', '.hero.mv .aura, .edge, .edge .esp') }),
  n10_w7_arm: (s) => ({ ...s, css: s.css.replace('.hero.mv .tor, .hero.mv .arm{ animation:mkb 3s', '.hero.mv .tor, .hero.mv .arm{ animation:none') }),
  n10_static: (s) => ({ ...s, css: s.css.replace('.page.v8.lite .hero.mv .hd{ animation:none; }', '') }),
  n10_keyframes: (s) => ({ ...s, css: s.css.replace('@keyframes mkh{', '@keyframes mkx{') }),
  n11_markup: (s) => ({ ...s, wxml: s.wxml.replace('catchtap="deckDel"', '') }),
  n11_empty: (s) => ({ ...s, wxml: s.wxml.replace('remNone || delNone', 'remNone') }),
  n11_persist: (s) => ({ ...s, js: s.js.replace('RD.contentOf(e.x)) < 0)', 'RD.contentOf(e.x)) < -9)') }),
  n11_logic: (s) => ({ ...s, js: s.js.replace('}, 4000)', '}, 400000)') }),
  n11_hit44: (s) => ({ ...s, css: s.css.replace('bottom:0; width:88rpx;', 'bottom:0; width:44rpx;') }),
  n11_hit44_swipe: (s) => ({ ...s, css: s.css.replace('.rmrow.sw .q{ transform:translateX(-88rpx); }', '') }),
  n10_layers_aura: (s) => ({ ...s, wxml: s.wxml.replace('<view class="mk">', '<view class="aura"></view><view class="mk">') }),
  n11_look_untouched: (s) => ({ ...s, css: s.css + '\n.rtcard{ background:#f00; xb:1; }' }),
  n12_markup: (s) => ({ ...s, wxml: s.wxml.replace('<view class="edgl">', '<view class="e1"></view><view class="gw"></view><view class="edgl">') }),
  n12_css: (s) => ({ ...s, css: s.css.replace('animation-play-state:paused', 'animation-play-state:running') }),
  n12_lite: (s) => ({ ...s, css: s.css + '\n.page.v8.lite .edge .rg{ display:none; }' }),
  n13_wire: (s) => ({ ...s, apw: s.apw.replace(' done="{{true}}"', '') }),
  n13_anim: (s) => ({ ...s, edc: s.edc.replace(/animate%20attributeName/g, 'animatx%20attributeName').replace(/%3Canimate/g, '%3Canimatx') }),
  n13_pop_fade: (s) => ({ ...s, edc: s.edc.replace('animation:dnpop .5s ease-out .15s both', '') }),
  n13_static: (s) => ({ ...s, edc: s.edc.replace('.dn.lite .dn-ring{', '.dn.litex .dn-ring{') }),
  n13_no_ai: (s) => ({ ...s, edw: s.edw + '<view>AI 建议</view>' }),
  n14_tpl: (s) => ({ ...s, wxml: s.wxml.replace('<view class="cb" wx:if="{{z.c.length}}">', '<view class="cbx">') }),
  n14_wire: (s) => ({ ...s, js: s.js.replace('const nl = !s.cash', 'const nl = false && !s.cash') }),
  n14_nocard_sections: (s) => ({ ...s, css: s.css + '\n.nlw .nah{ background:#fff; font-weight:500; }' }),
  n14_spacing: (s) => ({ ...s, css: s.css.replace('gap:16rpx; margin:0 -8rpx', 'gap:8rpx; margin:0') }),
  n14_keep_feedback: (s) => ({ ...s, wxml: s.wxml.replace('aria-label="没用"', '') }),
  n14_lite: (s) => ({ ...s, css: s.css.replace('.page.v8.lite .nlw .nsec{ padding:0; border-radius:0; background:transparent;', '.page.v8.lite .nlw .nsec{ padding:0; border-radius:0; background:#fff;') }),
  n14_lite_cb: (s) => ({ ...s, css: s.css.replace('.nlw .cb{ align-self:flex-start;', '.nlw .cb{ background:#fff; align-self:flex-start;') }),
};
for (const k of Object.keys(R)) ok('反证 ' + k + ' 还原后应变红', !C[k.replace(/_(swipe|aura|cb)$/, '')](R[k](S)));
// 行为：zOf 分段（结论 / 总答卡补充段 / 分块）
const m = S.js.match(/const zOf = blocks => \{[\s\S]*?\n\};/);
ok('zOf 在源里', !!m);
if (m) {
  const aiText = require('../miniprogram/pages/aiask/aiText.js');   // 问338：zOf 给结论段首句打 fs 标记，eval 作用域要有 aiText
  const zOf = eval('(' + m[0].replace('const zOf = ', '').replace(/;$/, '') + ')');
  const P = (t) => ({ t: 'p', segs: [{ s: t, b: false }] }), H = (t) => ({ t: 'h', segs: [{ s: t, b: false }] });
  const z = zOf([P('结论'), P('补充'), H('按批次'), P('a'), H('占用'), P('b')]);
  ok('zOf 结论=首段', z.c.length === 1 && z.c[0].segs[0].s === '结论');
  ok('zOf 补充段进总答卡', z.p.length === 1 && z.p[0].segs[0].s === '补充');
  ok('zOf 分块从第一个小标题起', z.s.length === 4 && z.s[0].t === 'h');
  const z2 = zOf([H('只有标题'), P('x')]);
  ok('zOf 首块是标题则无气泡', z2.c.length === 0 && z2.p.length === 0 && z2.s.length === 2);
  const z3 = zOf([]);
  ok('zOf 空', z3.c.length === 0 && z3.s.length === 0);
}
console.log(bad ? '失败 ' + bad : '全部通过 ' + n);
process.exit(bad ? 1 : 0);
