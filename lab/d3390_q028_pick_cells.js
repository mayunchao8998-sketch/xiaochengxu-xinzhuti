// d3390 · 问028：aiask 导出勾选行不再用「 · 」串三项，改数格（客户／规格／日期，标签在上、值在下）
// 撤修反证：D3390_REVERT=1 在内存里把 wxml 换回修前写法，a1～a4 必须红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  \u2705 ' : '  \u274c ') + id + ' ' + m); if (!c) bad++; };
const REVERT = process.env.D3390_REVERT === '1';
const root = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
let wxml = fs.readFileSync(path.join(root, 'index.wxml'), 'utf8');
const wxss = fs.readFileSync(path.join(root, 'index.wxss'), 'utf8');
if (REVERT) wxml = wxml.rg(/<view class="nmg pkg">[\s\S]*?<\/view><\/view><\/view>/, '<view class="pk2">{{p.cust}} · {{p.spec}} · {{p.date}}</view>');
console.log('\u3010d3390\u3011\u95ee028 \u52fe\u9009\u884c\u6570\u683c' + (REVERT ? '\uff08\u64a4\u4fee\uff09' : ''));
const i = wxml.indexOf('class="pkr"'), j = wxml.indexOf('<view class="fbt">', i);
const blk = wxml.slice(i, j);
ok('a1', !/\{\{p\.cust\}\} · \{\{p\.spec\}\}|\{\{p\.spec\}\} · \{\{p\.date\}\}/.test(blk) && blk.indexOf(' \u00b7 ') < 0, '\u52fe\u9009\u884c\u91cc\u4e0d\u518d\u6709\u300c \u00b7 \u300d\u4e32\u4e09\u9879');
['cust:\u5ba2\u6237', 'spec:\u89c4\u683c', 'date:\u65e5\u671f'].forEach((x, k) => {
  const [f, lab] = x.split(':');
  ok('a2.' + (k + 1), new RegExp('<view class="nmc[^"]*"><text class="nmk">' + lab + '</text><text class="nmv pkv">\\{\\{p\\.' + f + '\\}\\}</text></view>').test(blk), lab + ' \u5728\u72ec\u7acb\u7684\u6570\u683c\u91cc\uff08\u6807\u7b7e\u5728\u4e0a\u3001\u503c\u5728\u4e0b\uff09');
});
ok('a3', (blk.match(/class="nmc/g) || []).length === 3, '\u4e00\u884c\u6070\u597d\u4e09\u683c');
ok('a4', /\.fcd \.pkg \.nmv\.pkv\{[^}]*font-size:24rpx/.test(wxss) && /\.pkg\{[^}]*padding-left:64rpx/.test(wxss), '\u6837\u5f0f\u5df2\u5199\uff1a\u503c 24rpx\u3001\u7f29\u8fdb 64rpx\uff088 \u7684\u500d\u6570\uff09');
const rp = (wxss.match(/\.(pkg|pkv|fcd \.pkg[^{]*)\{[^}]*\}/g) || []).join('').match(/-?\d+rpx/g) || [];
ok('a5', rp.every(x => Number(x.replace('rpx', '')) % 8 === 0), '\u65b0\u589e\u6837\u5f0f\u7684 rpx \u5168\u662f 8 \u7684\u500d\u6570\uff1a' + rp.join(','));
console.log(bad ? '\n\u274c d3390 \u6709 ' + bad + ' \u5904\u4e0d\u5bf9' : '\n\u2705 d3390 \u5168\u8fc7');
process.exit(bad ? 1 : 0);
