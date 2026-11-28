// 10-09 Y 路 18c 预览取数：桩业务单 → 真云函数 weeklyreport.js（sealLastFullWeek 逐周封存进内存库、serve 出回包）→ 写 JSON。
// 页面 data 再由 flow1112-预览周报CDF.js 跑真 pages/report/index.js 的 view() 与 agedOpen/noteOpen/trendPick 算出，本文件不手写任何页面字段。
// 用法：node gen1112-周报CDF.js  → 同目录 flow1112-周报CDF.json
'use strict';
const fs = require('fs'), path = require('path');
const W = require('../../../cloudfunctions/api/weeklyreport.js');

const A = 'Φ16×9000', B = 'Φ20×12000', C = 'Φ25×12000';
const IN = (id, date, spec, w, price) => ({ _id: id, code: 'RK' + id, mode: 'in', date, orgUnit: '电商分公司', items: [price ? { spec, weight: w, settled: true, costPrice: price, costAmount: w * price } : { spec, weight: w, settled: false, costPrice: 0 }] });
const OUT = (id, date, spec, w, p) => ({ _id: id, code: 'CK' + id, mode: 'out', date, orgUnit: '电商分公司', salesOpenid: 'fake-sales-a', payStatus: 'paid', items: [{ spec, weight: w, saleAmount: Math.round(w * p) }] });
const day = (s, n) => new Date(Date.parse(s + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);

// 10 周业务：每周一进 A、周四出 A（量价逐周变）；B 两周进一次；8 月初一批 B 一直没卖完（库龄货）
function docs(withUnpriced) {
  const d = [IN('b0', '2026-08-03', B, 40, 3150)];
  const inW = [30, 28, 32, 30, 26, 34, 30, 28, 31, 30], outW = [24, 27, 22, 30, 25, 29, 33, 26, 28, 30];
  const inP = [3010, 3030, 3020, 3060, 3080, 3050, 3090, 3110, 3100, 3120], outP = [3290, 3320, 3300, 3360, 3330, 3390, 3420, 3380, 3410, 3450];
  for (let k = 0; k < 10; k++) {
    const mon = day('2026-08-03', 7 * k);
    d.push(IN('a' + k, mon, A, inW[k], inP[k]));
    d.push(OUT('o' + k, day(mon, 3), A, outW[k], outP[k]));
    if (k % 2 === 1) { d.push(IN('bb' + k, day(mon, 1), B, 12, 3180 + 10 * k)); d.push(OUT('ob' + k, day(mon, 4), B, 10, 3470 + 8 * k)); }
  }
  if (withUnpriced) d.push(IN('c0', '2026-08-12', C, 6.5, 0), IN('c1', '2026-08-12', C, 20, 3240), OUT('oc', '2026-09-02', C, 8, 3500));
  return d;
}
const src = rows => ({ complete: true, stable: true, rows });
const sourcesOf = (all, upTo) => ({ orders: src(all.filter(o => o.date <= upTo)), prices: src([]), plans: src([{ _id: 'p1', status: 'pending', createTime: '2026-10-09T00:00:00Z' }]),
  users: src([{ _id: 'u1', role: 'boss', status: 'active', orgUnit: '公司领导' }]), millstock: src([{ _id: 'CONFIG', fundBatches: [] }]) });

const TODAY = '2026-10-11';   // 周日：本周 10-05～10-11，比较期止日 10-04 是周日 → 读封存点
// 逐周封存（真 sealLastFullWeek，today 取该周之后的周一）；skip＝没封存的周；oldVer＝封存早于 inventoryValuationVersion 字段的旧快照
async function sealAll(all, skip, oldVer) {
  const mem = {};
  const db = { collection: () => ({ add: async ({ data }) => { mem[data._id] = data; }, doc: id => ({ get: async () => ({ data: mem[id] }) }) }) };
  const box = {};
  const readSnapshot = async (scope, week) => box[scope + '|' + week.join('|')] || null;
  for (let k = 0; k < 10; k++) {
    const sun = day('2026-08-09', 7 * k), mon = day(sun, 1);
    if (skip.includes(sun)) continue;
    const before = new Set(Object.keys(mem));
    const res = await W.sealLastFullWeek(db, { today: mon, asOfMs: Date.parse(mon + 'T01:00:00Z'), approvalHours: 24, readSnapshot, loadSources: async () => sourcesOf(all, sun) });
    if (!res.ready) throw Error('封存失败 ' + sun + ' ' + JSON.stringify(res));
    Object.keys(mem).filter(id => !before.has(id)).forEach(id => {
      const doc = JSON.parse(JSON.stringify(mem[id]));
      if (oldVer.includes(sun)) delete doc.inventoryValuationVersion;
      box[doc.scopeKey + '|' + doc.period.current.join('|')] = doc;
    });
  }
  return readSnapshot;
}
async function live(all, skip, oldVer) {
  const readSnapshot = await sealAll(all, skip, oldVer);
  return W.serve({ role: 'boss', status: 'active', orgUnit: '公司领导' }, { period: { kind: 'week' } },
    { today: TODAY, asOfMs: Date.parse(TODAY + 'T01:00:00Z'), approvalHours: 24, readSnapshot, loadSources: async () => sourcesOf(all, TODAY) });
}

(async () => {
  const out = {
    normal: await live(docs(false), [], []),                                   // 正常：比较点封存、口径相同，8 周都有封存
    verOff: await live(docs(false), [], ['2026-10-04', '2026-09-27']),        // 比较点是缺版本的旧快照 → 库存差额不出、毛利照比
    gaps: await live(docs(false), ['2026-09-06', '2026-09-13'], ['2026-08-23', '2026-08-30']),   // 两周没封存＋两周旧快照
    unpriced: await live(docs(true), [], [])                                   // 8 月一批 Φ25 没价 → 库龄未计价吨
  };
  for (const [k, r] of Object.entries(out)) {
    if (!r || !r.ready) throw Error(k + ' 未就绪 ' + JSON.stringify(r && r.code));
    console.log(k, '比较来源', r.inventoryComparison ? r.inventoryComparison.source : null, '可比', r.inventoryComparable,
      '库龄吨', r.inventory.aged30Milli, '未计价', r.inventory.aged30UnpricedMilli, '走势有封存', r.trend.points.filter(p => p.sealed).length, '缺版本', r.trend.points.filter(p => p.sealed && !p.inv).length);
  }
  fs.writeFileSync(path.join(__dirname, 'flow1112-周报CDF.json'), JSON.stringify(out));
})().catch(e => { console.error(e); process.exit(1); });
