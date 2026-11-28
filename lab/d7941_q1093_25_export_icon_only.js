// -*- coding: utf-8 -*-
// d7941 · 问1093-25（问1043）：导出等操作钮只放线性图标、不加文字——全站 exportListX 钮（排除冻结的 pages/aiask）：
//   ①每个钮都带 xo 修饰类＋aria-label="导出"，钮内不含「导出」文字节点 ②app.wxss 有 .xbtn.xo 中性玻璃圆钮（88rpx 圆）③图标用线性 zdl／n3-ic，不用 ↓ 文字符。
// 反证 MUT=1：把 climit 的钮改回图标＋文字 → 红。
'use strict';
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram'), MUT = process.env.MUT === '1';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (/aiask$/.test(e.name) ? [] : walk(path.join(d, e.name))) : [path.join(d, e.name)]);
const files = walk(path.join(MP, 'pages')).filter(f => /\.wxml$/.test(f));
console.log('\n【d7941】问1093-25 导出钮去文字' + (MUT ? '（反证）' : ''));
let n = 0;
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8');
  if (MUT && /pages\/climit\/index\.wxml$/.test(f)) s = s.replace('<text class="zdl"></text></view>', '<text class="zdl"></text>导出</view>');
  const re = /<view class="([^"]*)"[^>]*catchtap="exportListX"[^>]*>([\s\S]*?)<\/view>(?=<\/view>|\s*<)/g; let m;
  const rel = path.relative(MP, f);
  while ((m = re.exec(s))) {
    n++;
    const tag = m[0].slice(0, m[0].indexOf('>') + 1), inner = m[2];
    ok(/\bxo\b/.test(m[1]) && /aria-label="导出"/.test(tag) && !/导出/.test(inner.replace(/aria-label="导出"/g, '')) && !/↓/.test(inner) && /zdl|n3-ic/.test(inner + m[0]), rel + ' 第 ' + n + ' 个导出钮：图标圆钮、无文字');
  }
}
ok(n === 11, '扫到导出钮 ' + n + ' 个（恰好 11；问1184-02 删 pages/unitstock 寄存货页后少 1 个）');
const css = fs.readFileSync(path.join(MP, 'app.wxss'), 'utf8');
ok(/\.xbtn\.xo,\.n3-x\.xo\{[^}]*width:88rpx[^}]*border-radius:50%[^}]*backdrop-filter:blur\(12px\)/.test(css), 'app.wxss：.xbtn.xo 中性玻璃 88rpx 圆钮');
console.log(bad ? '\n❌ d7941 有 ' + bad + ' 处不对' : '\n✅ d7941 全部通过'); process.exit(bad ? 1 : 0);
