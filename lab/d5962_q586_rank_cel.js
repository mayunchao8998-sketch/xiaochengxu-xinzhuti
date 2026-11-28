// -*- coding: utf-8 -*-
// d5962 · 问586（11-05 用户原话「568，B」）：经营报告「亏损风险规格」名次号由 A 灰色（097e36391）改 B 青瓷——只改字色，等宽、48rpx、右对齐、字重 400 都不变。
//   反证：灰色塞回、改回改前深色粗体、等宽去掉、宽度改动、别处规则把字色盖回灰，都必红。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const W = fs.readFileSync(path.join(MP, 'pages/report/index.wxss'), 'utf8'), X = fs.readFileSync(path.join(MP, 'pages/report/index.wxml'), 'utf8');
const APP = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8');
let bad = 0, n = 0; const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const B = t => {
  const rules = t.split('\n').filter(l => /\.rkn\b/.test(l));
  const base = rules.filter(l => /^\.rkn\{/.test(l));
  if (base.length !== 1) return false;
  const r = base[0].split('}')[0];
  const shape = /display:inline-block;/.test(r) && /min-width:32rpx;/.test(r) && /margin-right:16rpx;/.test(r) && /text-align:left;/.test(r) && /font-weight:400;/.test(r) && /font-variant-numeric:tabular-nums;/.test(r);
  const cel = /color:var\(--cel-ink\);/.test(r);
  // 其它任何带 .rkn 的规则（.lite／暗色／页内覆盖）都不许改字色
  const over = rules.filter(l => l !== base[0]).some(l => /color\s*:/.test(l.split('}')[0]));
  return shape && cel && !over;
};
console.log('\n【d5962】问586：亏损风险规格名次号 B 青瓷');
ok(/--cel-ink:#4A4F4E;/.test(APP), 'app.wxss 青瓷字色 --cel-ink 有定义（#4A4F4E）');
ok((X.match(/<text class="rkn">\{\{item\.rank\}\}<\/text>/g) || []).length === 1, 'wxml 名次号仍是 .rkn 一处（结构不动）');
ok(B(W), '.rkn 字色 var(--cel-ink)；等宽数字、最小宽 32rpx、左对齐（问1093-09 起，7238bba5f 改缩进，字色不变）、字重 400、右距 16rpx 不变；没有别的规则盖字色');
// 反证改动必须真改到文本：锚点未命中即抛错（防样式压缩去空格后反证悄悄失效）
const mut = (t, a, b) => { const r = t.replace(a, b); if (r === t) throw new Error('反证锚点未命中，replace 前后文本相同：' + String(a).slice(0, 60)); return r; };
const base = W.split('\n').find(l => /^\.rkn\{/.test(l)) || '';
ok(!B(mut(W, base, mut(base, 'color:var(--cel-ink);', 'color:var(--gray);'))), '反证：灰色塞回（A 版）必红');
ok(!B(mut(W, base, mut(base, 'color:var(--cel-ink);', 'color:var(--ink3);'))), '反证：换成别的灰（--ink3）必红');
ok(!B(mut(W, base, '.rkn{ display:inline-block; min-width:36rpx; margin-right:16rpx; font-weight:600; color:var(--numink); }')), '反证：改回 097e36391 之前的深色粗体必红');
ok(!B(mut(W, base, mut(base, 'font-variant-numeric:tabular-nums;', ''))), '反证：去掉等宽数字必红');
ok(!B(mut(W, base, mut(base, 'min-width:32rpx;', 'min-width:56rpx;'))), '反证：宽度改动必红；');
ok(!B(mut(W, base, mut(base, 'text-align:left;', 'text-align:right;'))), '反证：对齐改回右对齐必红（现钉左对齐）');
ok(!B(mut(W, base, mut(base, 'font-weight:400;', 'font-weight:600;'))), '反证：字重加粗必红');
ok(!B(W + '\n.lite .rkn{ color:var(--gray); }'), '反证：.lite 降级里把字色盖回灰必红');
console.log('\n' + (bad ? '❌ d5962 失败 ' + bad + ' 项' : '✅ d5962 全过 ' + n + ' 项'));
process.exit(bad ? 1 : 0);
