// -*- coding: utf-8 -*-
'use strict';
// d7504 · 问1081-07 式11「额度」（集采、本部两本账）
//   口径（代码里已定、这里逐条钉住）：
//   ① 预付额度只指自营（用户 10-17、问089-补-C）：集采、本部的寄存货单不占预付额度——有它没它，已用／剩余／超额一分不变；
//   ② 占用＝Σ未作废的自营入库＋直发采购额（到分），作废即释放：全作废归零，不出负；批次的剩余、已用、超额都不为负，退款不使占用变负；
//   ③ 寄存账（集采、本部）视角没有自营额度：集采、本部的领导、业务经理看不到、改不了（fundSeeOk／fundEditOk／fundViewOk 真源码）；
//      自营业务经理只读（看得到、改不了）；周报的额度字段只给运维、公司级领导（fundSee／stripFund 真源码）；
//   ④ 应收（集采、本部两家的 arcalc 账）：未结＝Σ未收，全收清归零，多收挂预收不出负的单；业务经理只看本单位（arSeeUnits）。
//   反证：本文件内把寄存货当自营喂、把作废当有效喂 → 数必须变；d7504m 撤修（fundUsed／fundUses 去掉寄存货、闸门放宽）→ 本演练必须变红。
// 只许更严：金额容差 0 分。
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), CF = p => path.join(ROOT, 'cloudfunctions', p);
const P = require(CF('api/price.js')), FB = require(CF('api/fundbatch.js')), AR = require(CF('api/arcalc.js')), OU = require(CF('api/orgunits.js'));
const { functions } = require('./r2scan.js');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  不过 ' + m); } };
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司', TOP = '公司领导';
const S25 = '螺纹钢Φ25×12000', S20 = '螺纹钢Φ20×12000';
const y2 = x => (Math.round(x * 100) / 100).toFixed(2);
const inn = (c, d, w, p, spec, own, mode) => ({ _id: c, code: c, mode: mode || 'in', date: d, stockOwner: own || '', items: [{ spec, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true }] });
const prices = P.expandPrices([]);

