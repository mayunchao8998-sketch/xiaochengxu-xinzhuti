// -*- coding: utf-8 -*-
// d7004 问197-3：程序批量出题的标准答案补「库存」一类——在库吨＝入库合计−闻喜库填数合计，三位小数，按规格各算各的。
//   考卷只当体温计；这里只验题库自身（答案由程序算、不空、不靠模型）。反证：把库存答案 +0.001 必红。
const g = require('./ai_bank/gen');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗ ' + m); } };
const { items, stub } = g.generate({ seed: 1031 });
const st = items.filter(i => i.意图 === '库存');
ok(st.length > 500, '库存题量够：' + st.length);
ok(st.every(i => typeof i.答 === 'number' && isFinite(i.答)), '库存题全带数字标准答案');
ok(st.every(i => { const d = stub[i.规格]; return Math.abs(i.答 - (d.lots[0].t + d.lots[1].t - d.outs.reduce((a, o) => a + o.filledT, 0))) < 1e-9; }), '库存答案＝入库合计−闻喜库填数合计（不看计划吨）');
ok(st.every(i => Math.abs(i.答 * 1000 - Math.round(i.答 * 1000)) < 1e-6), '库存答案最多三位小数');
ok(items.filter(i => i.意图 === '毛利' || i.意图 === '采购价' || i.意图 === '出库').every(i => typeof i.答 === 'number'), '原三类答案不受影响');
// 反证：答案偏 0.001 必被上面的等式拒
ok(!st.every(i => { const d = stub[i.规格]; return Math.abs((i.答 + 0.001) - (d.lots[0].t + d.lots[1].t - d.outs.reduce((a, o) => a + o.filledT, 0))) < 1e-9; }), '反证：+0.001 红');
console.log(bad ? '失败 ' + bad : '全部通过 ' + n); process.exit(bad ? 1 : 0);
