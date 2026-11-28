// d2057 · 2026-10-16 F4：成本未知时表里不填 0，写「—」（问1166-03：全站不出待核），和文字口径一致
//   m1 getMargin 按批次：没价的批次，成本价列是「—」，不是 0、不是待核
//   m2 getInboundBatches：没价的批次，成本价、当日采购价列是「—」，不是 0、不是待核；有价的批次照旧是数
//   m3 上批（n=1）文字：没价写「缺成本价」不写「成本 0 元/吨」、不写待核
//   m4 反证：D2057_REVERT=1 换回旧写法，必须红
const fs = require('fs');
if (process.env.D2057_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/ai\/tools2\.js$/.test(String(f))) return t;
    const A = [["(!(L.cost > 0) ? '—' : L.cost + (L.est ? '（估）' : ''))", "(L.cost + (L.est ? '（估）' : ''))"], ["L.cost > 0 ? L.cost + (L.est ? '（估）' : '') : '—', '当日采购价（元/吨）': L.g0 > 0 ? L.g0 : '—'", "L.cost + (L.est ? '（估）' : ''), '当日采购价（元/吨）': L.g0"], ["(L0.cost > 0 ? '，成本 ' + y2(L0.cost) + ' 元/吨' + (L0.est ? '（估）' : '') : '，缺成本价')", "('，成本 ' + y2(L0.cost) + ' 元/吨' + (L0.est ? '（估）' : ''))"]];
    let u = t;
    for (const [a, b] of A) { if (u.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a); process.exit(3); } u = u.split(a).join(b); }
    return u;
  };
}
const { ai, S, as, seed, fake, d } = require('./d2050_common');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  seed(s => { s.orders.push({ _id: 'in2', code: 'RK-2', mode: 'in', voided: false, date: d(2), party: '山西建龙实业', truck: '晋M00002', settleStatus: 'unsettled', items: [{ spec: 'Φ25×9000', weight: 50, pieces: 10 }], totalWeight: 50 }); s.prices = []; });
  const run = async (tool, args, q) => {
    const rec = {}; fake([{ call: tool, args }, { say: '好的。' }], rec); as('o-bT');
    await ai.main({ action: 'assistant', question: q });
    // 问587：工具结果末尾并进【口径】【篇幅】行，只许剥这两类行
    return JSON.parse(String(rec.seen[0] || '').replace(/^[^\n]*\n/, '').replace(/(\n【(?:口径库|口径|篇幅)】[^\n]*)+\s*$/, '') || '{}');
  };
  const m = await run('getMargin', { groupBy: 'batch', from: d(30), to: d(0) }, '近一个月各批次毛利');
  const r2 = (m.table || []).find(r => r.批次 === 'RK-2') || {}, r1 = (m.table || []).find(r => r.批次 === 'RK-1') || {};
  ok(r2['成本价（元/吨）'] === '—', 'm1 没价批次成本价列：' + JSON.stringify(r2['成本价（元/吨）']));
  ok(r1['成本价（元/吨）'] === '3,000.00', 'm1b 有价批次照旧：' + JSON.stringify(r1['成本价（元/吨）']));
  const b = await run('getInboundBatches', { spec: 'Φ25×9000' }, '这个规格进了几批');
  const x = (b.table || [])[0] || {};
  ok(x['成本价（元/吨）'] === '—' && x['当日采购价（元/吨）'] === '—', 'm2 入库批次没价：成本价=' + JSON.stringify(x['成本价（元/吨）']) + ' 采购价=' + JSON.stringify(x['当日采购价（元/吨）']));
  const u = await run('getInboundBatches', { spec: 'Φ25×9000', n: 1 }, '这个规格进了几批，上一批成本价多少');
  ok(/缺成本价/.test(String(u.text)) && !/成本 0 元/.test(String(u.text)) && !/待核/.test(String(u.text) + JSON.stringify(u.table || [])), 'm3 上批文字：' + String(u.text).slice(0, 80));
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