// ───────── A 引擎：寄存货不占预付额度；占用＝Σ未作废自营采购；作废即释放；不出负 ─────────
const SELF = [inn('Z1', '2026-10-02', 100, 3000, S25), inn('Z2', '2026-10-06', 50, 3100.5, S20), inn('Z3', '2026-10-09', 10, 3200, S25, '', 'direct')];
const NOISE = [inn('J1', '2026-10-03', 30, 3050, S25, JC), inn('J2', '2026-10-07', 12.5, 3010, S20, JC), inn('B1', '2026-10-04', 40, 3300, S25, BB), inn('B2', '2026-10-10', 6, 3250.1, S20, BB, 'direct')];
const ALL = SELF.concat(NOISE);
const batches = [{ id: 'P1', date: '2026-10-01', amount: 300000 }, { id: 'P2', date: '2026-10-05', amount: 200000 }];
const SELF_USED = 100 * 3000 + Math.round(50 * 3100.5 * 100) / 100 + 10 * 3200;   // 300000 + 155025 + 32000 ＝ 487025
ok(SELF_USED === 487025, '手算自营占用 487025（实测锚点自检 ' + SELF_USED + '）');
ok(y2(P.fundUsed(SELF, prices)) === y2(SELF_USED), '自营占用手算锚点：fundUsed（期望 ' + y2(SELF_USED) + '，实测 ' + y2(P.fundUsed(SELF, prices)) + '）');
ok(y2(P.fundUsed(ALL, prices)) === y2(P.fundUsed(SELF, prices)), '集采、本部寄存货单混进来，占用一分不变（fundUsed）');
// 问1201／1203-01 新口径：三家各按自己的账取单、同一套算法（寄存货取消，不再「不占额度」）；混账传入且不带 book 时只算自营
[[JC, 129125], [BB, 151500.6]].forEach(x => {
  const b = x[0], exp = x[1], mine = ALL.filter(o => o.stockOwner === b);
  ok(y2(P.fundUsed(ALL, prices, b)) === y2(exp), b + ' 带 book 取自己的账：占用＝自己的采购额 ' + y2(exp) + '（实测 ' + y2(P.fundUsed(ALL, prices, b)) + '）');
  ok(y2(P.fundUsed(mine, prices, b)) === y2(exp) && y2(P.fundUsed(mine, prices)) === y2(exp), b + ' 单账传入：带不带 book 占用同为 ' + y2(exp));
  ok(y2(P.fundUsed(SELF, prices, b)) === '0.00', b + ' 的账里没有自营单：占用 0（不串账）');
});
{
  const a0 = FB.allocFundEvents(batches, SELF, prices), a1 = FB.allocFundEvents(batches, ALL, prices);
  ok(JSON.stringify(a0) === JSON.stringify(a1), '额度分批冲抵（allocFundEvents）：混进集采、本部单后整份结果逐字相同');
  ok(y2(a0.used + a0.over) === y2(SELF_USED), '已用＋超额＝自营累计采购额（' + y2(a0.used + a0.over) + '）');
  ok(y2(a0.total) === '500000.00' && y2(a0.used) === '487025.00' && y2(a0.remain) === '12975.00' && a0.over === 0, '手算：额度 500000，已用 487025，剩 12975，无超额（实测 ' + [a0.total, a0.used, a0.remain, a0.over].join('／') + '）');
  // 反证①：把寄存货当自营喂（去掉货主标记）→ 占用必须变大
  const asSelf = ALL.map(o => Object.assign({}, o, { stockOwner: '' }));
  ok(P.fundUsed(asSelf, prices) > P.fundUsed(SELF, prices), '反证：寄存货当自营喂 → 占用变大（' + y2(P.fundUsed(asSelf, prices)) + ' > ' + y2(SELF_USED) + '），说明上面「不变」不是空等');
  ok(FB.allocFundEvents(batches, asSelf, prices).over > 0, '反证：寄存货当自营喂 → 额度被撑破出超额（' + y2(FB.allocFundEvents(batches, asSelf, prices).over) + '）');
}
{   // 释放：逐张作废，占用逐步回落，全作废归零，不出负
  let cur = ALL.map(o => Object.assign({}, o)), prev = P.fundUsed(cur, prices);
  const order = ['Z3', 'Z1', 'J1', 'Z2', 'B1'];
  let mono = true, neg = false;
  order.forEach(id => {
    cur = cur.map(o => o._id === id ? Object.assign({}, o, { voided: true }) : o);
    const u = P.fundUsed(cur, prices), al = FB.allocFundEvents(batches, cur, prices);
    if (u > prev) mono = false; if (u < 0 || al.used < 0 || al.remain < 0 || al.over < 0) neg = true;
    ok(y2(u) === y2(al.used + al.over), '作废 ' + id + ' 后 fundUsed＝已用＋超额（' + y2(u) + '）');
    prev = u;
  });
  ok(mono, '作废只会让占用变小或不变');
  ok(!neg, '逐张作废全程：占用、批次已用、剩余、超额都不出负');
  ok(P.fundUsed(cur, prices) === 0 && FB.allocFundEvents(batches, cur, prices).used === 0 && y2(FB.allocFundEvents(batches, cur, prices).remain) === '500000.00', '自营全作废：占用归零、剩余回到全额 500000.00');
  // 作废一张寄存货单：自营占用不动（释放不波及别账）
  const v = ALL.map(o => o._id === 'J1' ? Object.assign({}, o, { voided: true }) : o);
  ok(y2(P.fundUsed(v, prices)) === y2(SELF_USED), '作废集采的一张单：自营占用不动');
  // 反证②：作废当有效喂（去掉 voided）→ 占用回不到零
  const un = cur.map(o => Object.assign({}, o, { voided: false }));
  ok(P.fundUsed(un, prices) === P.fundUsed(SELF, prices), '反证：作废标记去掉 → 占用回到 ' + y2(SELF_USED) + '，说明「归零」靠的是作废标记');
}
{   // 超额与退款：批次小于采购，超额单列；退款后剩余、已用都不为负
  const small = [{ id: 'P1', date: '2026-10-01', amount: 100000 }];
  const a = FB.allocFundEvents(small, ALL, prices);
  ok(y2(a.used) === '100000.00' && y2(a.over) === '387025.00' && a.remain === 0, '额度小于采购：已用封顶在额度，超出 387025.00 单列，剩余 0（实测 ' + [a.used, a.over, a.remain].join('／') + '）');
  const withRef = small.concat([{ id: 'R1', date: '2026-10-20', amount: -30000, kind: 'refund', refNo: 'T1', reason: '退款' }]);
  const r = FB.allocFundEvents(withRef, ALL, prices);
  ok(r.used >= 0 && r.remain >= 0 && r.over >= 0 && r.refunded >= 0, '带退款：已用、剩余、超额、已退都不出负');
}

