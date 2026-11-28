// -*- coding: utf-8 -*-
// d7399 · 问1049 渲染换算钉子：320pt（640 物理像素画布）必须按 1rpx＝640÷750 px 渲，不能当 640rpx 宽的 1:1。
// 真机版面宽恒为 750rpx：320pt 屏上 750rpx 的盒子＝整屏宽、375rpx＝半屏。旧渲染把 640px 当 640rpx，屏窄了 110rpx，
// 换行、挤压判据全按「更窄的屏」在判。本演练经共用件 lab/_rpxfit.js 与渲染公共件 prep（d2433_render_lib.js）：
// ①纯函数：scaleOf／rpx2px／px2rpx 数值；②幂等；③实渲：同一页在 750／640 下量盒宽、盒高、字号、媒体查询、内联 style；
// ④反证：不经换算的旧路径量出 750（＝按旧法宽 110rpx 的屏会量出整页 750 溢出 640 视口），判据必须能分出两者。只加严，不删探针。
const fs = require('fs'), path = require('path'), os = require('os');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { scaleOf, rpx2px, px2rpx, fit } = require('./_rpxfit.js');
const { prep } = require('./d2433_render_lib.js');
const { launch } = require('./cdp_lib');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  红  ') + m); if (!c) bad++; };
const near = (a, b, e) => Math.abs(a - b) <= (e || 0.01);

// ① 纯函数
ok(near(scaleOf(640), 640 / 750, 1e-9), 'scaleOf(640)＝640÷750');
ok(scaleOf(750) === 1 && scaleOf(860) === 1 && scaleOf(900) === 1, 'scaleOf：750 及以上不缩');
ok(near(rpx2px(750, 640), 640) && near(rpx2px(375, 640), 320) && near(rpx2px(32, 640), 27.3067, 0.001), 'rpx2px：750→640、375→320、32→27.307');
ok(near(px2rpx(rpx2px(88, 640), 640), 88, 1e-9), 'px2rpx 与 rpx2px 互逆');

// ② 幂等与护栏
const PAGE = '<!doctype html><meta charset="utf-8"><style>\nhtml,body{margin:0;width:750px}\n.a{width:750px;height:100px;font-size:28px}\n.b{box-sizing:border-box;width:375px;height:88px}\n@media (max-width:320px){.m{width:200px;height:40px}}\n</style>\n<body><div class="a">甲</div><div class="b" style="margin-left:32px;padding:0 16px">乙</div><div class="m">丙</div></body>';
const once = fit(PAGE, 640), twice = fit(once, 640);
ok(once !== PAGE && once === twice, 'fit 幂等：二次换算不叠缩');
ok(fit(PAGE, 750) === PAGE, 'fit：750 画布原样返回');
let thrown = false; try { fit('<style>.a{width:100px}</style>', 640); } catch (e) { thrown = /750 画布底/.test(String(e.message)); }
ok(thrown, 'fit 护栏：没有 750 画布底的页面在窄屏下直接报错，不静默按 1:1 渲');

// ③④ 实渲
const MEAS = '(function(){function g(s){var e=document.querySelector(s),r=e.getBoundingClientRect(),c=getComputedStyle(e);return {w:r.width,h:r.height,fs:parseFloat(c.fontSize),ml:parseFloat(c.marginLeft),pl:parseFloat(c.paddingLeft)}}return JSON.stringify({a:g(".a"),b:g(".b"),m:g(".m"),sw:document.documentElement.scrollWidth,cw:document.documentElement.clientWidth})})()';
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd7399_')); const b = await launch();
  try {
    async function measure(html, w, tag) {
      const f = path.join(dir, tag + '.html'); fs.writeFileSync(f, html);
      const pg = await b.page(w, 900); await pg.load(f, 400); const r = JSON.parse(await pg.eval(MEAS)); await pg.close(); return r;
    }
    const S = 640 / 750;
    const n = await measure(prep(PAGE, 640), 640, 'n640');
    ok(near(n.a.w, 640, 0.5) && near(n.sw, 640, 0.5), '320pt：750rpx 的盒子＝整屏宽 640px、整页不横溢（实 ' + n.a.w.toFixed(2) + '／scrollWidth ' + n.sw + '）');
    ok(near(n.b.w, 320, 0.5), '320pt：375rpx 的盒子＝半屏 320px（实 ' + n.b.w.toFixed(2) + '）');
    ok(near(n.a.h, 100 * S, 0.1) && near(n.b.h, 88 * S, 0.1), '320pt：100rpx／88rpx 高＝' + (100 * S).toFixed(2) + '／' + (88 * S).toFixed(2) + 'px（实 ' + n.a.h.toFixed(2) + '／' + n.b.h.toFixed(2) + '）');
    ok(near(n.a.fs, 28 * S, 0.05), '320pt：28rpx 字＝' + (28 * S).toFixed(2) + 'px（实 ' + n.a.fs.toFixed(2) + '）');
    ok(near(n.b.ml, 32 * S, 0.05) && near(n.b.pl, 16 * S, 0.05), '320pt：内联 style 的 32rpx／16rpx 同样换算（实 ' + n.b.ml.toFixed(2) + '／' + n.b.pl.toFixed(2) + '）');
    ok(near(n.m.w, 200 * S, 0.1), '320pt：媒体查询（max-width:320pt）命中，其内规则同样换算（实 ' + n.m.w.toFixed(2) + '）');
    ok(near(px2rpx(n.a.h, 640), 100, 0.2) && near(px2rpx(n.b.h, 640), 88, 0.2), '量值经 px2rpx 折回 rpx 后＝100／88');
    const w750 = await measure(prep(PAGE, 750), 750, 'n750');
    ok(near(w750.a.w, 750, 0.5) && near(w750.a.h, 100, 0.1) && near(w750.a.fs, 28, 0.05), '375pt（750 画布）不缩：750／100／28');
    // ④反证：旧路径（不换算、1rpx＝1px）在 640 视口量出的整页宽是 750、溢出视口——本判据必须认得这就是旧缺陷
    const old = await measure(PAGE, 640, 'old640');
    ok(old.sw > 700 && !near(old.a.w, 640, 0.5), '反证：不经换算的旧路径在 640 视口量出整页 ' + old.sw + '、盒宽 ' + old.a.w.toFixed(0) + '（≠640）→ 判据转红');
    ok(!near(old.b.h, 88 * S, 0.1), '反证：旧路径 88rpx 高量出 ' + old.b.h.toFixed(2) + '（≠' + (88 * S).toFixed(2) + '）→ 判据转红');
    if (process.env.D7399_REVERSE) {   // 手动反证：让「新路径」也走旧法，上面 ③ 必须红
      const r2 = await measure(PAGE, 640, 'rev640'); ok(near(r2.a.w, 640, 0.5), '〔手动反证〕旧法量盒宽应为 640：实 ' + r2.a.w.toFixed(0));
    }
  } finally { await b.close(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} }
  console.log(bad ? '✗ d7399 红 ' + bad + ' 项' : '✓ d7399 全过：320pt 按 1rpx＝640÷750 渲');
  process.exit(bad ? 1 : 0);
})();
