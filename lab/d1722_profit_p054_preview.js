// d1722 · P054 profit 照 23-profit 定稿（E13d wp7）：参考＝小节标签＋单行细卡并排数格；客户报价大数输入框有宽度；交货纯字
const fs = require('fs'), path = require('path');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const D = path.join(__dirname, '..', 'miniprogram', 'pages', 'profit');
const wx = fs.readFileSync(path.join(D, 'index.wxml'), 'utf8'), ss = fs.readFileSync(path.join(D, 'index.wxss'), 'utf8');
const ref = wx.slice(wx.indexOf('aia-lb'), wx.indexOf('<!-- 结论先行'));
ok(!/<ai-card/.test(wx) && !/aia-why|aic-gen|AI 建议/.test(ref), '参考：不用通用 ai-card，无 AI 建议标签、生成时间、说明行、脚注');
ok(!/aia-k">保本价/.test(ref) && /aia-k">参考区间/.test(ref), '参考：问770 不再显示保本价（加权口径），只留参考区间');
// 问1044 主包压缩后样式为紧凑写法（无空格）；width 由 320rpx 改 auto，宽度下限仍由 flex-basis 与 min-width 各 320rpx 保证
ok(/\.page\.v24 \.biginv\{ ?flex:1 1 320rpx; ?width:(?:320rpx|auto); ?min-width:320rpx;? ?\}/.test(ss), '客户报价大数输入框宽度≥320rpx（不再 0 宽）');
ok(/\.page\.v24 \.dirseg\{ ?background:none; ?padding:0; ?margin:0;? ?\}/.test(ss) && /\.page\.v24 \.db\.on\{ ?background:none; ?box-shadow:none;? ?\}/.test(ss), '交货＝纯字（无分段胶囊底）');
ok(/class="db \{\{deliver \? '' : 'on'\}\}" data-d="" bindtap="onDeliver">自提[\s\S]*配送/.test(wx), '自提／配送点击与流转不变');
console.log(bad ? '\n❌ d1722 ' + bad + ' 项不过' : '\n✅ d1722 全部通过'); process.exit(bad ? 1 : 0);
