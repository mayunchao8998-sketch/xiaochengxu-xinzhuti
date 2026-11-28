// -*- coding: utf-8 -*-
// 问593（11-05 用户「红色圈住的，加颜色。黄色圈住的，没对齐」，预览通过）：入库页图标加类别色、全页左缘对齐。
// 目标值照 回信-作图-问593-1105.md「给代码的目标值」：
//   染色：gplan／gnew＝--cat-notice #7F78B5，gimp＝--cat-stock #5B8DB8，gpool／gwait＝--cat-occ #C58B52，gexp＝--cat-task #5E9A78；
//         保留玻璃圆底、叠类别色 .32→.16 两层（预先算成 rgba），白玻璃 .66→.38；.lite 实底＝类别色 20% 混白、无模糊无阴影、线条仍彩色。
//   对齐：全页左缘 56（页边 32＋行内 24），顶部第二列 411；两入口之间不画列表分隔线。
// 本演练：①两页 wxss 静态（线色解码、两层染色、玻璃不去、lite 实底色值、对齐规则）且两页逐字一致；
//        ②375 实渲量左缘（大入口图标圆／文字、小标题、列表图标圆）与计算样式（染色层、玻璃边、分隔线）；lite 帧量实底色；
//        ③反证：描边回灰、去染色层、去玻璃、lite 回透明、大入口内边距回 32、小标题回 16、分隔线回来，各自必须红。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.UNITSTOCK_LEGACY_NEW = '1';
const { pageHtml } = require('./e5b_expand');
const { launch } = require('./cdp_lib');
const ROOT = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
const CAT = { gplan: '#7F78B5', gnew: '#7F78B5', gimp: '#5B8DB8', gpool: '#C58B52', gwait: '#C58B52', gexp: '#5E9A78' };
const MIX = { '#7F78B5': '#E5E4F0', '#5B8DB8': '#DEE8F1', '#C58B52': '#F3E8DC', '#5E9A78': '#DFEBE4' };   // 20% 混白，手算：0.2×类别色＋0.8×255 四舍五入
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const dec = u => u.indexOf(';base64,') >= 0 ? Buffer.from(u.split(',')[1], 'base64').toString('utf8') : decodeURIComponent(u.split(',')[1]);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// ① 静态
function staticCheck(css, tag, o) {
  let n = 0; const t = (c, m) => { if (!c) n++; if (o) ok(c, m); };
  for (const g of Object.keys(CAT)) {
    const col = CAT[g], [r, gg, b] = rgb(col);
    const m = new RegExp('^\\.page\\.v7\\.v7 \\.mic\\.' + g + '\\{background-image:url\\("([^"]+)"\\)(.*)$', 'm').exec(css);
    const svg = m ? dec(m[1]) : '';
    t(!!m && new RegExp("stroke='" + col + "'", 'i').test(svg) && !/7A7E80/i.test(svg) && /stroke-width='1\.8'/.test(svg), tag + ' .mic.' + g + ' 线色 ' + col + '（不是灰 #7A7E80）');
    t(!!m && m[2].indexOf('linear-gradient(180deg,rgba(' + r + ',' + gg + ',' + b + ',.32),rgba(' + r + ',' + gg + ',' + b + ',.16)),linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.38))') >= 0, tag + ' .mic.' + g + ' 叠两层：类别色 .32→.16 ＋ 白玻璃 .66→.38');
    // 问594（11-06）：lite 不再重复内嵌 SVG，改为沿用非 lite 规则的图标层、把两层渐变尺寸置 0 0（主包体积闸）。只换写法，判据不变：
    //   线条颜色仍从上面非 lite 规则的 SVG 解码核；lite 规则须整条钉死（图标层尺寸、两渐变层 0 0、实底＝MIX、边＝类别色 38%），且不得另写 background-image／渐变。
    const l = new RegExp('^\\.page\\.v7\\.v7\\.lite \\.mic\\.' + g + '\\{background-size:var\\(--isz,36rpx\\) var\\(--isz,36rpx\\),0 0,0 0;background-color:([^;]+);border:1rpx solid rgba\\(' + r + ',' + gg + ',' + b + ',\\.38\\);\\}$', 'm').exec(css);
    const lAll = css.split('\n').filter(x => x.indexOf('.page.v7.v7.lite .mic.' + g + '{') >= 0 || x.indexOf('.page.v7.v7.lite .mic.' + g + ',') >= 0).join('\n');
    t(!!l && !!m && l[1].toUpperCase() === MIX[col] && new RegExp("stroke='" + col + "'", 'i').test(svg) && !/background-image|linear-gradient/.test(lAll), tag + ' .lite .mic.' + g + ' 实底 ' + MIX[col] + '、边 38%、渐变层置 0、线条仍 ' + col);
  }
  t(/^\.page\.v7\.v7 \.mic,\.page\.v7\.v7 \.hero2 \.mrow\.big \.mic\{ border:1rpx solid var\(--white-a9\); box-shadow:var\(--sh-glass\),var\(--sh-float\); -webkit-backdrop-filter:blur\(16px\); backdrop-filter:blur\(16px\); filter:none; \}$/m.test(css), tag + ' 图标保留玻璃圆底（白边、玻璃阴影、模糊），不再去底');
  t(!/\.page\.v7\.v7 \.mic[^{]*\{[^}]*background-color:transparent; border:0; box-shadow:none/.test(css), tag + ' 没有残留「去底」那条');
  t(/^\.page\.v7\.v7\.lite \.mic\{ box-shadow:none; -webkit-backdrop-filter:none; backdrop-filter:none; \}$/m.test(css), tag + ' .lite 图标无模糊无阴影');
  t(/^\.page\.v7\.v7 \.hero2 \.mrow\.big\{ padding:24rpx; flex-direction:column; align-items:flex-start; justify-content:flex-start; gap:16rpx; height:auto; \}$/m.test(css), tag + ' 顶部两入口：四边 24、竖排左对齐、gap 16、去定高');
  t(/^\.page\.v7\.v7 \.hero2 \.mrow \+ \.mrow::before\{ display:none; \}$/m.test(css), tag + ' 两入口之间不吃列表分隔线');
  t(/^\.page\.v7\.v7 \.gh\{ padding-left:24rpx; \}$/m.test(css), tag + ' 小标题左内边距 24');
  t(!/color-mix/.test(css), tag + ' 没用 color-mix');
  return n;
}

// ② 实渲
const MEASURE = `(() => {
  const L = e => Math.round(e.getBoundingClientRect().left), cs = (e, p) => getComputedStyle(e, p || null);
  const big = [...document.querySelectorAll('.hero2 .mrow.big')], list = [...document.querySelectorAll('.mcards .mrow:not(.big)')];
  return JSON.stringify({
    bigIc: big.map(b => L(b.querySelector('.mic'))), bigMt: big.map(b => L(b.querySelector('.mt'))),
    gh: [...document.querySelectorAll('.mcards .gh')].map(e => L(e) + parseFloat(cs(e).paddingLeft)),
    listIc: list.map(r => L(r.querySelector('.mic'))),
    bigBefore: big.slice(1).map(b => cs(b, '::before').display + '|' + cs(b, '::before').content),
    mics: [...document.querySelectorAll('.mcards .mic')].map(e => ({ c: e.className, bi: cs(e).backgroundImage, bc: cs(e).backgroundColor, bz: cs(e).backgroundSize, bw: cs(e).borderTopWidth, bs: cs(e).boxShadow, bf: cs(e).backdropFilter || cs(e).webkitBackdropFilter })),
    bigH: big.map(b => Math.round(b.getBoundingClientRect().height))
  });
})()`;
async function renderCheck(b, html, lite, o) {
  let n = 0; const t = (c, m) => { if (!c) n++; if (o) ok(c, m); };
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd5930-')), f = path.join(tmp, 'p.html');
  fs.writeFileSync(f, html);
  const pg = await b.page(750, 1700);
  let r;
  try { await pg.load(f, 300); r = JSON.parse(await pg.eval(MEASURE)); } finally { try { await pg.close(); } catch (e) {} fs.rmSync(tmp, { recursive: true, force: true }); }
  const tag = lite ? '[lite]' : '[玻璃]';
  t(r.bigIc.length === 2 && r.bigIc[0] === 56 && r.bigIc[1] === 411, tag + ' 顶部两入口图标圆左缘 56／411（' + r.bigIc.join('／') + '）');
  t(r.bigMt.length === 2 && r.bigMt[0] === 56 && r.bigMt[1] === 411, tag + ' 顶部两入口文字左缘 56／411（' + r.bigMt.join('／') + '）');
  t(r.gh.length >= 2 && r.gh.every(x => x === 56), tag + ' 小标题文字左缘 56（' + r.gh.join('／') + '）');
  t(r.listIc.length === 6 && r.listIc.every(x => x === 56), tag + ' 列表六行图标圆左缘 56（' + r.listIc.join('／') + '）');
  t(r.bigBefore.length === 1 && /^none\|/.test(r.bigBefore[0]), tag + ' 第二个大入口上方没有分隔线（' + r.bigBefore.join('') + '）');
  t(r.bigH.length === 2 && r.bigH[0] === r.bigH[1] && r.bigH.every(h => h >= 88 && h !== 200), tag + ' 大入口不再定高 200，热区 ≥ 88（' + r.bigH.join('／') + '）');
  t(r.mics.length === 8, tag + ' 八枚图标都渲染出来（' + r.mics.length + '）');
  for (const m of r.mics) {
    const g = (m.c.match(/\bg\w+/) || [''])[0], col = CAT[g], [R, G, B] = col ? rgb(col) : [0, 0, 0];
    const strokeOk = (() => { const u = (/url\("([^"]+)"\)/.exec(m.bi) || [])[1]; return !!u && new RegExp("stroke='" + col + "'", 'i').test(dec(u)); })();
    if (!lite) {
      t(strokeOk && m.bi.indexOf('rgba(' + R + ', ' + G + ', ' + B + ', 0.32)') >= 0 && m.bi.indexOf('rgba(' + R + ', ' + G + ', ' + B + ', 0.16)') >= 0 && /rgba\(255, 255, 255, 0\.66\)/.test(m.bi), tag + ' .' + g + ' 实渲：线色 ' + col + '＋类别色两层＋白玻璃');
      t(m.bw === '1px' && m.bs !== 'none' && /blur/.test(m.bf || ''), tag + ' .' + g + ' 实渲：玻璃白边、阴影、模糊都在');
    } else {
      const [mr, mg, mb] = rgb(MIX[col] || '#000000');
      t(strokeOk && m.bc === 'rgb(' + mr + ', ' + mg + ', ' + mb + ')' && m.bs === 'none' && !/blur/.test(m.bf || ''), tag + ' .' + g + ' 实渲：实底 ' + MIX[col] + '、线色 ' + col + '、无阴影无模糊');
      t(/, 0px 0px, 0px 0px$/.test(m.bz || '') && !/^0px 0px/.test(m.bz || ''), tag + ' .' + g + ' 实渲：两渐变层尺寸 0、图标层不为 0（' + m.bz + '）');
    }
  }
  return n;
}

function pageData(lite) {
  return { lite, canPlan: true, canInImport: true, canManual: true, canOutImport: true, canArrival: true, canPlanExport: true, planPool: 3, planExport: 2, showForm: false, formSeen: false, isSalesView: false, segK: false, fromSettle: false };
}
const htmlOf = lite => pageHtml('pages/add-tool/index', pageData(lite), true) + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>';

(async () => {
  console.log('问593 入库页图标加色、左缘对齐');
  const A = fs.readFileSync(path.join(ROOT, 'pages/add/index.wxss'), 'utf8'), T = fs.readFileSync(path.join(ROOT, 'pages/add-tool/index.wxss'), 'utf8');
  ok(A === T, 'pages/add 与 pages/add-tool 两页 wxss 逐字一致（pgmod 已重生成）');
  staticCheck(A, 'add', true); staticCheck(T, 'add-tool', true);
  const b = await launch();
  try {
    const H0 = htmlOf(false), H1 = htmlOf(true);
    await renderCheck(b, H0, false, true);
    await renderCheck(b, H1, true, true);
    console.log('反证：');
    const gray = (() => { const m = /^\.page\.v7\.v7 \.mic\.gimp\{background-image:url\("data:image\/svg\+xml;base64,([^"]+)"\)/m.exec(A); return m ? m[1] : null; })();
    const grayB64 = gray && Buffer.from(Buffer.from(gray, 'base64').toString('utf8').replace("stroke='#5B8DB8'", "stroke='#7A7E80'")).toString('base64');
    const S = [   // 静态反证：改 wxss 原文
      ['X1 导入图标描边回灰', s => gray && s.replace(gray, grayB64)],
      ['X2 去掉类别色两层', s => s.replace('linear-gradient(180deg,rgba(127,120,181,.32),rgba(127,120,181,.16)),', '')],
      ['X3 lite 实底换透明', s => s.replace(/(\.page\.v7\.v7\.lite \.mic\.gexp\{[^\n]*background-color:)#DFEBE4/, '$1transparent')],
      ['X3b lite 渐变层不置 0', s => s.replace(/(\.page\.v7\.v7\.lite \.mic\.gplan\{background-size:[^;]*?\)),0 0,0 0;/, '$1;')],
      ['X3c lite 另写回渐变底', s => s.replace('.page.v7.v7.lite .mic.gwait{', '.page.v7.v7.lite .mic.gwait{background-image:linear-gradient(#fff,#fff);')],
      ['X4 大入口回 padding 24/32＋定高 200', s => s.replace('.page.v7.v7 .hero2 .mrow.big{ padding:24rpx;', '.page.v7.v7 .hero2 .mrow.big{ padding:24rpx 32rpx;').replace('gap:16rpx; height:auto; }', 'gap:16rpx; height:200rpx; }')],
    ];
    for (const [name, f] of S) { const s2 = f(A); ok(!!s2 && s2 !== A && staticCheck(s2, 'add', false) > 0, name + '：静态红'); }
    const R = [   // 实渲反证：改渲染页里的样式（rpx 已换 px）
      ['X5 描边回灰（实渲）', false, h => gray && h.split(gray).join(grayB64)],
      ['X6 去玻璃（回到 border:0／无阴影）', false, h => h.replace('.page.v7.v7 .mic,.page.v7.v7 .hero2 .mrow.big .mic{ border:1px solid var(--white-a9);', '.page.v7.v7 .mic,.page.v7.v7 .hero2 .mrow.big .mic{ border:0; box-shadow:none!important;')],
      ['X7 大入口内边距回 32（左缘 64）', false, h => h.replace('.page.v7.v7 .hero2 .mrow.big{ padding:24px;', '.page.v7.v7 .hero2 .mrow.big{ padding:24px 32px;')],
      ['X8 小标题回 16（左缘 48）', false, h => h.replace('.page.v7.v7 .gh{ padding-left:24px; }', '')],
      ['X9 两入口之间分隔线回来', false, h => h.replace('.page.v7.v7 .hero2 .mrow + .mrow::before{ display:none; }', '')],
      ['X10 lite 实底换透明（实渲）', true, h => h.replace(/(\.page\.v7\.v7\.lite \.mic\.gpool\{[^\n]*background-color:)#F3E8DC/, '$1transparent')],
      ['X11 lite 渐变层不置 0（实渲）', true, h => h.replace(/(\.page\.v7\.v7\.lite \.mic\.gimp\{background-size:[^;]*?\)),0 0,0 0;/, '$1;')],
    ];
    for (const [name, lite, f] of R) { const h = lite ? H1 : H0, h2 = f(h); let n = 0; if (h2 && h2 !== h) n = await renderCheck(b, h2, lite, false); ok(!!h2 && h2 !== h && n > 0, name + (h2 && h2 !== h ? '：红 ' + n + ' 条' : '：锚点找不到')); }
  } finally { await b.close(); }
  console.log(bad ? '✗ d5930 红 ' + bad + ' 条' : '✅ d5930 全过（两页静态＋玻璃/lite 实渲＋左缘 56/411＋反证 13 条）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
