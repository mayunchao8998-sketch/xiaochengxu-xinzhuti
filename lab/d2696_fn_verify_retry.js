// -*- coding: utf-8 -*-
// d2696 · 问089-2-11：核数只收紧——自己乘出来的数拦下，重试提示指向对应成品工具
//   r1 retryNote 带「改调对应的成品工具」及七个工具名
//   r2 index.js 仍保留字面 asst.retryNote(bad)（d2500／d2294／d2460 钉住的文案入口）
//   r3 「30 吨整单 92610 元」这类自乘数被判无出处；工具回显的 3,087.00 放行
//   r4 两步减出来的 206 被判无出处
//   反证：D2696_MUT=1 撤掉提示句，必须变红
const fs = require('fs');
const { mutate } = require('./d2690_common');
if (process.env.D2696_MUT === '1') mutate(/cloudfunctions\/ai\/assistant\.js$/, [['自己乘、减出来的数，改调对应的成品工具', '']]);
const { asst, run, T, REPO } = require('./d2690_fn_common');
(async () => {
  const note = asst.retryNote(['2984']);
  T.ok(/改调对应的成品工具/.test(note) && ['采购价', '报价空间', '保本价', '压库利息', '亏本判断', '可用现金', '货值'].every(w => note.indexOf(w) >= 0), 'r1 重试提示指向成品工具');
  T.ok(/asst\.retryNote\(bad\.filter\(/.test(fs.readFileSync(REPO + '/cloudfunctions/ai/index.js', 'utf8')), 'r2 index.js 字面 asst.retryNote(bad.filter( 还在（问607 起重试提示只带没落进工具数的数）');
  const p = await run('o-bT', 'getPurchasePrice', { spec: 'Φ18×9000' });
  const src = [JSON.stringify(p)];
  const bad1 = asst.unverifiedNumbers('采购价说明：30 吨整单 92610 元。', src, [], {});
  T.ok(bad1.indexOf('92610') >= 0, 'r3 自乘数 92610 被拦：' + JSON.stringify(bad1));
  const num = '3,087.00';
  T.ok(String(p.text).indexOf(num) >= 0 && asst.unverifiedNumbers('采购价 ' + num + ' 元。', src, [], {}).length === 0, 'r3 工具回显的数放行：' + num);
  const bad2 = asst.unverifiedNumbers('采购价 3190-206=2984 元', src, [], {});
  T.ok(bad2.indexOf('206') >= 0, 'r4 两步减出来的 206 被拦：' + JSON.stringify(bad2));
  T.end();
})();
