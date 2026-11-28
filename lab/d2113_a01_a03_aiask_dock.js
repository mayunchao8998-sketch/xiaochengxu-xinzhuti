// d2113 · A01/A02/A03：aiask 页底部「内容由AI生成」；四图标快捷钮固定最底（欢迎态、对话态同一位置）；新对话胶囊保留（无其他入口）
// 2026-10-31 只换锚点，判据不变：任务12 aiask 去快捷钮／推荐行图标，原「存在」类断言换成「不存在」（只更严）
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const run = require('./_a7lib');
run('d2113 aiask 底部', (rd, ok) => {
  const x = rd('pages/aiask/index.wxml'), s = rd('pages/aiask/index.wxss');
  ok(/class="aigen">内容由AI生成</.test(x), 'A01 页底有「内容由AI生成」');
  ok(/\.aigen\{[^}]*text-align:center/.test(s.replace(/\s+/g, '')) && /\.aigen\{[^}]*font-size:2\d{1}rpx/.test(s.replace(/\s+/g, '')), 'A01 小号居中');
  const dock = (x.match(/<view class="dockq">[\s\S]*?<view class="aigen">/) || [''])[0];
  // 问207 用户 10-31 令：四图标快捷钮作废，原「在 dock 里／只有一处／输入条抬到快捷钮之上」改成「无快捷钮节点、无 hasq 抬高」
  ok(!/class="quick"|tapQuick"><view class="qi"/.test(x), 'A02 问207 无图标快捷钮（wxml 无 .quick）');
  ok(!/\bquick\b[^"]*"[^>]*scroll-x|<scroll-view class="quick"/.test(x) && !/hasq/.test(x) && !/\.hasq/.test(s), 'A02 问207 无 .quick 节点、无 hasq 抬高规则');
  ok(/\.dockq\{[^}]*position:fixed/.test(s.replace(/\s+/g, '')), 'A02 dock 固定在页底');
  ok(!/\.page\.hasq/.test(s), 'A02 问207 输入条无「抬到快捷钮之上」规则');
  // 2026-11-16 问1104-32：问088（09c9e9878）起顶部新对话钮由 .hdb.hdw 胶囊改成 .hdb 内 .gi.np 图标圆钮；判据「入口只有一个、挂 bindtap=newChat、在 .hdb 上」不变
  ok(/class="hdb"[^>]*bindtap="newChat"[^>]*>\s*<view class="gi np">/.test(x) && (x.match(/bindtap="newChat"/g) || []).length === 1, 'A03 无其他新对话入口，顶部 .hdb 图标钮唯一（问088 起不再是胶囊）');
}, [
  { name: 'A01 去掉 AI 标识', fn: (f, t) => f === 'pages/aiask/index.wxml' ? t.rg('>内容由AI生成<', '><') : t },
  { name: 'A02 快捷钮又渲染（问207 撤修）', fn: (f, t) => f === 'pages/aiask/index.wxml' ? t.rg('<view class="aigen">', '<scroll-view class="quick" scroll-x></scroll-view><view class="aigen">') : t }
]);
