// d6480 · 问816(b) 库存规格行：进价标签「进价（元/吨）」；「暂估」在数值下另起一行；「同日待核（吨）」改「待核（吨）」，读字段 sp.dayAssumedW（空则不标）
// 每条附反证（内存里改回去必须变红）
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'); const path = require('path');
const ROOT = path.join(__dirname, '..', 'miniprogram');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d6480】问816(b) 库存规格行');
const wxml = fs.readFileSync(path.join(ROOT, 'pages/inventory/index.wxml'), 'utf8'), wxss = fs.readFileSync(path.join(ROOT, 'pages/inventory/index.wxss'), 'utf8');
const c1 = w => /<text class="rgk">进价（元\/吨）</.test(w) && !/先进先出单价/.test(w);
ok(c1(wxml), '进价标签为「进价（元/吨）」');
ok(!c1(wxml.replace('<text class="rgk">进价（元/吨）<', '<text class="rgk">先进先出单价（元/吨）<')), '反证：改回「先进先出单价」→ 变红');
const c2 = (w, c) => /<text class="rgv">\{\{sp\.avg\}\}<\/text>(<text class="sttag sq" wx:if="\{\{ucSeal && !sp\.remMiss\}\}">\{\{ucSeal\}\}<\/text>)?<text wx:if="\{\{sp\.est && !sp\.remMiss\}\}" class="estflag">暂估<\/text>/.test(w) && /\.rgc \.estflag\{[^}]*align-self:\s*flex-start[^}]*margin-top:\s*8rpx/.test(c) && !/\.rgv \.estflag/.test(c);
ok(c2(wxml, wxss), '暂估是数值的同级、在数值下另起一行（.rgc .estflag 左对齐、上距 8rpx）');
ok(!c2(wxml.replace('{{sp.avg}}</text>', '{{sp.avg}}').replace('class="estflag">暂估</text></view>', 'class="estflag">暂估</text></text></view>'), wxss), '反证：暂估塞回数值里 → 变红');
// 问1166（问1184-03 改新口径）：全站不显待核，库存页规格行的「待核（吨）」行（读 sp.dayAssumedW）整行撤掉；这里钉：行不在、旧标签不在，且塞回任一标签都变红
const c3 = w => !/sp\.dayAssumedW|sp\.corrPendW/.test(w) && !/待核（吨）|同日待核|冲销待核/.test(w);
const ROW = '<view class="rgc warn" wx:if="{{sp.dayAssumedW}}"><text class="rgk">待核（吨）</text><text class="rgv">{{sp.dayAssumedW}}</text></view>', ANCHOR = '<!-- 2026-10-09 K 路 4：正本';
ok(wxml.split(ANCHOR).length === 2 && c3(wxml), '规格行不再有「待核（吨）」行（问1166 撤，读 sp.dayAssumedW 的行已去，旧标签「同日待核」「冲销待核」也不在）');
ok(!c3(wxml.replace(ANCHOR, ROW + ANCHOR)), '反证：把「待核（吨）」行塞回 → 变红');
ok(!c3(wxml.replace(ANCHOR, ROW.replace('待核（吨）', '同日待核（吨）') + ANCHOR)), '反证：塞回「同日待核」旧标签 → 变红');
const js = fs.readFileSync(path.join(ROOT, 'pages/inventory/index.js'), 'utf8');
ok(/dayAssumedW: dayAssumedW > 0\.0005 \? fx\(dayAssumedW\) : ''/.test(js), '字段取值接口唯一：index.js dayAssumedW（≤0.0005 为空，不标）');
console.log(bad ? '\n❌ d6480 有 ' + bad + ' 项失败' : '\n✅ d6480 全部通过'); process.exit(bad ? 1 : 0);
