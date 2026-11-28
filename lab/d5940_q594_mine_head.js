// d5940 · 问594 乙（11-05 用户「通过」）「我的」页头部：应收账款单独一条通栏玻璃。问911（用户 11-11「全不要这几个功能了，去掉」）：通知／待办／任务中心三枚胶囊已去，本钉改为「三格不在」＋通栏照旧。
// ①静态（wxml 结构、wxss 尺寸与类别色、lite 实底、4pt 网格）②375 实渲量尺寸（玻璃／无应收／lite）③反证（每条改坏必红）。判据只许更严。
const fs = require('fs'), os = require('os'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
process.env.UNITSTOCK_LEGACY_NEW = '1';
const ROOT = path.join(__dirname, '..', 'miniprogram');
const X = fs.readFileSync(path.join(ROOT, 'pages/mine/index.wxml'), 'utf8'), W = fs.readFileSync(path.join(ROOT, 'pages/mine/index.wxss'), 'utf8');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rule = (t, sel) => { const i = t.indexOf('\n' + sel + '{'); if (i < 0) return ''; return t.slice(i, t.indexOf('}', i) + 1); };
const CAT = { cn: [127, 120, 181, '#F0EFF6'], co: [197, 139, 82, '#F8F1EA'], ct: [94, 154, 120, '#ECF3EF'] };
const GLASS = 'linear-gradient(180deg,rgba(255,255,255,.66),rgba(255,255,255,.38))';
const dec = u => { const m = /base64,([A-Za-z0-9+/=]+)/.exec(u); return m ? Buffer.from(m[1], 'base64').toString('utf8') : decodeURIComponent(u); };

// ① 静态
function stat(x, w, say) {
  let k = 0; const t = (c, m) => { if (!c) k++; if (say) ok(c, m); };
  const head = (x.split('class="mh ')[1] || '').split('<!-- 我的待办')[0];
  const ar = /<view class="mh-ar" wx:if="\{\{bar\.length\}\}"><swiper class="mh-sw" vertical circular="\{\{bar\.length > 1\}\}" autoplay="\{\{bar\.length > 1\}\}" interval="3000"[^>]*>\s*<swiper-item wx:for="\{\{bar\}\}" wx:key="k"><view class="mh-bi" data-k="\{\{item\.k\}\}" bindtap="barTap"><view class="mh-ic"><\/view><text class="mh-bt">\{\{item\.t\}\}<\/text><text class="mh-arr"><text class="zf">[^<]*<\/text><\/text><\/view><\/swiper-item>/.exec(head);
  t(!!ar, '问1258-03 播报条：单行纵向滚动（swiper vertical、三秒一换）、图标＋文字＋右端 ›、整条可点，只在有条目时出');
  t(head.indexOf('class="mh-ar"') >= 0 && !/mh-cells|class="mh-c"|mh-c"|goNotices|goTodoHere|goTaskCenter|通知（条）|待办（笔）|任务中心（项）|应收账款（万元）/.test(head), '问911／问1258-03：头部只有身份卡和播报条，三格不在、固定应收通栏已去');
  // wxss
  const a = rule(w, '.mh-ar');
  t(/height:96rpx/.test(a) && /margin-top:48rpx/.test(a) && /border-radius:32rpx/.test(a) && /backdrop-filter:blur/.test(a) && /box-shadow:var\(--sh-glass\)/.test(a) && !/linear-gradient/.test(a), '.mh-ar：高 96、与身份卡隔 48、圆角 32、低填充液态玻璃（模糊＋内侧高光），不叠渐变底色');
  const ic = rule(w, '.mh-ic');
  t(/width:40rpx/.test(ic) && /height:40rpx/.test(ic) && /stroke=%22%234A4F55%22/.test(ic), '.mh-ic：40 喇叭图标、线色 #4A4F55');
  t(/\n\.mh-bt\{[^}]*font-size:var\(--fs-2\)[^}]*color:#26282B[^}]*white-space:nowrap/.test(w) && /\n\.mh-sw\{ height:96rpx; \}/.test(w) && /\n\.mh-bi\{[^}]*height:96rpx[^}]*padding:0 24rpx/.test(w), '播报文字 28、#26282B、单行；swiper 与条目高 96、内距 24');
  t(/\n\.mh-ar \.mh-arr\{[^}]*flex-shrink:0/.test(w), '› 贴右端不被挤');
  t(!/\.mh-cells|\.mh-c\b|\.mh-c\{|\.cn\.mh-c|\.co\.mh-c|\.ct\.mh-c/.test(w), '问911：三格的样式（.mh-cells／.mh-c／类别色）不留死样式');
  t(/\n\.mh\.lite \.mh-ar\{ box-shadow:none; \}/.test(w) && /\n\.mh\.lite \.mh-ar\{ background:#FAF8F4;/.test(w), '.lite 播报条实底、无投影');
  const px = [a, ic.replace(/url\("[^"]+"\)/, '')].join('').match(/\d+rpx/g) || [];
  t(px.length > 6 && px.every(v => v === '1rpx' || parseInt(v) % 4 === 0), '播报条新规则 rpx 走 4pt 网格（边线 1rpx、内侧高光 4rpx 除外无其他）');
  return k;
}
stat(X, W, true);

// ② 375 实渲
const MEASURE = `(() => {
  const R = e => e && e.getBoundingClientRect(), cs = (e, p) => getComputedStyle(e, p || null);
  const ar = document.querySelector('.mh-ar'), cells = document.querySelectorAll('.mh-cells,.mh-c').length, cd = document.querySelector('.mh-card'), nm = document.querySelector('.mh-nm, .mh-name') ;
  return JSON.stringify({
    ar: ar ? { h: Math.round(R(ar).height), w: Math.round(R(ar).width), l: Math.round(R(ar).left), n: parseFloat(cs(ar.querySelector('.mh-bt')).fontSize), arr: !!ar.querySelector('.mh-arr') && Math.round(R(ar).right - R(ar.querySelector('.mh-arr')).right), bg: cs(ar).backgroundColor, bi: cs(ar).backgroundImage, sh: cs(ar).boxShadow } : null,
    cells: cells, gapAr: ar && cd ? Math.round(R(ar).top - R(cd).bottom) : null
  });
})()`;
const { pageHtml } = require('./e5b_expand');
const { launch } = require('./cdp_lib');
const base = o => Object.assign({ lite: false, name: '张三', roleName: '业务经理', previewing: false, orgLine: '山晋国贸', maskPhone: '138****0000', ntShow: true, ntUnread: 3, tdLoad: false, tdErr: '', tdTotal: 5, tcShow: true, tcMine: 2, arShow: true, arBal: '128.500', bar: [{ k: 'td', t: '出库单待审批　2 笔，最长 3 天' }, { k: 'nt', t: '通知　3 条未读' }, { k: 'tk', t: '我的任务　4 件待办' }], tdMine: [], tdOthers: [], wOpen: false, purchaseRecent: [], sealRows: [], roles: [] }, o);
async function measure(b, d, cssPatch) {
  let html = pageHtml('pages/mine/index', d, true) + '<style>*,*::before,*::after{animation:none!important;transition:none!important}</style>';
  if (cssPatch) html = html.split(cssPatch[0]).join(cssPatch[1]);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd5940-')), f = path.join(tmp, 'p.html'); fs.writeFileSync(f, html);
  const pg = await b.page(750, 1700);
  try { await pg.load(f, 300); return JSON.parse(await pg.eval(MEASURE)); } finally { try { await pg.close(); } catch (e) {} fs.rmSync(tmp, { recursive: true, force: true }); }
}
function judge(r, mode, say) {
  let k = 0; const t = (c, m) => { if (!c) k++; if (say) ok(c, m); };
  const tag = '[' + mode + ']';
  t(r.cells === 0, tag + ' 问911：三格不在（页面里没有 .mh-cells／.mh-c，' + r.cells + ' 个）');
  if (mode === '无应收') { t(r.ar === null, tag + ' 没有应收：播报条不出'); return k; }
  t(!!r.ar && r.ar.h === 96 && r.ar.l === 32 && r.ar.w === 686 && r.ar.n === 28 && r.ar.arr >= 24, tag + ' 播报条高 96、宽 686、文字 28、› 距右沿 ≥24（' + JSON.stringify(r.ar && { h: r.ar.h, w: r.ar.w, n: r.ar.n, arr: r.ar.arr }) + '）');
  t(r.gapAr === 48, tag + ' 身份卡到播报条 48（' + r.gapAr + '）');
  if (mode === 'lite') {
    t(r.ar.bg === 'rgb(250, 248, 244)' && r.ar.sh === 'none', tag + ' lite：通栏实底、无投影');
  } else {
    t(r.ar.bi === 'none' && r.ar.sh !== 'none', tag + ' 播报条低填充玻璃（无渐变底图）＋内侧高光投影');
  }
  return k;
}

(async () => {
  console.log('d5940 问594 乙 我的页头部');
  const b = await launch();
  try {
    judge(await measure(b, base({})), '玻璃', true);
    judge(await measure(b, base({ bar: [] })), '无应收', true);
    judge(await measure(b, base({ lite: true })), 'lite', true);
    judge(await measure(b, base({ ntUnread: 120, tdTotal: 88, tcMine: 99, arBal: '12345.678', name: '欧阳长名字测试' })), '长数', true);
    // ③ 反证
    console.log('反证：');
    const SX = [
      ['S5 播报文字回 32', [/(\n\.mh-bt\{[^}]*)font-size:var\(--fs-2\)/, '$1font-size:var(--fs-3)']],
      ['S6 播报条高 90（非 4pt 网格）', [/\.mh-sw\{ height:96rpx; \}/, '.mh-sw{ height:90rpx; }']],
      ['S6b 条与卡隔 32', [/margin-top:48rpx;height:96rpx/, 'margin-top:32rpx;height:96rpx']],
      ['S7 去掉模糊', [/(\.mh-ar\{[^}]*?)-webkit-backdrop-filter:blur\(16rpx\) saturate\(1\.7\) brightness\(1\.04\);backdrop-filter:blur\(16rpx\) saturate\(1\.7\) brightness\(1\.04\);/, '$1']],
      ['S8 lite 播报条回投影', [/\.mh\.lite \.mh-ar\{ box-shadow:none; \}/, '.mh.lite .mh-ar{ }']],
      ['S10 加回三格样式', [/\n\.mh-card\{/, '\n.mh-cells{ display:flex; }\n.mh-card{']],
      ['S11 播报条叠渐变底色', [/(\.mh-ar\{[^}]*?)background:rgba\(255,255,255,\.18\)/, '$1background:linear-gradient(180deg,#fff,#eee)']],
    ];
    for (const [nm, [re, to]] of SX) { const w2 = W.replace(re, to); ok(w2 !== W && stat(X, w2, false) > 0, nm + '（wxss）：静态必红'); }
    const XX = [
      ['X1 把通知格加回去', ['<view class="mh-card"', '<view class="mh-cells"><view class="mh-c" bindtap="goNotices"><view class="mh-k">通知（条）</view></view></view>\n    <view class="mh-card"']],
      ['X2 把任务中心入口加回头部', ['bindtap="barTap"><view class="mh-ic">', 'bindtap="barTap"><view bindtap="goTaskCenter">任务中心（项）</view><view class="mh-ic">']],
      ['X3 去掉 ›', ['<text class="mh-arr"><text class="zf">', '<text class="mh-gone"><text class="zf">']],
      ['X4 不滚动（去 autoplay）', ['autoplay="{{bar.length > 1}}"', '']],
      ['X5 没条目也出条', ['class="mh-ar" wx:if="{{bar.length}}"', 'class="mh-ar"']],
      ['X6 去掉点开', ['bindtap="barTap"', '']],
    ];
    for (const [nm, [a, to]] of XX) { const x2 = X.split(a).join(to); ok(x2 !== X && stat(x2, W, false) > 0, nm + '（wxml）：静态必红'); }
    // 实渲反证：直接改渲染页里的样式，量尺寸必红
    const RX = [
      ['R1 播报条压扁（高 60）', ['margin-top:48px;height:96px', 'margin-top:48px;height:60px']],
      ['R3 播报文字回 16px', ['.mh-bt{ flex:1;min-width:0;font-size:var(--fs-2)', '.mh-bt{ flex:1;min-width:0;font-size:16px']],
      ['R4 lite 播报条白底', ['.mh.lite .mh-ar{ background:#FAF8F4;', '.mh.lite .mh-ar{ background:#FFFFFF;']],
      ['R5 页面里加回一格胶囊', ['<div class="mh-ar"', '<div class="mh-c" style="height:10px"></div><div class="mh-ar"']],
    ];
    for (const [nm, patch] of RX) {
      const lite = /lite/.test(nm), r = await measure(b, base({ lite }), patch);
      ok(judge(r, lite ? 'lite' : '玻璃', false) > 0, nm + '（实渲）：必红');
    }
  } finally { await b.close(); }
  console.log(bad ? '❌ d5940 红 ' + bad + '/' + n : '✅ d5940 全过 ' + n + '/' + n + '（静态＋四帧实渲＋反证）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ ' + e.stack); process.exit(1); });
