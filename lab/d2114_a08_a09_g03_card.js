// d2114 · A08/A09：G03 回答卡动作行补「去提计划」；挂牌区间、口径各占一行
const run = require('./_a7lib');
run('d2114 G03 回答卡', (rd, ok) => {
  const x = rd('pages/aiask/index.wxml'), j = rd('pages/aiask/index.js');
  const cap = (x.match(/<view class="shcap">[\s\S]*?<\/view>/) || [''])[0];
  /* 2026-11-02 问469：G03 卡上的「复制／再问／去提计划」动作行（.shcap）整行删除，改钉为：行不在（wxml 无 shcap、wxss 无 .shcap 样式规则（846 行动画列表里残留一个 .ai .shcap 选择器，只报告）、无 goSellPlan 入口）；跳转函数 goSellPlan 仍留在 js（下一条钉）。回答自带的复制仍在 .acts 里 */
  ok(!/class="shcap"/.test(x) && !/^\.(ai |page[^{]* )?\.?shcap[^{]*\{[^}]*(padding|font|color|height)/m.test(rd('pages/aiask/index.wxss')) && !/bindtap="goSellPlan"/.test(x) && /bindtap="copyMsg"/.test(x), 'A08 动作行（问469 已删）：.shcap 不在、wxml 无 goSellPlan 入口，复制仍在回答动作行');
  ok(/goSellPlan\(\) \{ go\('navigateTo', '\/pages\/plan\/index/.test(j), 'A08 跳项目已有的提计划页');
  const shr = (x.match(/<view class="shr"[\s\S]*?<\/view>\s*<\/view>/) || [''])[0];
  ok((shr.match(/class="shrw"/g) || []).length === 2, 'A09 两个独立行');
  ok(/<text class="nmk">挂牌区间<\/text><text class="nmv">\{\{item\.sh\.range\.text\}\}/.test(shr), 'A09 第一行「挂牌区间｜值」');
  ok(/<text class="nmk">口径<\/text><text class="nmv shrl">\{\{item\.sh\.range\.label\}\}/.test(shr), 'A09 第二行「口径｜…」');
}, [
  { name: 'A08 把 .shcap 动作行加回来（问469 已删）', fn: (f, t) => f === 'pages/aiask/index.wxml' ? t + '<view class="shcap"><text class="cap" bindtap="goSellPlan">去提计划</text></view>' : t },
  { name: 'A09 口径并回一行', fn: (f, t) => f === 'pages/aiask/index.wxml' ? t.replace('<text class="nmk">口径</text>', '<text class="nmk">口径 </text>') : t }
]);
