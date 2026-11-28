// d2115 · A10/A11/A12：来源表头「进价 元/吨」「每日利息 元」可折行；E01 通知单号、日期段长值折行
const run = require('./_a7lib');
run('d2115 长文字溢出', (rd, ok) => {
  const s = rd('pages/aiask/index.wxss').replace(/\s+/g, ''), x = rd('pages/aiask/index.wxml');
  ok(/\.shsrc\.nmg\.th\.nmk\{[^}]*white-space:normal/.test(s), 'A10/A11 表头 white-space:normal');
  ok(/进价 元\/吨/.test(x) && /每日利息 元/.test(x) && /class="nmg th"/.test(x), 'A10/A11 表头文字仍在 .th 行内');
  const fp = (s.match(/\.fcd\.nmv\.fp\{[^}]*\}/g) || []).join('');
  ok(/white-space:normal/.test(fp) && /word-break:break-all/.test(fp), 'A12 通知单号、日期段长值可折行');
  ok(/class="nmv fp">\{\{item\.cfm\.notice\}\}/.test(x) && /class="nmv fp">\{\{f\.period\}\}/.test(x), 'A12 两处长值都挂 .fp');
}, [
  { name: 'A10/A11 撤表头折行', fn: (f, t) => f === 'pages/aiask/index.wxss' ? t.replace('.shsrc .nmg.th .nmk{ white-space:normal;', '.shsrc .nmg.th .nmk{') : t },
  { name: 'A12 撤长值折行', fn: (f, t) => f === 'pages/aiask/index.wxss' ? t.replace('.fcd .nmv.fp{ white-space:normal; word-break:break-all; }', '') : t }
]);
