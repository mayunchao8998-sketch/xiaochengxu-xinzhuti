// d1590 · E11b 路 P017/P092：圆点光晕缓动与周期。15 图（10-03 提交）与 03 稿（10-04 提交）冲突，取更晚的 03 稿：
// 光晕 ease-in-out、周期 2.4s（warn 也 2.4s）、扩散环缓动 cubic-bezier(.2,.8,.2,1)；计数胶囊 v2bdb 2.4s ease-in-out。
// 客户现货页（pg-spot／customer 的 mboard-dot、cu-mine-dot）冻结，保持原 3.2s／(.4,0,.2,1)。
const L = require('./lib159')('D1590'); const { rd, ok } = L;
console.log('d1590 圆点缓动与周期');
const app = rd('miniprogram/app.wxss');
const FZ = /mboard-dot|cu-mine-dot/;
const halo = L.lines(app, /animation:var\(--an,v2halo /), ring = L.lines(app, /animation:var\(--an,v2ring[abf]? /);
const free = a => a.filter(l => !FZ.test(l)), froz = a => a.filter(l => FZ.test(l));
ok(free(halo).length >= 2 && free(halo).every(l => /v2halo 2\.4s ease-in-out infinite\)/.test(l)), '全局非冻结圆点光晕：2.4s ease-in-out（含 warn 点）');
ok(free(ring).length >= 2 && free(ring).every(l => /v2ringa 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) infinite,v2ringb 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) -1\.2s infinite\)/.test(l)), '全局非冻结圆点扩散环：2.4s cubic-bezier(.2,.8,.2,1)');
ok(!free(halo.concat(ring)).some(l => /3\.2s|\.4,0,\.2,1/.test(l)), '非冻结圆点没有 3.2s 或 (.4,0,.2,1) 残留');
ok(froz(halo).length >= 1 && froz(halo).every(l => /v2halo 3\.2s cubic-bezier\(\.4,0,\.2,1\) infinite\)/.test(l)) && froz(ring).every(l => /v2ringf 3\.2s cubic-bezier\(\.4,0,\.2,1\) infinite\)/.test(l)), '客户现货冻结点（mboard-dot／cu-mine-dot）保持原 3.2s、(.4,0,.2,1)');
const ap = rd('miniprogram/pages/approve/index.wxss');
ok(/\.rlast-dot::before\{[^}]*v2halo 2\.4s ease-in-out infinite/.test(ap) && /\.rlast-dot::after\{[^}]*v2ringa 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) infinite/.test(ap), 'approve 上次驳回点（warn）：2.4s，光晕 ease-in-out，环 (.2,.8,.2,1)');
const tb = rd('miniprogram/custom-tab-bar/index.wxss');
ok(/\.vt \.dot::before\{animation:var\(--an,v2halo 2\.4s ease-in-out infinite\)/.test(tb) && /\.vt \.dot\{animation:var\(--an,v2bdb 2\.4s ease-in-out infinite\)/.test(tb), '底栏计数胶囊：光晕 v2halo、缩放 v2bdb，均 2.4s ease-in-out');
const ad = rd('miniprogram/pages/add/index.wxss');
ok(/\.page\.v7 \.mbadge\{animation:var\(--an,v2bdb 2\.4s ease-in-out infinite,mbglow 2\.4s ease-in-out infinite\)/.test(ad), '入口块计数胶囊 .mbadge：2.4s ease-in-out');
// 减弱动态与 .lite：动画只在 no-preference 内；.lite 经 --an:none
const nm = s => s.replace(/@media \(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}/g, '');
ok(!/animation:var\(--an,v2(halo|ring)/.test(nm(app)) && !/animation:var\(--an,v2halo/.test(nm(tb)) && !/rlast-dot::(before|after)\{[^}]*animation/.test(nm(ap)), '圆点动画都在 no-preference 内（减弱动态不挂）');
ok(/\.lite\{[^}]*--an:none/.test(tb) && /\.lite[^{]*\{[^}]*--an:none/.test(app), '.lite 仍经 --an:none 关动画');
// 生成器同值
const sk = rd('lab/v2skin.py');
ok(/v2halo %s ease-in-out/.test(sk) && /RING2_AN = "v2ringa 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) infinite,v2ringb 2\.4s cubic-bezier\(\.2,\.8,\.2,1\) -1\.2s infinite"/.test(sk) && /dur = '2\.4s'/.test(sk), '生成器 v2skin.py 同值（光晕 ease-in-out、环 (.2,.8,.2,1)、一律 2.4s）');
L.done('d1590');
