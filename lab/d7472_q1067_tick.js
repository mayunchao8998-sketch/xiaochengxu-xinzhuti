// -*- coding: utf-8 -*-
'use strict';
// d7472 问1067／1070／1071／1076／1077 看板滚动条：只照字段读；缺字段那一条不出；点进价格页定位到层；样式照定稿。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
const B = require(path.join(MP, 'utils/marketbrief.js'));
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
const base = () => ({ title: '下周偏弱，正文写 3300', view: { dir: '跌', range: '2970～3020', mid: 2995, delta: -10 },
  layers: [{ n: 1, name: '期货', head: '押跌的多' }, { n: 2, name: '原料', head: '成本两头拉' }, { n: 3, name: '库存', head: '减得慢' }] });
let t = B.tickOf(base());
ok(t.length === 4 && t[0].tg === '观点' && t[0].ly === -1, '第一条是「观点」（不叫结论），其后每层一条');
ok(t[0].tx === '下周可能跌，最可能 2995' && t[0].ar === 'd', '观点句照 v3：「下周可能{view.dir}，最可能 {view.mid}」，箭头只看 view.dir（跌 d）');
let bq = base(); bq.view = { dir: '涨', mid: 3100 }; ok(B.tickOf(bq)[0].ar === 'u' && B.tickOf(bq)[0].tx === '下周可能涨，最可能 3100', '涨：箭头 u');
bq.view = { dir: '持平', mid: 3100 }; ok(B.tickOf(bq)[0].ar === 'f', '持平：箭头 f');
bq.view = { dir: '不明', mid: 3100 }; ok(B.tickOf(bq)[0].ar === '' && B.tickOf(bq)[0].tx === '最可能 3100', '反证：dir 不明不写方向、无箭头');
bq.view = { mid: 3100 }; ok(B.tickOf(bq)[0].ar === '' && !/下周可能/.test(B.tickOf(bq)[0].tx), '反证：缺 dir 不写方向、无箭头');
ok(!/delta|比现在/.test(JSON.stringify(B.tickOf(base())[0])), '观点条不再带「比现在」');
ok(t[1].tg === '期货' && t[1].tx === '押跌的多' && t[1].ly === 0 && t[3].ly === 2, '层条：标签＝layers[].name，句子＝layers[].head，ly＝层序');
// 反证：缺字段不出、不编
let b = base(); b.view = { dir: '跌', range: '2970～3020' }; t = B.tickOf(b); ok(t[0].tx === '下周可能跌，预计 2970～3020', 'mid 缺：退用 view.range');
b = base(); b.view = {}; t = B.tickOf(b); ok(t.length === 3 && t[0].tg === '期货', 'range、mid 都缺：观点这一条不出，不编');
b = base(); b.layers[1].head = ''; delete b.layers[2].name; t = B.tickOf(b); ok(t.length === 2 && t[1].tg === '期货', '层缺 head 或缺 name：该层这一条不出');
b = base(); b.view = { range: '', mid: 0, delta: 0 }; t = B.tickOf(b); ok(t[0].tx === '最可能 0', 'mid＝0 照显示 0（不当缺）');
ok(B.tickOf(null).length === 0 && B.tickOf({}).length === 0 && B.tickOf({ view: { mid: 1 } }).length === 0, '没有稿子（null、无标题）：整行不出');
{ let bt = base(); bt.title = '下周小跌，正文写 3300'; ok(B.tickOf(bt)[0].tx === '下周可能小跌，最可能 2995', '方向词与标题染色词同源：标题里是「小跌」就写「下周可能小跌」');
  bt.title = '下周略涨'; bt.view.dir = '涨'; ok(B.tickOf(bt)[0].tx === '下周可能略涨，最可能 2995', '「略涨」同源');
  bt.title = '下周偏弱'; ok(B.tickOf(bt)[0].tx === '下周可能涨，最可能 2995', '反证：标题认不出方向词，退回 view.dir 单字，不编');
  bt.title = '下周小涨'; bt.view.dir = '跌'; ok(B.tickOf(bt)[0].tx === '下周可能跌，最可能 2995', '反证：标题里是别的方向的词（小涨）不取，只认与 view.dir 同向的'); }
