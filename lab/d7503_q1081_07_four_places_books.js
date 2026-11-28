// -*- coding: utf-8 -*-
'use strict';
// d7503 · 问1081-07 式7「四处同数」（集采、本部两本账）
//   同一本账、同一规格、同一截止日：页面（stockRemain／periodKpi）、FIFO 剩余层、AI（ai/core stockBySpec＋fifoWin）、周报（weeklyreport.bookSources＋build）、
//   导出（export/index.js 真源码里的取本账单据谓词＋入库采购额取价）的 在库吨、在库货值、毛利，逐字符相同（吨 3 位、元 2 位字符串）。
//   每本账的「看那本账」入口各处写法不同，共同口径是：按 stockOwner 取本账单据、去掉货主标记，再走同一套引擎——这里每处都按它真实的取法做。
//   反证：①把一处喂成混账（不按账取）→ 比对必须不一致（本文件内）；②撤掉周报 bookSources 取账／导出本账谓词（d7503m）→ 本演练必须变红。
// 只许更严：容差 0 毫吨、0 分。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), CF = p => path.join(ROOT, 'cloudfunctions', p);
const P = require(CF('api/price.js')), K = require(CF('api/kpi.js')), F = require(CF('api/fifo.js')), WR = require(CF('api/weeklyreport.js')), AI = require(CF('ai/core.js'));
const { functions } = require('./r2scan.js'), LIB = require('./d7500_q1081_recompute_lib.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  不过 ' + m); } };
const JC = '集采分公司', BB = '物资贸易总部';
const S25 = '螺纹钢Φ25×12000', S20 = '螺纹钢Φ20×12000';
const inn = (c, d, w, p, spec, own) => ({ _id: c, code: c, mode: 'in', date: d, stockOwner: own, items: [{ spec, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] });
const out = (c, d, w, s, spec, own) => ({ _id: c, code: c, mode: 'out', wxStatus: 'done', date: d, stockOwner: own, items: [{ spec, weight: w, salePrice: s, saleAmount: Math.round(w * s * 100) / 100 }] });
const W = ['2026-10-01', '2026-10-31'], TODAY = '2026-11-10', CUT = TODAY;
const ALL = [
  // 集采：Φ25 两批入、两出（第二出跨两批）；Φ20 一入一出留 1.234 吨
  inn('JR1', '2026-10-02', 20, 3100, S25, JC), inn('JR2', '2026-10-05', 15, 3200.55, S25, JC), out('JC1', '2026-10-08', 12, 3600, S25, JC), out('JC2', '2026-10-20', 18.125, 3650.5, S25, JC),
  inn('JR3', '2026-10-03', 6.5, 3010.25, S20, JC), out('JC3', '2026-10-12', 5.266, 3400, S20, JC),
  // 本部：Φ25 三入两出；Φ20 超卖 0.5 吨（只入 2 出 2.5）
  inn('BR1', '2026-10-03', 40, 3300, S25, BB), out('BC1', '2026-10-10', 25, 3700, S25, BB), inn('BR2', '2026-10-12', 10.333, 3250.1, S25, BB), out('BC2', '2026-10-25', 14.8, 3720.75, S25, BB),
  inn('BR3', '2026-10-04', 2, 3000, S20, BB), out('BC3', '2026-10-15', 2.5, 3500, S20, BB),
  // 自营账（噪声：不该进任何一本寄存账）
  inn('ZR1', '2026-10-02', 100, 3000, S25, ''), out('ZC1', '2026-10-09', 33, 3500, S25, '')
];
const prices = P.expandPrices([]);
const view = (os, b) => os.filter(o => String(o.stockOwner || '') === b).map(o => Object.assign({}, o, { stockOwner: '' }));   // 各处取本账的共同口径
const t3 = x => (Math.round(x * 1000) / 1000).toFixed(3), y2 = x => (Math.round(x * 100) / 100).toFixed(2);
const fenS = f => y2(f / 100), milliS = m => t3(m / 1000);
const sum = (o, f) => Object.keys(o).reduce((a, k) => a + f(o[k]), 0);

// 导出：取本账单据谓词（真源码那一行）与入库采购额取价（真函数）
const expSrc = fs.readFileSync(CF('export/index.js'), 'utf8');
const pm = expSrc.match(/orders = orders\.filter\(function \(o\) \{ return csOwner \? !!o && o\.stockOwner === csOwner : !\(o && o\.stockOwner\); \}\);/);
ok(!!pm, '导出：取本账单据谓词锚点在（export/index.js）');
const expPick = new Function('csOwner', 'orders', pm ? pm[0] + '\nreturn orders;' : 'return orders;');
function pickFns(rel, names) { const s = fs.readFileSync(CF(rel), 'utf8'); const seen = {}; return functions(s).filter(f => names.indexOf(f.name) >= 0 && !seen[f.name] && (seen[f.name] = 1)).map(f => s.slice(f.start, f.end + 1)).join('\n'); }
const EXPF = new Function('PRICE', 'priceOf', 'require', pickFns('export/index.js', ['normSpecX', 'purchasePrice', 'purchaseAmount', 'n2']) + '\nreturn { purchaseAmount, n2 };')(P, P.priceOf, m => require(CF('export/' + path.basename(m))));

function consumers(book, feed) {   // feed：各处拿到的本账单据（正常＝取本账；反证＝故意喂混账）
  const v = feed.page, R = F.fifoBuild(feed.fifo, (it, o) => P.lineCost(it, o.date, prices), { attribution: 'booking', asOf: CUT });
  const rem = P.stockRemain(v, prices, CUT), pk = K.periodKpi(v, prices, W[0], W[1]);
  const left = F.fifoLeft(R), fw = K.fifoWin(R, W[0], W[1]);
  const ais = AI.stockBySpec(feed.ai, prices, TODAY), aiR = F.fifoBuild(feed.ai, (it, o) => P.lineCost(it, o.date, prices), { attribution: 'booking', asOf: CUT }), aiW = K.fifoWin(aiR, W[0], W[1]);
  const wk = WR.build({ sources: WR.bookSources({
    orders: { complete: true, stable: true, rows: [], consignRows: feed.wk }, prices: { complete: true, stable: true, rows: [] }, plans: { complete: true, stable: true, rows: [] }, users: { complete: true, stable: true, rows: [] },
    millstock: { complete: true, stable: true, rows: [{ _id: 'CONFIG', fundBatches: [], fundLimit: 0 }] } }, book), period: { kind: 'custom', start: W[0], end: W[1] }, today: TODAY, asOfMs: Date.parse(TODAY + 'T12:00:00+08:00') });
  const ex = expPick(book, feed.ex).map(o => Object.assign({}, o, { stockOwner: '' }));
  const exIn = ex.filter(o => o.mode === 'in' && o.date >= W[0] && o.date <= W[1]).reduce((s, o) => s + o.items.reduce((t, it) => t + EXPF.purchaseAmount(it, o.date, prices), 0), 0);
  const pgIn = v.filter(o => o.mode === 'in' && o.date >= W[0] && o.date <= W[1]).reduce((s, o) => s + o.items.reduce((t, it) => t + P.lineCost(it, o.date, prices).amount, 0), 0);
  return {
    wk, over: t3(sum(rem, x => x.over || 0)), exIn: y2(exIn), pgIn: y2(pgIn),
    tons: { 页面: t3(sum(rem, x => x.weight)), FIFO剩余层: milliS(sum(left, x => x.milli)), AI: t3(sum(ais, x => x.bal)), 周报: milliS(wk.inventory.positiveMilli), 导出取账后: t3(sum(P.stockRemain(ex, prices, CUT), x => x.weight)) },
    value: { 页面: y2(sum(rem, x => x.cost)), FIFO剩余层: fenS(sum(left, x => x.costFen)), AI: y2(sum(ais, x => x.cost)), 周报: fenS(wk.inventory.bookValueFen), 导出取账后: y2(sum(P.stockRemain(ex, prices, CUT), x => x.cost)) },
    gross: { 页面: y2(pk.gross), FIFO窗口: y2(fw.okSale - fw.cogs), AI: y2(aiW.okSale - aiW.cogs), 周报: fenS(wk.summary.grossFen), 导出取账后: y2(K.periodKpi(ex, prices, W[0], W[1]).gross) }
  };
}
const same = o => { const v = Object.values(o); return v.every(x => x === v[0]); };
const feedOf = (b, all) => { const v = view(all, b); return { page: v, fifo: v, ai: v, wk: all, ex: all }; };

console.log('【d7503】问1081-07 式7 四处同数（集采／本部）');
const EXPECT = {};   // 手算锚点：防「五处一起错成同一个数」
EXPECT[JC] = { tons: '6.109', over: '0.000', net: '6.109' };   // 手算：Φ25 入 35−出 30.125＝4.875；Φ20 入 6.5−出 5.266＝1.234
EXPECT[BB] = { tons: '10.533', over: '0.500', net: '10.033' };   // 手算：Φ25 入 50.333−出 39.8＝10.533；Φ20 入 2 出 2.5 超卖 0.5（页面不夹负、周报「账面净结存」＝正库存−超卖，问 K 路 2）
[JC, BB].forEach(b => {
  const r = consumers(b, feedOf(b, ALL));
  ['tons', 'value', 'gross'].forEach(k => ok(same(r[k]), b + ' ' + k + ' 五处不同：' + JSON.stringify(r[k])));
  ok(r.over === EXPECT[b].over, b + ' 超卖吨（期望 ' + EXPECT[b].over + '，实测 ' + r.over + '）');
  ok(milliS(r.wk.inventory.quantityMilli) === EXPECT[b].net && milliS(r.wk.inventory.overMilli) === EXPECT[b].over, b + ' 周报净结存＝正库存−超卖（期望 ' + EXPECT[b].net + '，实测 ' + milliS(r.wk.inventory.quantityMilli) + '）');
  ok(r.exIn === r.pgIn, b + ' 入库采购额 导出取价与页面不同：' + r.exIn + ' vs ' + r.pgIn);
  ok(r.tons.页面 === EXPECT[b].tons, b + ' 在库吨手算锚点（期望 ' + EXPECT[b].tons + '，实测 ' + r.tons.页面 + '）');
  {   // 第六处：独立重算库（BigInt、不引 fifo／cents）；订单全落在窗口内，窗口毛利＝全期毛利
    const L = LIB.recompute(ALL, { book: b, asOf: TODAY }), ks = Object.keys(L.specs);
    const lw = ks.reduce((a, k) => a + Number(LIB.pageLeft(L, k).leftM), 0), lv = ks.reduce((a, k) => a + Number(LIB.pageLeft(L, k).fen), 0), lg = ks.reduce((a, k) => a + Number(L.specs[k].grossFen), 0);
    ok(milliS(lw) === r.tons.页面 && fenS(lv) === r.value.页面 && fenS(lg) === r.gross.页面, b + ' 独立重算库与页面同数（吨 ' + milliS(lw) + '／货值 ' + fenS(lv) + '／毛利 ' + fenS(lg) + '）');
  }
  console.log('  ' + b + '：在库 ' + r.tons.页面 + ' 吨　货值 ' + r.value.页面 + ' 元　毛利 ' + r.gross.页面 + ' 元　入库采购额 ' + r.pgIn + ' 元');
  EXPECT[b].got = r;
});
// 两本互不相同、也不等于混账（防「两本喂了同一份」）
ok(EXPECT[JC].got.value.页面 !== EXPECT[BB].got.value.页面 && EXPECT[JC].got.gross.页面 !== EXPECT[BB].got.gross.页面, '集采、本部两本的货值、毛利各是各的');
// ① 反证：任一处喂成混账（不按账取）→ 必须看出不一致
[['page', '页面'], ['fifo', 'FIFO剩余层'], ['ai', 'AI']].forEach(([k, nm]) => {
  const f = feedOf(JC, ALL); f[k] = ALL.map(o => Object.assign({}, o, { stockOwner: '' }));
  const r = consumers(JC, f); ok(!same(r.tons) || !same(r.value) || !same(r.gross), '反证：集采账的「' + nm + '」喂混账 → 比对看得出（吨 ' + JSON.stringify(r.tons) + '）');
});
{ const f = feedOf(BB, ALL); f.wk = ALL.filter(o => o.stockOwner !== BB); const r = consumers(BB, f); ok(!same(r.tons) || !same(r.value) || !same(r.gross), '反证：本部账的周报少喂本账单 → 比对看得出'); }
{ const f = feedOf(BB, ALL); f.ex = ALL.filter(o => o.stockOwner !== BB); const r = consumers(BB, f); ok(!same(r.tons) || r.exIn !== r.pgIn, '反证：本部账的导出少喂本账单 → 比对看得出'); }
console.log('d7503 ' + (fail ? '未通过：' + fail + ' 项不过，' + pass + ' 项通过' : '全部通过：' + pass + ' 项')); process.exitCode = fail ? 1 : 0;
