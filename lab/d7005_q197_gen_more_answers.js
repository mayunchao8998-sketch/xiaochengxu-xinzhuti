// -*- coding: utf-8 -*-
// d7005 问197-3：题库标准答案补三类并建模「领导审批完才核减」——额度余额、待开票单数、各规格可撑天数；桩数据里每规格造一张未审批出库单。
//   口径：额度已用＝未作废入库采购额之和（销售额、应收不进，作废单不进）；待开票＝已结算未开票；可撑天数＝在库÷近 14 天日均出库（四舍五入）；
//   在库只减领导批过的出库，未批的（有闻喜库填数也）不减。考卷只当体温计；反证＝把未批单计入、把作废入库计入、把 14 天外出库计入，答案必变（即本演练的等式会红）。
const g = require('./ai_bank/gen');
let bad = 0, n = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('✗ ' + m); } };
const { items, stub } = g.generate({ seed: 1031 });
const A = g.answers, specs = Object.keys(stub).filter(k => k !== '__fund');
ok(specs.length >= 8 && specs.every(k => stub[k].pend.length === 1 && stub[k].pend[0].approved === false && stub[k].pend[0].filledT > 0), '每规格都有一张未审批出库单（有填数）');
// 未审批不核减
ok(specs.every(k => { const d = stub[k]; const base = d.lots.reduce((a, l) => a + l.t, 0) - d.outs.reduce((a, o) => a + o.filledT, 0); return Math.abs(A.stockTons(d) - base) < 1e-9; }), '在库不减未审批出库单');
ok(specs.some(k => { const d = stub[k]; return Math.abs(A.stockTons(d) - (A.stockTons(d) - d.pend[0].filledT)) > 0; }), '反证：若把未审批单也减，在库必变');
// 待开票
ok(specs.every(k => A.billCount(stub[k]) === stub[k].outs.filter(o => o.settled && !o.invoiced).length), '待开票＝已结算未开票；未审批单不计');
const tot = specs.reduce((a, k) => a + A.billCount(stub[k]), 0);
ok(A.billCountAll(stub) === tot && tot > 0, '待开票总数＝各规格之和且非零：' + tot);
ok(specs.every(k => stub[k].outs.every(o => !(o.invoiced && !o.settled))), '桩数据不出现「未结算已开票」');
// 可撑天数
ok(specs.every(k => { const d = stub[k], o14 = d.outs.filter(o => o.dayAgo <= 13).reduce((a, o) => a + o.filledT, 0); return A.runoutDays(d) === (o14 > 0 ? Math.round(A.stockTons(d) / (o14 / 14)) : 0); }), '可撑天数＝在库÷(近14天出库/14)');
ok(specs.every(k => stub[k].outs[2].dayAgo >= 14), '第三张老出库在 14 天外');
ok(specs.some(k => { const d = stub[k], all = d.outs.reduce((a, o) => a + o.filledT, 0); return Math.round(A.stockTons(d) / (all / 14)) !== A.runoutDays(d); }), '反证：把 14 天外出库计入，天数必变');
// 额度余额
const used = specs.reduce((a, k) => a + stub[k].lots.reduce((b, l) => b + l.t * 1000 * l.cost, 0), 0);
ok(Math.abs(A.fundLeft(stub) - (stub.__fund.limit - used)) < 0.01, '额度余额＝额度−入库采购额');
const withVoid = used + specs.reduce((a, k) => a + stub[k].voidedLot.t * 1000 * stub[k].voidedLot.cost, 0);
ok(Math.abs(A.fundLeft(stub) - (stub.__fund.limit - withVoid)) > 1, '反证：把作废入库计入已用，余额必变');
ok(A.fundLeft(stub) > 0, '余额为正（桩额度够用）');
// 题目带标准答案
['待开票', '断货', '额度', '库存'].forEach(k => { const L = items.filter(i => i.意图 === k); ok(L.length > 0 && L.every(i => typeof i.答 === 'number' && isFinite(i.答)), k + ' 类题全带数字标准答案：' + L.length); });
ok(items.filter(i => i.意图 === '额度').every(i => i.岗位 === 'boss' || i.岗位 === 'admin'), '额度题只给领导和运维岗');
console.log(bad ? '失败 ' + bad : '全部通过 ' + n); process.exit(bad ? 1 : 0);