// ───────── B 闸门：真源码里的 fundSeeOk／fundEditOk／fundViewOk ─────────
const idx = fs.readFileSync(CF('api/index.js'), 'utf8');
const pick = (src, names) => { const seen = {}; return functions(src).filter(f => names.indexOf(f.name) >= 0 && !seen[f.name] && (seen[f.name] = 1)).map(f => src.slice(f.start, f.end + 1)).join('\n'); };
const G = new Function('OU', pick(idx, ['fundSeeOk', 'fundBookSee', 'fundEditOk', 'fundViewOk']) + '\nreturn { fundSeeOk, fundBookSee, fundEditOk, fundViewOk };')(OU);
const who = (role, unit, ex) => Object.assign({ role, orgUnit: unit }, ex || {});
const gate = (m) => [G.fundSeeOk(m), G.fundEditOk(m), G.fundViewOk(m)].map(x => x ? '1' : '0').join('');
const M = [
  ['运维', who('admin', ''), '111'], ['公司领导', who('boss', TOP), '111'], ['贸易分公司领导', who('boss', TR), '111'],
  ['集采领导', who('boss', JC), '000'], ['本部领导', who('boss', BB), '000'],
  ['集采业务经理', who('sales', JC), '000'], ['本部业务经理', who('sales', BB), '000'],
  ['自营业务经理（只读）', who('sales', TR), '001'],
  ['自营业务经理切到寄存账视角', who('sales', TR, { _bookView: true }), '000'], ['自营业务经理全公司视角', who('sales', TR, { _fullView: true }), '000'],
  ['公司领导看寄存账视角（_fullView）', who('boss', TOP, { _fullView: true }), '000'],
  ['物采', who('purchase', TR), '000'], ['库管', who('keeper', TR), '000'],
  // 问1298-05（按 1298-01 口径）：切账副本带 _fundSee 才读得到所切那本账的额度，只读不改；没带、或贸易两账 _twoView，一律 000
  ['领导切到集采账（本人能看额度）', who('boss', JC, { _bookView: true, _fundSee: true }), '001'],
  ['领导切到本部账（本人能看额度）', who('boss', BB, { _bookView: true, _fundSee: true }), '001'],
  ['运维切到集采账', who('boss', JC, { _bookView: true, _fundSee: true, _realAdmin: true }), '001'],
  ['切账副本但本人原本看不了额度', who('boss', JC, { _bookView: true, _fundSee: false }), '000'],
  ['切账副本没带额度标记', who('boss', BB, { _bookView: true }), '000'],
  ['贸易两账切本部副本（_twoView）', who('sales', BB, { _bookView: true, _twoView: true, _fundSee: true }), '000']
];
M.forEach(([n, m, want]) => ok(gate(m) === want, '额度闸「看／改／读」：' + n + '（期望 ' + want + '，实测 ' + gate(m) + '）'));
ok(['集采业务经理', '本部业务经理'].every(n => gate(M.find(x => x[0] === n)[1]) === '000'), '集采、本部业务经理：看不到、改不了、读不了额度');
ok(G.fundViewOk(who('sales', TR)) && !G.fundEditOk(who('sales', TR)), '自营业务经理只读：能读、不能改');

// 周报额度字段：真源码 fundSee／stripFund
const wrs = fs.readFileSync(CF('api/weeklyreport.js'), 'utf8');
const W = new Function('OU', 'FUND_KEYS', pick(wrs, ['fundSee', 'stripFund']) + '\nreturn { fundSee, stripFund };')(OU, ['fundUsedFen', 'fundOverFen', 'fundLimitFen', 'fundOccupancyPct', 'fundBadN']);
const rpt = () => ({ inventory: { bookValueFen: 1, fundUsedFen: 48702500, fundOverFen: 0, fundLimitFen: 50000000, fundOccupancyPct: 97.4, fundBadN: 0 }, inventoryComparison: { fundUsedFen: 1, bookValueFen: 2 }, bottlenecks: [{ code: 'FUND_LIMIT_UNKNOWN' }, { code: 'X' }], detail: { fundDetail: { usedFen: 1 }, keep: 1 } });
[['运维', who('admin', ''), true], ['公司领导', who('boss', TOP), true], ['贸易分公司领导', who('boss', TR), true], ['集采领导', who('boss', JC), false], ['本部领导', who('boss', BB), false], ['业务经理', who('sales', TR), false]]
  .forEach(([n, a, want]) => ok(W.fundSee(a) === want, '周报额度可见：' + n + '＝' + want));
{ const r = W.stripFund(rpt()); ok(!Object.keys(r.inventory).some(k => /^fund/.test(k)) && r.inventory.bookValueFen === 1 && !('fundUsedFen' in r.inventoryComparison) && r.inventoryComparison.bookValueFen === 2 && r.bottlenecks.length === 1 && r.bottlenecks[0].code === 'X' && !('fundDetail' in r.detail) && r.detail.keep === 1, '周报去额度：只去额度字段（库存货值等照留）'); }

