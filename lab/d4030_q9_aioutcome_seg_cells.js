// -*- coding: utf-8 -*-
// d4030 · 问9（10-31 定稿）建议结果账 pages/aioutcome 分段与数格：
//   分段走问329 共享 .segt/.segi（灰轨道＋白选中），页内不再留旧 .sg 胶囊样式；汇总四格与费用三格左对齐（不再 g1 c 居中）。
//   pages/aimem/perm 的分段已在问329 15 处内（d4012 第 7 处），此处只确认仍挂共享类，不重复计数。
//   反证：撤共享类／回写旧 .sg.on／回写 g1 c／perm 撤类，必须变红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '../miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
let fails = 0, total = 0;
const ok = (c, m, sink) => { total++; if (!c) sink.push(m); };
function check(R) {
  const bad = [];
  const ix = R('pages/aioutcome/index.wxml'), dt = R('pages/aioutcome/detail.wxml');
  ok(/class="seg segt"/.test(ix), 'aioutcome 分段容器缺 segt', bad);
  ok((ix.match(/class="sg segi \{\{period/g) || []).length === 2, 'aioutcome 本月／本季未挂 segi', bad);
  ['index', 'detail'].forEach(n => {
    const c = R('pages/aioutcome/' + n + '.wxss');
    ok(!/\.sg\.on|\.sg\{|\.lite \.sg/.test(c), 'aioutcome/' + n + '.wxss 残留旧 .sg 胶囊样式', bad);
    ok(!/\.g1\.c/.test(c), 'aioutcome/' + n + '.wxss 残留居中 .g1.c', bad);
  });
  ok(!/class="g1 c"/.test(ix) && (ix.match(/class="g1"/g) || []).length === 4, 'aioutcome 汇总四格应左对齐（4 个 g1，无 c）', bad);
  ok(!/class="g1 c"/.test(dt) && /class="g1" wx:for="\{\{vm\.fees\}\}"/.test(dt), 'aioutcome 详情费用三格应左对齐', bad);
  ok(/class="sf-seg segt"/.test(R('pages/aimem/perm.wxml')) && /class="sf-segb segi \{\{/.test(R('pages/aimem/perm.wxml')), 'aimem/perm 分段未挂共享类', bad);
  return bad;
}
const bad0 = check(real);
bad0.forEach(m => { fails++; console.log('❌ ' + m); });
console.log('aioutcome／perm 分段数格检查：' + (bad0.length ? '红 ' + bad0.length : '全绿'));
const mut = (file, fn) => { const g = f => { const s = real(f); if (f !== file) return s; const t = fn(s); if (t !== s) g.hit = true; return t; }; return g; };   // 命中闸：替换没真改动文件（锚点过期）则 g.hit 不置位，反证记红
const CP = [
  ['撤 aioutcome 轨道类', mut('pages/aioutcome/index.wxml', s => s.replace('class="seg segt"', 'class="seg"'))],
  ['撤 aioutcome 项类', mut('pages/aioutcome/index.wxml', s => s.replace(/sg segi /g, 'sg '))],
  ['回写旧 .sg.on', mut('pages/aioutcome/index.wxss', s => s + '\n.sg.on{ background:#fff; }')],
  ['回写居中 g1 c', mut('pages/aioutcome/index.wxml', s => s.replace('class="g1"', 'class="g1 c"'))],
  ['详情费用回居中', mut('pages/aioutcome/detail.wxml', s => s.replace('class="g1" wx:for', 'class="g1 c" wx:for'))],
  ['perm 撤共享类', mut('pages/aimem/perm.wxml', s => s.replace('sf-segb segi', 'sf-segb'))],
];
CP.forEach(([n, R]) => { const b = check(R); total++; if (!R.hit) { fails++; console.log('❌ 反证「' + n + '」替换未命中（锚点过期或文件未读），反证无效，记红'); return; } if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d4030 失败 ' + fails : '✅ d4030 全部通过');
process.exit(fails ? 1 : 0);
