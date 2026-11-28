// -*- coding: utf-8 -*-
// d6200 · 问829（输入条不许变上下两行、无放大角）／问832（顶栏不被上滚内容压）／问833（点输入框键盘弹出又收回）静态＋行为钉。只加严；每条带反证（撤掉修复必须变红）。
const fs = require('fs'), path = require('path');
const AI = path.join(__dirname, '..', 'miniprogram/pages/aiask');
const rd = f => fs.readFileSync(path.join(AI, f), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
function suite(JS, WXML, WXSS, tag) {
  const R = [];
  const t = (c, m) => R.push([c, tag + m]);
  // 问829：barMultiOf 行为——「你好」原生报 2 行也不切多行；真换行符、真装不下才多行；清空即复位
  const i = JS.indexOf('  barMultiOf(text, lc) {'); const body = i < 0 ? '' : JS.slice(i, JS.indexOf('\n  },', i) + 5);
  let f = null; try { f = new Function('wx', 'return { barMultiOf: function' + body.replace(/^\s*barMultiOf/, '') .replace(/\n  \},$/, '\n  }') + ' };')({ getWindowInfo: () => ({ windowWidth: 375 }) }).barMultiOf; } catch (e) {}
  const call = (txt, lc, cur) => f ? f.call({ data: { barMulti: !!cur } }, txt, lc) : null;
  t(f && call('你好', 2, false) === false && call('你好', 2, true) === false, '「你好」原生报 2 行也不进多行态（单行细条，无放大角）');
  t(f && call('', 2, true) === false, '输入清空即复位');
  t(f && call('第一行\n第二行', 1, false) === true, '有换行符＝多行');
  t(f && call('三级螺纹二十五还剩几吨再按客户拆开看一看库存够不够', 2, false) === true && call('三级螺纹二十五还剩几吨再按客户拆开看一看库存够不够', 1, false) === false, '真装不下才信原生 lineCount');
  t(/onLineChange\(\) \{[^\n]*this\.barMultiOf\(/.test(JS) && /onInput\(e\) \{[^\n]*this\.barMultiOf\(/.test(JS), 'onLineChange／onInput 都走 barMultiOf');
  t(!/barMulti: n > 1 \}/.test(JS), '不再直接 barMulti: n > 1');
  t(/\.fsx\{[^}]*position:absolute/.test(WXSS) && /class="fsx"[^>]*wx:if|wx:if="\{\{fx\.full && barMulti && input/.test(WXML), '放大角只在 barMulti 且有字时出');
  // 问833：聚焦保护
  t(/bindfocus="inpFocus"/.test(WXML) && /bindblur="inpBlur"/.test(WXML) && /id="qa-inp"/.test(WXML), '输入框挂 bindfocus／bindblur');
  const tb = JS.slice(JS.indexOf('  toBottom() {'), JS.indexOf('  toBottom() {') + 300);
  t(/this\.inpBusy\(\)/.test(tb), 'toBottom 在聚焦中不滚页面');
  t(/m\.who !== 'me' && this\.inpBusy\(\)/.test(JS), '回答落地的跟随滚动在聚焦中不滚（自己发话仍滚）');
  t(/inpBusy\(\) \{ return \(this\.data\.kbH \|\| 0\) > 0 \|\|/.test(JS), 'inpBusy 同时看键盘高度和聚焦标记');
  // 输入节点不重建：textarea 之上的 wx:if 条件只许 thinking（思考中整条收起，问411）与 cdVoice（切按住说话）与草稿底栏判断；不许出现 kbH／focusIn／input／barMulti／typing／multi
  const ti = WXML.indexOf('id="qa-inp"'); const head = WXML.slice(Math.max(0, ti - 6000), ti);
  const conds = (head.match(/wx:(?:if|elif)="\{\{[^}]*\}\}"/g) || []).slice(-6).join(' ');
  const near = head.slice(head.lastIndexOf('<template name="inbar"') >= 0 ? head.lastIndexOf('<template name="inbar"') : 0);
  t(!/wx:(?:if|elif)="\{\{[^}]*(kbH|focusIn|barMulti|typing|\binput\b)[^}]*\}\}"/.test(near), '输入框所在容器链上没有按 kbH／focusIn／barMulti／typing／input 切换的 wx:if（聚焦后不重建）');
  // 问832：顶栏底垫
  const ssx = ss0 => ss0.replace(/\/\*[\s\S]*?\*\//g, '');
  const X = ssx(WXSS);
  const zOf2 = sel => { const m = new RegExp('(^|\\n)' + sel.replace(/\./g, '\\.') + '\\{[^\\n]*?z-index:\\s*(\\d+)').exec(X); return m ? +m[2] : NaN; };
  // 问855（二次）：顶栏底垫＝与页底同层渐变的三片（0～88% 全不透＝返回钮和胶囊所在区，88～94% 七成，94～100% 三成），不用 mask／backdrop-filter／单色
  const rule = sel => { const m = new RegExp('(^|\\n)' + sel.replace(/\./g, '\\.') + '\\{[^\\n]*').exec(X); return m ? m[0] : ''; };
  t(/height:88%/.test(rule('.npw')) && /top:88%; height:6%/.test(rule('.npw.s1')) && /top:94%; height:6%/.test(rule('.npw.s2')) && /\.nav\.nsc \.npw\.s1\{ opacity:\.7; \}/.test(X) && /\.nav\.nsc \.npw\.s2\{ opacity:\.3; \}/.test(X), '顶栏底垫到 88% 全不透（返回钮与胶囊所在区）、其后 88～94% 七成、94～100% 三成（问855，无硬边）');
  t(!/mask-image|backdrop-filter/.test(rule('.npw')) && !/rgba\(243,241,236|#F3F1EC/i.test(X.match(/\.npw[^\n]*/g).join('')), '顶栏底垫不靠 mask／backdrop-filter，也不用单色 #F3F1EC（问855 二次：色带边）');
  const base = 'linear-gradient(165deg, #F2F0EC 0%, #EAE7E2 58%, #E3DFD8 100%)';
  t(rule('.npg, .fpg').indexOf(base) > 0 && /height:100vh/.test(rule('.npg, .fpg')), '底垫渐变与页底 .bglow 的基底渐变逐字相同、同为整屏高（问855 二次：与页底同层）');
  t(/class="npw"><view class="npg" style="transform:translate3d\(\{\{gx\}\}rpx,\{\{gy\}\}rpx,0\)"><view class="bgin"><\/view>/.test(WXML) && (WXML.match(/class="npg"/g) || []).length === 3, '顶栏底垫三片都带页底同样的倾斜位移和 .bgin 光斑');
  t(/(^|\n)\.fpw\{ position:fixed; left:0; right:0; bottom:0; height:calc\(64rpx \+ env\(safe-area-inset-bottom\)\); z-index:19;/.test(X) && /class="fpw"/.test(WXML) && zOf2('.fpw') < zOf2('.foot') && zOf2('.fpw') < zOf2('.dockq'), '输入条以下有同页底渐变的固定底垫（高＝64rpx＋安全区），层低于输入条和「内容由AI生成」行（问855 二次）');
  // 问843：返回键右边的装饰光球整个删掉，胶囊位置不动；问844：思考中四边流光盖在顶栏之上
  const sw = wxml => wxml.replace(/<!--[\s\S]*?-->/g, ''), ss = wxss => wxss.replace(/\/\*[\s\S]*?\*\//g, '');
  t(!/norb/.test(sw(WXML)) && !/norb/.test(ss(WXSS)), '返回键右边的装饰光球（.norb 节点和样式）不存在（问670／问843）');
  t(/class="segs segt \{\{narrow \? '' : 'ob'\}\}"/.test(WXML) && /\.nav \.segs\.ob\{ margin-left:104rpx; \}/.test(ss(WXSS)), '页签胶囊位置不动：宽屏 .segs.ob 左距 104rpx 补回光球原占的 88rpx（问411 不跳）');
  const zOf = sel => { const m = new RegExp('(^|\\n)' + sel.replace(/\./g, '\\.') + '\\{[^\\n]*?z-index:\\s*(\\d+)').exec(ss(WXSS)); return m ? +m[2] : NaN; };
  t(zOf('.edge') > zOf('.nav') && zOf('.edge') < 40, '四边流光 z-index（' + zOf('.edge') + '）高于顶栏（' + zOf('.nav') + '）、低于半屏遮罩 40（问844：顶边不再被顶栏盖住）');
  t(/(^|\n)\.edge\{[^\n]*pointer-events:none/.test(ss(WXSS)), '四边流光 pointer-events:none（盖在顶栏上不挡返回钮和胶囊点击）');
  // 问855：页面在顶时顶栏底垫透明（无横线），内容滚进顶栏下（.nav.sc）才显出；仍只在导航栏范围内、不往下伸
  t(/(^|\n)\.npw\{[^\n]*opacity:0;/.test(X) && /(^|\n)\.nav\.nsc \.npw\{ opacity:1; \}/.test(X), '顶栏底垫默认整层透明（opacity:0），仅 .nav.nsc 时显出（问855：页面在顶无横线）');
  t(/(^|\n)\.npw\{ position:absolute; left:0; top:0; right:0; height:88%;/.test(X) && /\.npw\.s2\{ top:94%; height:6%; \}/.test(X), '顶栏底垫三片合起来恰为顶栏高度（0～100%），不往下伸（问800／问855）');
  t(/class="fpw" style="\{\{footPad \? 'height:max\(calc\(64rpx \+ env\(safe-area-inset-bottom\)\), calc\(' \+ footPad \+ 'px - 16rpx\)\)' : ''\}\}"/.test(WXML), '底垫高度随 footPad（输入条上沿到视口底）减 16rpx，盖到输入条上沿；未测到时至少盖到输入条底边（问855 二次：输入条圆角外不露内容）');
  t(!/<view class="nav [^"]*\bsc\b/.test(WXML) && !/\.nav\.sc\b/.test(ss(WXSS)), '顶栏不用全局已有的 .sc 类名（app.wxss 的 .sc 自带 border-bottom，会在顶栏下缘画出一道线）');
  t(/<view class="nav \{\{navSc \? 'nsc' : ''\}\}"/.test(WXML), '顶栏节点按 navSc 带 .nsc 类');
  t(/const sc = top > 2;[\s\S]{0,160}this\.data\.navSc[\s\S]{0,60}setData\(\{ navSc: sc \}\)/.test(JS) && /navSc: false/.test(JS), '页面滚动里按 scrollTop>2 切 navSc，且只在变化时 setData；初值 false');
  return R;
}
const JS = rd('index.js'), WXML = rd('index.wxml'), WXSS = rd('index.wxss');
suite(JS, WXML, WXSS, '').forEach(([c, m]) => ok(c, m));
// 反证：撤掉修复，对应条必须红
const cases = [
  ['JS', s => s.replace('if (est <= 0.75 * (w * 2 - 336)) return false;', ''), '去掉短文本判定'],
  ['JS', s => s.replace(/this\.barMultiOf\(this\.data\.input, n\)/g, 'n > 1'), 'lineCount 直通'],
  ['JS', s => s.replace('if (this.inpBusy()) return;   // 问787／问833', '// '), 'toBottom 不拦'],
  ['WXML', s => s.replace(' bindfocus="inpFocus"', ''), '去掉 bindfocus'],
  ['WXML', s => s.replace('<view class="bar {{down', '<block wx:if="{{!kbH}}"><view class="bar {{down'), 'bar 按 kbH 切 wx:if'],
  ['WXSS', s => s.replace('right:0; height:88%;', 'right:0; height:64%;'), '顶栏底垫全不透区退回 64%'],
  ['WXSS', s => s.replace('.nav.nsc .npw.s1{ opacity:.7; }', ''), '底垫渐隐第一段去掉（硬边）'],
  ['WXSS', s => s.replace('.npg, .fpg{ position:absolute; left:0; width:100%; height:100vh; background:linear-gradient(165deg, #F2F0EC 0%', '.npg, .fpg{ position:absolute; left:0; width:100%; height:100vh; background:linear-gradient(165deg, #F3F1EC 0%'), '底垫渐变与页底不一致（色带边）'],
  ['WXSS', s => s.replace('.npg, .fpg{ position:absolute; left:0; width:100%; height:100vh; background:linear-gradient(165deg, #F2F0EC 0%, #EAE7E2 58%, #E3DFD8 100%);', '.npw{ background:#F3F1EC; }\n.npg, .fpg{ position:absolute; left:0; width:100%; height:100vh; background:linear-gradient(165deg, #F2F0EC 0%, #EAE7E2 58%, #E3DFD8 100%);'), '底垫改回单色 #F3F1EC'],
  ['WXML', s => s.replace('<view class="fpw" style=', '<view class="fpx" style='), '去掉输入条以下底垫'],
  ['WXML', s => s.replace("calc(' + footPad + 'px - 16rpx)", "calc(64rpx)"), '底垫高度不随输入条（只盖底边，圆角外露内容）'],
  ['WXSS', s => s.replace('height:calc(64rpx + env(safe-area-inset-bottom)); z-index:19;', 'height:calc(64rpx + env(safe-area-inset-bottom)); z-index:25;'), '底垫层高过输入条（盖住输入条）'],
  ['WXML', s => s.replace('    <view class="segs segt', '    <view class="norb"><view class="pico"></view></view>\n    <view class="segs segt'), '光球节点补回'],
  ['WXSS', s => s + '\n.norb{ width:88rpx; }', '光球样式补回'],
  ['WXSS', s => s.replace('overflow:hidden; opacity:0; transition:opacity 160ms ease; }', 'overflow:hidden; }'), '顶栏底垫默认实底（顶部露横线）'],
  ['WXSS', s => s.replace('.nav.nsc .npw{ opacity:1; }', ''), '滚进后底垫不显出'],
  ['WXML', s => s.replace(" {{navSc ? 'nsc' : ''}}", ''), '顶栏去掉 nsc 类'],
  ['WXML', s => s.replace("navSc ? 'nsc'", "navSc ? 'sc'"), '顶栏类名撞全局 .sc（自带下边线）'],
  ['JS', s => s.replace('const sc = top > 2;', 'const sc = false;'), '滚动不切 navSc'],
  ['WXSS', s => s.replace('.npw.s2{ top:94%; height:6%; }', '.npw.s2{ top:94%; height:60%; }'), '底垫往下伸出顶栏'],
  ['WXSS', s => s.replace('.nav .segs.ob{ margin-left:104rpx; }', ''), '胶囊左距补偿去掉（位置会跳）'],
  ['WXSS', s => s.replace(/(\.edge\{ position:fixed; left:0; right:0; top:0; bottom:0; z-index:)31/, '$119'), '四边流光退回 19（被顶栏盖住）'],
];
cases.forEach(([k, fn, name]) => {
  const a = { JS, WXML, WXSS }; a[k] = fn(a[k]);
  const r = suite(a.JS, a.WXML, a.WXSS, '反证：');
  ok(r.some(([c]) => !c), '反证：' + name + ' → 必须有条报红');
});
console.log(fail ? `❌ d6200 ${fail} 项不对` : `✓ d6200 ${pass} 项全过`); process.exit(fail ? 1 : 0);