ok(!/3300/.test(JSON.stringify(B.tickOf(base()))), '不从 title 的文字里取数');
// 接线
const J = rd('pages/stock/index.js'), X = rd('pages/stock/index.wxml'), S = rd('pages/stock/index.wxss'), P = rd('pages/prices/index.js'), BR = rd('utils/marketbrief.js');
// 问1189-04：滚动条挪出指导价卡，独立一条夹在利润卡与指导价卡之间；旧位置（标题行后、分段控件前）的判据作废
ok(/class="tk tk-solo" wx:if="\{\{tk && dp && dpRole\}\}"/.test(X) && X.indexOf('class="tk tk-solo"') < X.indexOf('class="card dp"') && X.indexOf('class="card dp"') < X.indexOf('class="dp-hd"') && X.split('class="tk ').length === 2, '滚动条独立一条在指导价卡之前（只出一处），无稿子不出');
ok(/it\.nw\) \{ this\._tkStop\(\); this\.setData\(\{ nc: it\.nw \}\)/.test(J) && /pages\/prices\/index\?ly=' \+ it\.ly/.test(J), '问1253：热点、政策帧点开半屏大卡片（nc），观点、分析层帧仍带层序进价格页');
ok(/this\._ly/.test(P) && /layerOpen = this\._ly/.test(P), '价格页按 ly 展开对应层');
ok(/motion\(\) === 'low'/.test(J) && /_tkStop\(\)/.test(J), '低动态档停在第一条；离开页面停定时器');
ok(/prefers-reduced-motion:reduce\)\{ \.tk-i\{ transition:none/.test(S), '减弱动态效果：无过渡');
const tk = S.slice(S.indexOf('.tk{'));
ok(/rgba\(255,226,140,\.48\),rgba\(255,240,190,\.62\)/.test(tk) && /blur\(30px\) saturate\(1\.5\)/.test(tk) && /var\(--sh-glass\),var\(--sh-ring\),var\(--sh-float\)/.test(tk), '底色照问1076 定稿：双层渐变＋blur30＋四层阴影');
ok(/\.tk-tg\{(?=[^}]*#7A4500)(?=[^}]*font-weight:600)/.test(tk) && /\.tk-i\{[^}]*#4A4F4E/.test(tk) && /#AB6400/.test(B.tkIcons().chev ? Buffer.from(B.tkIcons().chev.split(',')[1], 'base64').toString() : ''), '标签 #7A4500／600、正文 #4A4F4E、chev SVG 描边 #AB6400');
{
  const ic = B.tkIcons(), dc = k => Buffer.from(ic[k].split(',')[1], 'base64').toString();
  ok(/stroke="#218358"/.test(dc('d')) && /stroke="#CE2C31"/.test(dc('u')) && /stroke="#7A7F7E"/.test(dc('f')), '箭头色 跌 #218358／涨 #CE2C31／平 #7A7F7E');
  ok(/\.tk-i\{[^}]*font-size:var\(--fs-2\)/.test(tk) && /\.tk-i\{[^}]*gap:8rpx/.test(tk) && /\.tk-tg\{[^}]*padding:0 10rpx/.test(tk), '正文 28rpx、标签与正文间距 8rpx、标签左右内边距 10rpx');
  ok(/\.tk-chev\{[^}]*width:32rpx;[^}]*height:32rpx/.test(tk) && !/\.tk-chev\{[^}]*(rotate|border)/.test(tk) && /<image class="tk-chev"/.test(X), 'chev 32rpx、用图不用旋转边框（反证：无 rotate／border）');
  ok(/@media \(max-width:340px\)\{[^}]*\.tk-i\{[^}]*font-size:30rpx/.test(tk) && !/@media \(max-width:340px\)\{[^}]*\.tk-i\{[^}]*font-size:26rpx/.test(tk), '320 档字号 30rpx（26rpx 在 320 宽只有 11.1px，反证：不再是 26rpx）');
  ok(/wx:if="\{\{item\.ar\}\}"/.test(X), '箭头缺则不出');
}
ok(!/\.tk-tg\{[^}]*background/.test(tk), '标签去白底（问1077）');
ok(/height:88rpx/.test(tk) && /margin:16rpx -16rpx 0/.test(tk) && /@media \(max-width:340px\)/.test(tk), '热区 88rpx、间距换算、320 下规则');
ok(!/animation|left:|width:\s*\d+rpx;?\s*}\s*\.tk-i/.test(tk.match(/\.tk-i\{[^}]*\}/)[0].replace(/left:0;/, '')), '动效只用 transform／opacity');
// 冻结面：闻喜库与 ROLE_TABS 不沾
ok(!/marketBrief|loadTick/.test(rd('pages/wxtask/index.js')), '闻喜库不沾');
ok(/只读字段|read/.test(BR) && !/\.body\b/.test(BR.slice(BR.indexOf('function tickOf'), BR.indexOf('function load()'))), 'tickOf 不碰 body');
console.log(bad ? '❌ d7472 有 ' + bad + ' 项不过' : '✅ d7472 全部通过'); process.exit(bad ? 1 : 0);
