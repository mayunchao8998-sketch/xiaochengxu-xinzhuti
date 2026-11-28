// K 系列预览覆盖层：只用于出预览图，往渲染出的 HTML 末尾追加 <style>，不改正式 wxss/wxml。
// 青瓷渐变（问029 追加，标准见 scratchpad/青瓷渐变-标准.md）：底＝158deg 青瓷 .34→.17→白，叠径向高光；不用实青、不用白字压青底。
// 胶囊＝V2-17 四层配方（app.wxss 522～530 行）：上半高光层＋::after 两侧亮边（mask 渐隐）＋多层阴影＋底色（主＝青瓷渐变，次＝白玻璃）。
// lite＝降级帧：实色浅染、无模糊无光泽（V2-17 .lite 的 --af:none，亮边不画）。
const SCHEME = {
  B: { name: '青瓷渐变',
    gp: 'linear-gradient(158deg,rgba(92,170,172,.34) 0%,rgba(66,146,150,.17) 52%,rgba(255,255,255,.40) 100%)',
    gs: 'linear-gradient(158deg,rgba(92,170,172,.26) 0%,rgba(66,146,150,.12) 52%,rgba(255,255,255,.42) 100%)',
    gf: 'linear-gradient(158deg,rgba(92,170,172,.22) 0%,rgba(66,146,150,.11) 52%,rgba(255,255,255,.48) 100%)',
    gc: 'linear-gradient(180deg,rgba(252,252,250,.72),rgba(244,246,246,.46))',
    ink: '#1F5A5C', ink2: '#3E5A4A', glow: 'rgba(48,120,124,.22)', ring: 'rgba(66,146,150,.42)',
    lp: '#CDE5E4', ls: '#E1F0EF', lc: '#F7F9F9', lfog: '#EAF2F2', ledge: 'rgba(24,88,92,.32)' },
};
const SHEEN = 'linear-gradient(105deg,transparent 38%,rgba(255,255,255,.66) 50%,transparent 62%) 150% 0/250% 100% no-repeat';
const HLP = 'linear-gradient(180deg,rgba(255,255,255,.34),rgba(255,255,255,0) 54%) 2rpx 2rpx/calc(100% - 4rpx) 100% no-repeat';
const HLW = 'linear-gradient(180deg,rgba(255,255,255,.80),rgba(255,255,255,0) 50%) 2rpx 2rpx/calc(100% - 4rpx) 100% no-repeat';
const RH = 'radial-gradient(120% 90% at 16% 0%,rgba(255,255,255,.42),rgba(255,255,255,0) 62%)';
const MASK = '-webkit-mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,1) 30%,rgba(0,0,0,1) 70%,transparent 100%);mask-image:linear-gradient(180deg,transparent 0,rgba(0,0,0,1) 30%,rgba(0,0,0,1) 70%,transparent 100%)';
const BF = 'backdrop-filter:blur(14px) saturate(1.2);-webkit-backdrop-filter:blur(14px) saturate(1.2)';
// 四层底：SHEEN 扫光层固定在第一层，ksheen 动画按四层写
const bgOf = (tier) => tier === 'c' ? `${SHEEN},${HLW},${RH},var(--kgc)` : `${SHEEN},${HLP},${RH},var(--kg${tier})`;
const shOf = (tier) => tier === 'c'
  ? 'inset 0 3rpx 0 rgba(255,255,255,.95),inset 0 -2rpx 0 rgba(60,76,68,.18),inset 0 0 0 2rpx rgba(255,255,255,.7),0 12rpx 28rpx rgba(30,36,40,.12),0 2rpx 4rpx rgba(30,36,40,.08)'
  : tier === 'p'
    ? 'inset 0 3rpx 0 rgba(255,255,255,.55),inset 0 -2rpx 0 rgba(31,90,92,.20),inset 0 0 0 2rpx var(--kring),0 12rpx 28rpx var(--kglow),0 2rpx 4rpx rgba(30,36,40,.08)'
    : 'inset 0 3rpx 0 rgba(255,255,255,.7),inset 0 -2rpx 0 rgba(31,90,92,.14),inset 0 0 0 2rpx rgba(255,255,255,.7),0 12rpx 28rpx var(--kglow),0 2rpx 4rpx rgba(30,36,40,.08)';
