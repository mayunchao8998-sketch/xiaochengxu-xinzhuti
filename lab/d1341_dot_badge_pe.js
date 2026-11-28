// d1341 · Pe 路 P017 圆点徽章补齐：approve「上次驳回」点琥珀玻璃珠＋2.4s 呼吸（E11b：03 稿定 warn 也 2.4s，原 3.2s）；入口块计数胶囊 .mbadge 2.4s 辉光呼吸（add、add-tool）。
// 查：珠子用 --bW/--lsh 变量（.lite 退实色）、光晕/环用 --af/--an（.lite 关）、动画只在 no-preference 里（减弱动态不挂）、关键帧名在全站有定义。D1341_ROOT 指向别的仓做修前/撤修红。
const fs = require('fs'), path = require('path');
const ROOT = process.env.D1341_ROOT || path.join(__dirname, '..');
const rd = p => fs.readFileSync(path.join(ROOT, p), 'utf8');
const app = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/app.wxss'), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function checks(ap, adds) {
  const o = [], t = (c, m) => o.push([!!c, m]);
  const nm = (s) => s.replace(/@media \(prefers-reduced-motion:no-preference\)\{[\s\S]*?\n\}/g, '').replace(/@media \(prefers-reduced-motion:reduce\)\{[^\n]*\}\s*\}/g, '');   // Pb 路 P084 全页减弱动态收末态那行不算点上的动画   // 去掉 no-preference 块后剩下的
  t(/\.rlast-dot\{[^}]*var\(--bW,radial-gradient/.test(ap) && /var\(--lsh,/.test(ap), 'approve 点用琥珀玻璃珠（--bW/--lsh，.lite 退实色）');
  t(/\.rlast-dot::before\{[^}]*var\(--af,block\)/.test(ap) && /\.rlast-dot::after\{[^}]*var\(--af,block\)/.test(ap), 'approve 光晕与环受 --af 管（.lite 关）');
  t(/prefers-reduced-motion:no-preference\)\{\s*\.rlast-dot::before\{[^}]*var\(--an,v2halo 2\.4s[^}]*\}\s*\.rlast-dot::after\{[^}]*var\(--an,v2ringa 2\.4s/.test(ap), 'approve 呼吸 2.4s 只在 no-preference 内');
  t(!/animation/.test(nm(ap).split('Pe 路 P017')[1] || ''), 'approve 减弱动态下点上无动画声明');
  t(!/\.rlast-dot\{[^}]*background:var\(--warnfg\)/.test(ap), 'approve 旧平色 10rpx 点已去');
  for (const [n, a] of adds) {
    t(/@keyframes mbglow/.test(a), n + ' 辉光关键帧在');
    t(/prefers-reduced-motion:no-preference\)\{\s*\.page\.v7 \.mbadge\{animation:var\(--an,v2bdb 2\.4s[^;]*mbglow 2\.4s/.test(a), n + ' 计数胶囊 2.4s 呼吸（v2bdb＋mbglow，--an 管 .lite）只在 no-preference 内');
  }
  t(/@keyframes v2halo/.test(app) && /@keyframes v2ring/.test(app) && /@keyframes v2bdb/.test(app), '全站 v2halo/v2ring/v2bdb 关键帧在');
  // 2026-11-14 问1081-26：对应预览 P017（圆点徽章补齐，点＝琥珀玻璃珠，不开 blur）；后来问1044（问1024d 定稿，用户 11-13 通过）在同一文件 P017 段之后写了几条 backdrop-filter:none 去掉旧钮底，原断言「出现 backdrop-filter 字样就红」误伤。
  //   改为更精确且不松：P017 段之后每一处 backdrop-filter（含 -webkit-）的取值都必须是 none，凡打开模糊的取值一律红；且 .rlast-dot 规则本身不得带 backdrop-filter。
  const aft = ap.split('Pe 路 P017')[1] || '';
  t(!/backdrop-filter\s*:\s*(?!none\b)/.test(aft) && !/\.rlast-dot\{[^}]*backdrop-filter/.test(ap), '不开 blur（P017：段后所有 backdrop-filter 只准 none，.rlast-dot 不带）');
  return o;
}
const A = rd('miniprogram/pages/approve/index.wxss'), a1 = rd('miniprogram/pages/add/index.wxss'), a2 = rd('miniprogram/pages/add-tool/index.wxss');
console.log('d1341 圆点徽章 Pe 补齐');
for (const [c, m] of checks(A, [['add', a1], ['add-tool', a2]])) ok(c, m);
console.log('变异（每个必须红）');
const muts = [
  ['approve 去 --af', () => [A.replace(/\.rlast-dot::before\{ ?display:var\(--af,block\)/, '.rlast-dot::before{ display:block'), a1, a2]],   // 问1081-26：变异锚点跟现行写法（「{」后不带空格）
  ['approve 动画移出 no-preference', () => [A.replace('@media (prefers-reduced-motion:no-preference){\n.rlast-dot::before', '@media (min-width:0){\n.rlast-dot::before'), a1, a2]],
  ['approve 呼吸改 1s', () => [A.replace('v2halo 2.4s', 'v2halo 1s'), a1, a2]],
  ['add 删呼吸', () => [A, a1.replace('mbglow 2.4s ease-in-out infinite);', 'x);').replace('v2bdb 2.4s', 'x 2.4s'), a2]],
  ['add-tool 删关键帧', () => [A, a1, a2.replace('@keyframes mbglow', '@keyframes zz')]],
];
for (const [n, f] of muts) { const [x, y, z] = f(); ok(checks(x, [['add', y], ['add-tool', z]]).some(r => !r[0]), '变异红：' + n); }
console.log(bad ? '❌ d1341 有 ' + bad + ' 处失败' : '✅ d1341 全过');
process.exit(bad ? 1 : 0);
