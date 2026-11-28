// -*- coding: utf-8 -*-
// d6980 · 问986 数格标签同类通修（作图实测序 1～10 里归代码的几处，按通则不按卡特判）：
//   ① pickboard 取批卡标签一行、卡宽不小于内容；② prices 判断行三格按内容定宽，不叠不出界；
//   ③（aistats 指标卡小格问205 定死不换行并排，卡 min-content 自会整卡折行，不动）；④ inventory「截至」标挪到数值下方，标签一行；
//   ⑤ aiask 计划卡数格列不窄于标签；⑥ import 价差等标签色照定稿 #6B6E72。每条带变异反证。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const real = f => fs.readFileSync(path.join(MP, f), 'utf8');
const mut = (file, fn) => f => { const s = real(f); return f === file ? fn(s) : s; };
let fails = 0;
function check(R) {
  const bad = [], ok = (c, m) => { if (!c) bad.push(m); };
  const pk = R('pages/detail/pickboard/index.wxss');
  ok(/\.pk-cd \.pk-k2\{[^}]*white-space:\s*nowrap/.test(pk) && /\.pk-cd\{\s*flex:1 0 auto;\s*min-width:max-content/.test(pk) && /\.pk-cds\{\s*overflow-x:auto/.test(pk), '取批卡标签应一行（nowrap），卡宽不小于内容、卡带可横滑，不压右邻卡');
  const pr = R('pages/prices/index.wxss');
  ok(/\.bd-c\{\s*flex:\s*1 1 auto;\s*min-width:\s*0/.test(pr), '判断行三格应按内容定宽（flex:1 1 auto）');
  ok(/\.bd-k1\{[^}]*white-space:\s*nowrap/.test(pr), '数格标签应一行不折');
  const iw = R('pages/inventory/index.wxml'), is = R('pages/inventory/index.wxss');
  ok(!/<text class="(hgk|rgk)">[^<]*<text class="sttag"/.test(iw), '「截至」标不得再嵌在数格标签里');
  ok((iw.match(/class="sttag sq"/g) || []).length === 3, '「截至」标三处应在数值下方');
  ok(/\.hgc \.sttag\.sq,\.rgc \.sttag\.sq\{[^}]*margin:\s*8rpx 0 0/.test(is), '「截至」标下方样式缺');
  const ak = R('pages/aiask/index.wxss');
  ok(/\.fcd \.nmg:not\(\.pkg\):not\(\.th\)\{[^}]*flex-wrap:\s*wrap/.test(ak) && /\.nmc\{\s*min-width:\s*max-content/.test(ak), '计划卡数格应不窄于标签并可换行');
  ok(/\.gfl\{\s*--v2i3:\s*#6B6E72/.test(R('pages/import/index.wxss')) && /\.gfl \.k\{[^}]*color:\s*var\(--v2i3\)/.test(R('pages/import/index.wxss')), 'import 标签色应为定稿 #6B6E72（经既有 --v2i3）');
  return bad;
}
const base = check(real);
if (base.length) { fails += base.length; base.forEach(m => console.log('❌ ' + m)); }
const CP = [
  ['取批卡标签允许折行', mut('pages/detail/pickboard/index.wxss', s => s.replace('.pk-cd .pk-k2{ white-space:nowrap;', '.pk-cd .pk-k2{ white-space:normal;'))],
  ['取批卡宽可被压缩', mut('pages/detail/pickboard/index.wxss', s => s.replace('flex:1 0 auto; min-width:max-content;', 'flex:1; min-width:0;'))],
  ['判断行改回等分', mut('pages/prices/index.wxss', s => s.replace('.bd-c{flex:1 1 auto;', '.bd-c{flex:1;'))],
  ['截至标塞回标签里', mut('pages/inventory/index.wxml', s => s.replace('<text class="hgk">库存占用（元）</text>', '<text class="hgk">库存占用（元）<text class="sttag">x</text></text>'))],
  ['计划卡数格去 max-content', mut('pages/aiask/index.wxss', s => s.replace('min-width:max-content; }   /* 问986', 'min-width:0; }   /* 问986'))],
  ['import 标签色改回', mut('pages/import/index.wxss', s => s.replace('--v2i3:#6B6E72;', '--v2i3:#5F6368;'))]
];
CP.forEach(([n, R]) => { const b = check(R); if (!b.length) { fails++; console.log('❌ 反证「' + n + '」未变红'); } else console.log('  反证「' + n + '」红 ' + b.length + ' 条'); });
console.log(fails ? '❌ d6980 失败 ' + fails : '✅ d6980 全部通过');
process.exit(fails ? 1 : 0);
