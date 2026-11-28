// -*- coding: utf-8 -*-
// 问1093-09 退回二（赚钱页）：① 「这一单」元带单位进标签、两位小数加千分位；② 列头「单吨盈亏（元/吨）」不折行。
// 反证 MUT=1：把 yuan2 改回整数、标签去掉单位、nowrap 去掉，应全红。
const fs = require('fs'), path = require('path');
const MUT = process.env.MUT === '1';
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/profit', f), 'utf8');
let js = rd('index.js'), wx = rd('index.wxml'), ss = rd('index.wxss');
if (MUT) {
  js = js.replace(/sign\(bt\) \+ yuan2\(bt\)/, 'sign(bt) + money(Math.abs(bt))').replace(/sign\(total\) \+ yuan2\(total\)/, 'sign(total) + money(Math.abs(total))').replace(/sign\(profitFen\) \+ yuan2\(profitFen \/ 100\)/, 'sign(profitFen) + money(Math.abs(profitFen / 100))');
  wx = wx.replace('这一单（元）', '这一单'); ss = ss.replace('white-space:nowrap;', '');
}
console.log('\n【d7944】问1093-09 退回二 赚钱页' + (MUT ? '（反证）' : ''));
const m = js.match(/function yuan2\(n\) \{[^\n]*\}/);
ok(!!m, 'yuan2 存在');
const yuan2 = m ? new Function(m[0] + '; return yuan2;')() : null;
ok(yuan2 && yuan2(-7850) === '7,850.00' && yuan2(1482.054) === '1,482.05' && yuan2(0) === '0.00' && yuan2(1234567.5) === '1,234,567.50', 'yuan2：两位小数加千分位（取绝对值，符号在外）');
ok((js.match(/yuan2\(/g) || []).length >= 4, '结论区、分批、其他规格三处合计都用 yuan2');
ok(!/total:[^\n]*money\(/.test(js), '三处 total 不再用整数 money');
ok(wx.includes('<text class="prtk">这一单（元）</text><text class="prtv">{{item.total}}</text>'), '其他规格：「这一单（元）」标签在上、数在下');
ok(!/这一单 \{\{item\.total\}\}/.test(wx), '没有「这一单 数」串在一起');
ok(/\.lh \.l3\{[^}]*white-space:nowrap/.test(ss) && !/\.lh \.l3\{[^}]*width:\d+rpx/.test(ss), '列头「单吨盈亏（元/吨）」不折行、不定死宽度');
ok(wx.includes('<text class="l3">单吨盈亏（元/吨）</text>'), '列头标签不缩写');
console.log(bad ? '\n❌ d7944 有 ' + bad + ' 项失败' : '\n✅ d7944 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