const colOf = tier => tier === 'c' ? 'var(--kink2)' : 'var(--kink)';
// 胶囊本体声明（tier：p 主、s 选中、c 次）
const capDecl = tier => `isolation:isolate;overflow:hidden;text-shadow:none!important;color:${colOf(tier)}!important;background:${bgOf(tier)}!important;box-shadow:${shOf(tier)}!important;${BF}`;
// ::after 两侧亮边（V2-17 第 2 层）
const edgeDecl = tier => `display:block;content:'';position:absolute;z-index:-1;left:0;top:0;right:0;bottom:0;width:auto;height:auto;transform:none;border-radius:inherit;pointer-events:none;box-shadow:inset 8rpx 0 8rpx -6rpx rgba(255,255,255,.95),inset -8rpx 0 8rpx -6rpx rgba(255,255,255,.95),inset 0 -12rpx 16rpx -12rpx ${tier === 'c' ? 'rgba(60,76,68,.18)' : 'rgba(255,255,255,.35)'};${MASK}`;
const tok = s => `/*K*/body{--kgp:${s.gp};--kgs:${s.gs};--kgf:${s.gf};--kgc:${s.gc};--kink:${s.ink};--kink2:${s.ink2};--kglow:${s.glow};--kring:${s.ring};}`;
const EDGE = 'inset 0 1.5px 0 rgba(255,255,255,.82),inset 0 0 0 1px rgba(255,255,255,.44)';
const join = (P, arr, suf) => arr.map(x => `${P} ${x}${suf || ''}`).join(',');

