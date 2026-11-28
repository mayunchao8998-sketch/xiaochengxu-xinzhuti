// d2742 · 问088 L053：工具「查到空」和「出错了」分两句人话。
// 反证：把 cloudfunctions/ai/assistant.js 还原到上一提交重跑，第 1、3 项红。末行「共 N 项，通过 M，失败 K」。
const { asst } = require('./d2050_common');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const err = { tool: 'getStock', result: { error: '云函数超时' } };
const empty = { tool: 'getArrivals', result: { text: '今天没有到货', table: [] } };
const denied = { tool: 'getMargin', denied: true };
const t1 = asst.emptyFix('Φ18×9000 在库 98 吨。', [err], '库存多少', '2026-09-20');
ok(/^这次查询出错了，没取到数据。/.test(t1) && !/98/.test(t1), '1 全部工具出错：说出错，并删掉无出处的数');
const t2 = asst.emptyFix('今天到了 5 车。', [empty], '今天到了几车', '2026-09-20');
ok(/^没查到符合条件的数据。/.test(t2), '2 查到空：仍说没查到符合条件的数据（原样不变）');
const t3 = asst.emptyFix('今天到了 5 车。', [err, empty], '今天到了几车', '2026-09-20');
ok(/^没查到符合条件的数据。/.test(t3), '3 一错一空混合：不说成全出错');
const t4 = asst.emptyFix('这个我看不了。', [denied], 'q', '2026-09-20');
ok(!/出错/.test(t4), '4 被拒不说成出错');
const t5 = asst.emptyFix('查询出错，取不到数据。', [err], 'q', '2026-09-20');
ok(t5 === '查询出错，取不到数据。', '5 回答自己已承认取不到，不重复加');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
