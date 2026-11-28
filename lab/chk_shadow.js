// 问499 用户令改看板，审核 11-03 准重钉：冻结区哈希（_chk113lib.js 的 FROZEN_SHA）已重钉，原因见该文件；本文件判据不变
// 问113-G 守卫：阴影。全站 box-shadow 只许 var(--sh-*)／K 系列 --ksh*／none；text-shadow 只许 none 或 var(--ts…)。
// ① box-shadow 字面值 = 0；② text-shadow 字面值 = 0（var(--ts,兜底) 白名单）；③ 左色条（border-left 3～9rpx solid）= 0，白名单为符号形（勾、箭头、三角）；
// ④ glass_sheet.css 与 app.wxss 的 --sh-sheet 逐字相等（px 对 rpx）；⑤ 去重后引用的阴影档 ≤ 8（四档 + K 系列）+ 4（K 四档）；⑥ 冻结区哈希零差异；⑦ 反证。
const fs = require('fs'), path = require('path'); const L = require('./_chk113lib.js'); const { splitTop } = require('./shadowmap.js');
const WL_BAR = /(\.nbi|\.up::before|\.ocktick|\.expi::after|\.ob-doc::before|\.pick \.pic::after)\s*\{/;   // 符号形：勾、箭头、三角，不是色条
const GLASS = path.join(L.ROOT, 'docs/设计/问111-半屏液态玻璃与讲解版式-20261025/_共用/glass_sheet.css');
// 2026-11-01 问370：白名单加 --sh-focus／halo／dot／out 四个具名档（定稿光晕还原；通用档去重后 8，仍受 ⑤ ≤ 8 约束），判据其余不变
const OKPART = /^(none|var\(--(sh-(glass|ring|float|sheet|focus|halo|glow|out|pk)|ksh[a-z]*|kep|kec)\))$/;
function okShadow(v) {   // v 已去 !important
  v = v.trim();
  const m = v.match(/^var\(--(psh|ssh|lsh|bsh),(.*)\)$/s); if (m) v = m[2].trim();
  return splitTop(v, ',').every(p => OKPART.test(p.trim()));
}
const names = v => (v.match(/--(sh-\w+|ksh\w*|kep|kec)\b/g) || []);
const body = (rd, ok, mut) => {
  let bad = 0, nbs = 0; const ex = [], used = new Set();
  for (const f of L.wxssLit) { const t = L.stripC(rd(f)); let m; const re = /(?<![-\w])box-shadow\s*:\s*([^;}]*)/g; while ((m = re.exec(t))) { nbs++; const v = m[1].replace(/\s*!important\s*$/, ''); names(v).forEach(n => used.add(n)); if (!okShadow(v)) { bad++; if (ex.length < 3) ex.push(f + ' ' + v.trim().slice(0, 40)); } } }
  ok(bad === 0, '① 非冻结 wxss 的 box-shadow 只用 var(--sh-*)／var(--ksh*)／none（共 ' + nbs + ' 处，不合格 ' + bad + (ex.length ? '：' + ex.join('；') : '') + '）');
  let tb = 0; const tex = [];
  for (const f of L.wxssNF) { const t = L.stripC(rd(f)); let m; const re = /(?<![-\w])text-shadow\s*:\s*([^;}]*)/g; while ((m = re.exec(t))) { const v = m[1].replace(/\s*!important\s*$/, '').trim(); if (v !== 'none' && !/^var\(--ts[\w-]*\s*[,)]/.test(v)) { tb++; if (tex.length < 3) tex.push(f + ' ' + v.slice(0, 30)); } } }
  ok(tb === 0, '② 非冻结 wxss 的 text-shadow 只用 none 或 var(--ts…)（字面值 ' + tb + (tex.length ? '：' + tex.join('；') : '') + '）');
  let bars = 0; const bex = [];
  for (const f of L.wxssNF) { const t = L.stripC(rd(f)); const re = /([^{}]*)\{([^{}]*)\}/g; let m; while ((m = re.exec(t))) { if (/border-left\s*:\s*[3-9]rpx solid/.test(m[2]) && !WL_BAR.test(m[1].trim() + '{')) { bars++; if (bex.length < 3) bex.push(f + ' ' + m[1].trim().slice(0, 30)); } } }
  ok(bars === 0, '③ 非冻结 wxss 的左色条 border-left:3～9rpx solid = 0，仅符号形白名单（实得 ' + bars + (bex.length ? '：' + bex.join('；') : '') + '）');
  const g = fs.readFileSync(GLASS, 'utf8').match(/--sh-sheet:([^;]*);/), a = rd('app.wxss').match(/--sh-sheet:([^;]*);/);
  ok(!!g && !!a && g[1].replace(/px/g, 'rpx').replace(/rrpx/g, 'rpx') === a[1], '④ glass_sheet.css 与 app.wxss 的 --sh-sheet 逐字相等（px 对 rpx）');
  const k4 = [...used].filter(n => /^--ksh|^--kep|^--kec/.test(n)), c4 = [...used].filter(n => /^--sh-/.test(n) && n !== '--sh-pk');   // 问991 落地核（11-12）：--sh-pk 为定稿「提货方式滑块小影」专档，不占通用 8 档，另由 ⑧ 钉死值与使用范围（旧：全部 --sh-* 一起数 ≤ 8）
  ok(c4.length <= 8 && k4.length <= 4 + 2, '⑤ 去重后引用的阴影档：通用 ' + c4.length + ' ≤ 8，K 系列 ' + k4.length + ' ≤ 6（四档 ksh + kep／kec 两条亮边）');
  ok(/--sh-glass:/.test(rd('app.wxss')) && /--sh-ring:/.test(rd('app.wxss')) && /--sh-float:/.test(rd('app.wxss')) && /\.lite\{[^}]*--sh-glass:none;[^}]*--sh-float:none;[^}]*--sh-sheet:none/.test(rd('app.wxss')) && /--kshp:/.test(rd('app.wxss')) && /--kshc:/.test(rd('app.wxss')), '⑥ app.wxss 四档 token 齐全、.lite 归零、K 系列四档仍在');
  { const PK = ['pages/plan/index.wxss', 'pages/add-tool/pg-plan/index.wxss'];
    const decl = PK.map(f => (L.stripC(rd(f)).match(/--sh-pk:([^;}]*)[;}]/) || [])[1]);
    const elsewhere = L.wxssNF.filter(f => !PK.includes(f) && /--sh-pk/.test(L.stripC(rd(f))));
    ok(decl.every(v => v === '0 1px 4px rgba(0,0,0,.14)') && elsewhere.length === 0, '⑧ --sh-pk 只在 plan／pg-plan 声明且值钉死 0 1px 4px rgba(0,0,0,.14)（问991 定稿滑块小影），别页不得用（越界 ' + elsewhere.length + '）'); }
  ok(L.frozenOk(mut), '⑦ 冻结区哈希零差异');
};
L.suite('chk_shadow（问113-G）', body, [
  { name: 'approve 页塞一条 box-shadow 字面值', fn: (t, f) => f === 'pages/approve/index.wxss' ? t + '\n.zz{box-shadow:0 2rpx 4rpx rgba(0,0,0,.1)}' : t },
  { name: 'approve 页塞一条 text-shadow 字面值', fn: (t, f) => f === 'pages/approve/index.wxss' ? t + '\n.zz{text-shadow:0 1rpx 0 #fff}' : t },
  { name: 'approve 页塞一条 4rpx 左色条', fn: (t, f) => f === 'pages/approve/index.wxss' ? t + '\n.zz{border-left:4rpx solid var(--red)}' : t },
  { name: 'app.wxss 价格表块 .dpc1 字重 500→600（冻结哈希须红）', fn: (t, f) => f === 'app.wxss' ? t.replace('.dpc1{ flex:1.25; font-weight:500; }', '.dpc1{ flex:1.25; font-weight:600; }') : t },
  { name: 'app.wxss 的 --sh-sheet 改一个数', fn: (t, f) => f === 'app.wxss' ? t.replace(/--sh-sheet:0 -1rpx/, '--sh-sheet:0 -2rpx') : t },
  { name: '.lite 不归零', fn: (t, f) => f === 'app.wxss' ? t.replace('--sh-glass:none;--sh-float:none;--sh-sheet:none;', '') : t },
  { name: '冻结文件加一行', fn: (t, f) => f === 'pages/stock/index.wxss' ? t + '\n.zz{color:var(--ink)}' : t },
  { name: '--sh-pk 值被改', fn: (t, f) => f === 'pages/plan/index.wxss' ? t.replace('--sh-pk:0 1px 4px rgba(0,0,0,.14)', '--sh-pk:0 2px 8px rgba(0,0,0,.2)') : t },
  { name: '--sh-pk 外泄到 approve 页', fn: (t, f) => f === 'pages/approve/index.wxss' ? t + '\n.zz{box-shadow:var(--sh-pk)}' : t },
  { name: '通用阴影档超 8', fn: (t, f) => f === 'pages/approve/index.wxss' ? t + Array.from({ length: 6 }, (_, i) => '\n.zz' + i + '{box-shadow:var(--sh-x' + i + ')}').join('') : t },
]);