function glass(sc) {
  const P = 'body .page.v8';
  const SEC = ['.pl', '.qp.imp', '.shcap .cap', '.excap', '.fb', '.rs .r'];
  const PRI = ['.tbtn', '.shb', '.fb.pri', '.rembtn'];
  const SELD = ['.rs .r.on', '.tst.st-stuck'];
  return `${tok(sc)}
@keyframes kpop{0%{transform:scale(.94);opacity:0}55%{transform:scale(1.03);opacity:1}100%{transform:scale(1);opacity:1}}
@keyframes kpress{0%{transform:scale(1)}35%{transform:scale(.96)}100%{transform:scale(1)}}
@keyframes ksheen{0%{background-position-x:150%,2rpx,0,0}100%{background-position-x:-50%,2rpx,0,0}}
@keyframes kslide{0%{transform:translateX(var(--kfrom,0)) scaleX(.9)}60%{transform:translateX(calc(var(--kfrom,0) * -.06)) scaleX(1.08)}100%{transform:translateX(0) scaleX(1)}}
/* K01 分段滑块：槽内玻璃；滑块是 .sg.on::before（选中档青瓷渐变），::after 画两侧亮边，二者随选中平移 */
${P} .segs{background:linear-gradient(180deg,rgba(118,112,104,.12),rgba(118,112,104,.06))!important;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.7),inset 0 0 0 1px rgba(255,255,255,.5)!important}
${P} .sg{position:relative;z-index:0;height:56rpx!important;margin:0!important;border-radius:28rpx!important}
${P} .sg.on{background:transparent!important;box-shadow:none!important;color:var(--kink)!important}
${P} .sg.on::before{content:'';position:absolute;left:0;right:0;top:0;bottom:0;z-index:-1;border-radius:28rpx;background:${bgOf('s')};box-shadow:${shOf('s')};${BF}}
${P} .sg.on::after{${edgeDecl('p')};border-radius:28rpx}
/* K-B 次级胶囊：白玻璃（V2-17 次级），深绿字 */
:where(${join(P, SEC)}){position:relative}
${join(P, SEC)}{${capDecl('c')}}
${join(P, SEC, '::after')}{${edgeDecl('c')}}
/* 图标圆 .ic：图标是元素自己的背景图，玻璃层放 ::before（在元素背景之下），亮边放 ::after，不用 background 简写，免得抹掉图标 */
${P} .ic{position:relative;border-radius:50%!important}
${P} .ic::before{content:'';position:absolute;left:0;top:0;right:0;bottom:0;z-index:-1;border-radius:50%;pointer-events:none;background:${bgOf('c')};box-shadow:${shOf('c')};${BF}}
${P} .ic::after{${edgeDecl('c')}}
${P} .ic.on::before{background:${bgOf('s')};box-shadow:${shOf('s')}}
${P} .ic.on::after{${edgeDecl('p')}}
/* 选中档：青瓷浅渐变（比主按钮淡） */
:where(${join(P, SELD)}){position:relative}
${join(P, SELD)}{${capDecl('s')}}
${join(P, SELD, '::after')}{${edgeDecl('p')}}
${P} .tst.st-stuck{overflow:visible;backdrop-filter:blur(16px) saturate(1.25);-webkit-backdrop-filter:blur(16px) saturate(1.25)}
${P} .st-stuck .tsd{border-color:var(--kink)!important;color:var(--kink)!important;background:rgba(255,255,255,.55)}
${P} .st-stuck .tsn{color:var(--kink)!important}
/* K-D / K-E 主按钮：青瓷渐变＋2px 青瓷描边、深青字，不靠加深底色 */
:where(${join(P, PRI)}){position:relative}
${join(P, PRI)}{${capDecl('p')}}
${join(P, PRI, '::after')}{${edgeDecl('p')}}
/* K08 库存卡：去米黄，换青瓷浅渐变玻璃；卡内数格保留，近无色玻璃（问039） */
${P} .sc-sand{background:${SHEEN},${RH},var(--kgf)!important}
${P} .scg{background:${SHEEN},linear-gradient(180deg,rgba(255,255,255,.46),rgba(238,244,244,.30))!important;box-shadow:${EDGE},0 2px 8px rgba(40,50,52,.06)!important}
/* K06/K05 勾选圆：选中＝青瓷浅渐变＋青瓷环，深青勾；不用白勾 */
${P} .pkc{position:relative;background:rgba(255,255,255,.4)!important;border:1.5px solid rgba(40,70,72,.38)!important}
${P} .pkc.on{background:${SHEEN},${RH},var(--kgs)!important;border:1px solid var(--kring)!important;box-shadow:inset 0 1.5px 0 rgba(255,255,255,.9),0 3px 8px var(--kglow)!important}
${P} .pkc.on::after{content:'';position:absolute;left:12rpx;top:5rpx;width:9rpx;height:18rpx;border:solid var(--kink);border-width:0 3.5rpx 3.5rpx 0;transform:rotate(45deg)}
/* K06 日期段：数字不许拆行，窄列缩字号＋首列放宽 */
${P} .fcd .nmv.fp{white-space:nowrap!important;word-break:keep-all!important}
${P} .fcd .nmg .nmc:first-child{flex:1.9!important}
`;
}
function lite(sc) {
  const P = 'body .page.v8.lite';
  const E = `border:.5px solid ${sc.ledge}!important;box-shadow:none!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important`;
  const SEC = ['.pl', '.qp.imp', '.shcap .cap', '.excap', '.fb', '.rs .r'];
  return `
@keyframes kfade{0%{opacity:0;transform:translateY(4px)}100%{opacity:1;transform:translateY(0)}}
${P} .segs{background:#EFEDEA!important;border:.5px solid #D6D4CD!important;box-shadow:none!important}
${P} .sg{position:relative;z-index:0;height:56rpx!important;margin:0!important;border-radius:28rpx!important}
${P} .sg.on{background:${sc.ls}!important;color:${sc.ink}!important;${E}}
${P} .sg.on::before,${P} .sg.on::after{display:none}
${SEC.map(x => `${P} ${x}`).join(',')}{color:${sc.ink2}!important;background:${sc.lc}!important;${E}}
${SEC.map(x => `${P} ${x}::after`).join(',')}{display:none}
${P} .ic{background-color:${sc.lc};border-radius:50%!important}
${P} .tst.st-stuck{background:${sc.ls}!important;${E}}
${P} .st-stuck .tsd{border-color:${sc.ink}!important;color:${sc.ink}!important;background:#fff}
${P} .st-stuck .tsn{color:${sc.ink}!important}
${P} .tbtn,${P} .shb,${P} .fb.pri,${P} .rembtn{color:${sc.ink}!important;background:${sc.lp}!important;${E};border:1px solid ${sc.ring}!important}
${P} .tbtn::after,${P} .shb::after,${P} .fb.pri::after,${P} .rembtn::after{display:none}
${P} .rs .r.on{color:${sc.ink}!important;background:${sc.ls}!important;${E}}
${P} .pkc{position:relative;background:#fff!important;border:1.5px solid ${sc.ink}!important}
${P} .pkc.on{background:${sc.lp}!important;border-color:${sc.ink}!important}
${P} .pkc.on::after{content:'';position:absolute;left:12rpx;top:5rpx;width:9rpx;height:18rpx;border:solid ${sc.ink};border-width:0 3.5rpx 3.5rpx 0;transform:rotate(45deg)}
${P} .sc-sand{background:${sc.lfog}!important}
${P} .scg{background:${sc.lc}!important;box-shadow:0 0 0 .5px ${sc.ledge}!important}
${P} .fcd .nmv.fp{white-space:nowrap!important;word-break:keep-all!important}
${P} .fcd .nmg .nmc:first-child{flex:1.9!important}
`;
}
// 动效分帧：t 为动画进行到的秒数（负延迟＋暂停＝确定性静帧）。targets 选择器列表，kind: pop / press / slide / sheen / lite
function motion(kind, targets, t, extra) {
  const T = targets.join(',');
  if (kind === 'pop') return `${T}{animation:kpop .5s cubic-bezier(.2,.9,.3,1.2) both paused!important;animation-delay:-${t}s!important}`;
  if (kind === 'press') return `${T}{animation:kpress .3s ease-out both paused!important;animation-delay:-${t}s!important}`;
  if (kind === 'sheen') return `${T}{animation:ksheen .6s ease-out both paused!important;animation-delay:-${t}s!important}`;
  if (kind === 'slide') return `${T}{animation:kslide .5s cubic-bezier(.2,.9,.3,1.15) both paused!important;animation-delay:-${t}s!important;${extra || ''}}`;
  if (kind === 'lite') return `${T}{animation:kfade .25s ease-out both paused!important;animation-delay:-${t}s!important}`;
  return '';
}
const px = f => (...a) => f(...a).replace(/rpx/g, 'px');
module.exports = { SCHEME, glass: px(glass), lite: px(lite), motion };
// 他页子号覆盖：sel 是控件类选择器（逗号分隔，每个已展开成 .a.b），els 同序。主按钮＝青瓷渐变＋青瓷描边；S＝选中档；FOG＝雾档；均带 V2-17 四层。
function sub(sc, sel, kind) {
  const sels = sel.split(',').map(s => 'body ' + s);
  const tier = kind === 'S' ? 's' : kind === 'FOG' ? 'f' : kind === 'C' ? 'c' : 'p';
  const bg = tier === 'f' ? `${SHEEN},${HLP},${RH},var(--kgf)` : bgOf(tier);
  const sh = tier === 'f' ? 'inset 0 3rpx 0 rgba(255,255,255,.7),inset 0 -2rpx 0 rgba(31,90,92,.12),inset 0 0 0 2rpx rgba(255,255,255,.6),0 12rpx 28rpx rgba(40,50,52,.10),0 2rpx 4rpx rgba(30,36,40,.08)' : shOf(tier);
  const out = `${tok(sc)}\n:where(${sels.join(',')}){position:relative}\n${sels.join(',')}{isolation:isolate;overflow:hidden;text-shadow:none!important;border:none!important;outline:none!important;color:var(--kink)!important;background:${bg}!important;box-shadow:${sh}!important;${BF}}\n${sels.map(s => s + '::after').join(',')}{${edgeDecl(tier === 'c' ? 'c' : 'p')}}\n`;
  return kind === 'S' || kind === 'FOG' ? out : out + `${sels.map(s => s + '::before').join(',')}{display:none!important}\n`;
}
module.exports.sub = sub;