// ───────── C 应收（集采、本部两家）：未结＝Σ未收，全收清归零，多收挂预收，不出负单 ─────────
const sh = (id, key, unit, date, amt, out) => ({ _id: id, kind: 'ship', customerKey: key, outKey: out, outCode: out, amountFen: amt, at: date + 'T02:00:00.000Z', shipDate: date, date, payTerm: 'cash', orgUnit: unit });
const pay = (id, key, date, amt, to) => ({ _id: id, kind: 'pay', customerKey: key, amountFen: -amt, at: date + 'T03:00:00.000Z', payDate: date, allocTo: to || [] });
const TODAYS = '2026-11-10';
const BOOKS = {
  [JC]: { ship: [sh('s1', 'kj', JC, '2026-10-05', 1234567, 'O1'), sh('s2', 'kj', JC, '2026-10-12', 765433, 'O2')], total: 2000000 },
  [BB]: { ship: [sh('s3', 'kb', BB, '2026-10-06', 3333333, 'O3'), sh('s4', 'kb', BB, '2026-10-18', 666667, 'O4')], total: 4000000 }
};
Object.keys(BOOKS).forEach(u => {
  const b = BOOKS[u], key = b.ship[0].customerKey;
  const st = es => AR.customerState(es, TODAYS, {});
  const s0 = st(b.ship);
  ok(s0.balanceFen === b.total && s0.open.reduce((a, it) => a + it.left, 0) === b.total, u + ' 未结＝Σ出库应收（期望 ' + b.total + '，实测 ' + s0.balanceFen + '）');
  const half = b.ship.concat([pay('p1', key, '2026-10-20', 1000000)]);
  const s1 = st(half);
  ok(s1.balanceFen === b.total - 1000000 && s1.open.every(it => it.left > 0), u + ' 收一笔后未结少 1000000，且未结项都为正（实测 ' + s1.balanceFen + '）');
  const all = b.ship.concat([pay('p2', key, '2026-10-25', b.total)]);
  const s2 = st(all);
  ok(s2.balanceFen === 0 && s2.open.length === 0 && s2.prepaidFen === 0, u + ' 全收清：未结归零、无未结项、无预收');
  const over = b.ship.concat([pay('p3', key, '2026-10-25', b.total + 12345)]);
  const s3 = st(over);
  ok(s3.open.length === 0 && s3.prepaidFen === 12345 && s3.balanceFen === -12345 && s3.items.every(it => it.left >= 0), u + ' 多收 12345：单上不出负（left≥0），多出的挂预收 12345');
  ok(s3.items.every(it => it.left >= 0) && st(b.ship.concat([pay('p4', key, '2026-10-21', 500000), pay('p5', key, '2026-10-22', 500000)])).balanceFen === b.total - 1000000, u + ' 分两笔收＝一笔收（可加）');
  // 两本互不串：另一本的客户收款不动这一本
  const other = u === JC ? BOOKS[BB] : BOOKS[JC];
  const mix = AR.orderStatus(b.ship.concat(other.ship).concat([pay('p6', other.ship[0].customerKey, '2026-10-26', other.total)]), TODAYS, {});
  const mine = b.ship.map(x => mix[x.outCode]), theirs = other.ship.map(x => mix[x.outCode]);
  ok(mine.every(x => x.status === '未回款' && x.leftFen === x.amtFen) && theirs.every(x => x.status === '已结清' && x.leftFen === 0), u + ' 另一家的收款只结清另一家的单，不串到这一本');
});
{   // 反证：把对方的收款记到本家客户上 → 本家未结变化（说明上面「不串」靠的是客户键）
  const b = BOOKS[JC], other = BOOKS[BB];
  const wrong = AR.customerState(b.ship.concat([pay('px', b.ship[0].customerKey, '2026-10-26', other.total)]), TODAYS, {});
  ok(wrong.balanceFen !== b.total, '反证：收款记到本家客户上 → 未结必变（' + wrong.balanceFen + ' ≠ ' + b.total + '）');
}
// 业务经理只看本单位（arSeeUnits 真函数）
const see = m => AR.arSeeUnits(m).join('|');
ok(see(who('sales', JC)) === JC && see(who('sales', BB)) === BB, '集采、本部业务经理只看本单位的应收');
ok(see(who('sales', TR)) === '' && see(who('purchase', JC)) === '' && see(who('keeper', BB)) === '', '自营业务经理、物采、库管看不到寄存两家应收');
ok(see(who('admin', '')).split('|').sort().join('|') === [JC, BB].sort().join('|'), '运维看两家');
ok(see(who('boss', JC)) === JC && see(who('boss', BB)) === BB, '集采、本部领导只看本单位');
ok(see(who('boss', TOP)).split('|').sort().join('|') === [JC, BB].sort().join('|'), '公司领导看两家');

console.log('d7504 ' + (fail ? '未通过：' + fail + ' 项不过，' + pass + ' 项通过' : '全部通过：' + pass + ' 项')); process.exitCode = fail ? 1 : 0;
