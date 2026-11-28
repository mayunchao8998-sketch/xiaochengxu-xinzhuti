// -*- coding: utf-8 -*-
// d7964 · 问1119：结算页切账本——已结算单（qSettled）、销售待结算（qSaleUnsettled）、预结算入库单（qOrders）都按所选账给；
//   空账本给空，不显示上一本账或自营的数；前端切账后三处都带 book 重取。
//   反证：MUT=1 qSettled 去本账过滤；MUT=2 qSaleUnsettled 去账本过滤；MUT=3 入口去掉读接口切账；
//         MUT=4 前端 qSettled 不带 book；MUT=5 前端 pickBook 不重取已结算；MUT=6 前端 qSaleUnsettled 不带 book；MUT=7 前端 loadPre 不带 book
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT >= 1 && MUT <= 3) fs.writeFileSync(FA, BAK); });
const need = (s, a, b) => { if (s.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } return s.replace(a, b); };
if (MUT === 1) fs.writeFileSync(FA, need(BAK, "return ownedByCsu(me, o) && (!!consignUnitOf(me) ||", "return (!!consignUnitOf(me) ||"));
if (MUT === 2) fs.writeFileSync(FA, need(BAK, "    .filter(function (o) { return ownedByCsu(me, o); });   // 问1119：集采、本部（含领导切到该账）只给本账单", ';'));
if (MUT === 3) fs.writeFileSync(FA, need(BAK, "if (isReadAction(action) && event && typeof event.book === 'string' && event.book) me = bookMe(me, event);", ''));
let js = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/settle/index.js'), 'utf8');
if (MUT === 4) js = need(js, "call('qSettled', this._bookArg())", "call('qSettled')");
if (MUT === 5) js = need(js, "if (isPurchase()) { this.loadPre(); this.loadSettled(); }", "if (isPurchase()) { this.loadPre(); }");
if (MUT === 6) js = need(js, "call('qSaleUnsettled', this._bookArg())", "call('qSaleUnsettled')");
if (MUT === 7) js = need(js, "Object.assign({ modeIn: ['in', 'direct'] }, this._bookArg())", "{ modeIn: ['in', 'direct'] }");
const Q = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, reset, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const quiet = async f => { const lg = console.log; console.log = () => {}; try { return await f(); } finally { console.log = lg; } };
const q = (who, ev) => quiet(() => call(api, who, ev));
function seed(skip) {
  reset();
  S.orders = S.orders.filter(o => !skip || String(o.stockOwner || '') !== skip);
  S.orders.forEach(o => { if (o.mode === 'in') { o.settleStatus = 'settled'; o.totalCost = 3111; } else { o.saleSettleStatus = 'pending'; } });
}
const ids = r => ((r && r.data) || []).map(x => x.id || x._id).sort();
(async () => {
  console.log('\n【d7964】问1119 结算页切账本' + (MUT ? '（反证 M' + MUT + '）' : ''));
  for (const [bk, own] of [[J, J], [H, H]]) {
    seed();
    const a = await q('o-a', { action: 'qSettled', book: bk }), b = await q('o-a', { action: 'qSaleUnsettled', book: bk }), c = await q('o-a', { action: 'qOrders', modeIn: ['in', 'direct'], book: bk });
    ok(JSON.stringify(ids(a)) === JSON.stringify(['i' + TOK[own]]), NAME[own] + '账 qSettled 只给本账入库单　实际：' + JSON.stringify(ids(a)));
    ok(JSON.stringify(ids(b)) === JSON.stringify(['o' + TOK[own]]), NAME[own] + '账 qSaleUnsettled 只给本账出库单　实际：' + JSON.stringify(ids(b)));
    ok(ids(c).every(i => /ZZ[JH]$/.test(i) && i.indexOf(TOK[own]) >= 0), NAME[own] + '账 qOrders 只给本账单　实际：' + JSON.stringify(ids(c)));
    seed(own);   // 空账本：这本账一张单都没有
    const a2 = await q('o-a', { action: 'qSettled', book: bk }), b2 = await q('o-a', { action: 'qSaleUnsettled', book: bk }), c2 = await q('o-a', { action: 'qOrders', modeIn: ['in', 'direct'], book: bk });
    ok(a2 && a2.ok === true && ids(a2).length === 0, NAME[own] + '账为空：qSettled 给空　实际：' + JSON.stringify(ids(a2)));
    ok(b2 && b2.ok === true && ids(b2).length === 0, NAME[own] + '账为空：qSaleUnsettled 给空　实际：' + JSON.stringify(ids(b2)));
    ok(c2 && c2.ok === true && ids(c2).length === 0, NAME[own] + '账为空：qOrders 给空　实际：' + JSON.stringify(ids(c2)));
  }
  { seed(); const a = await q('o-a', { action: 'qSettled' }), b = await q('o-a', { action: 'qSaleUnsettled' });
    ok(ids(a).indexOf('iZZS') >= 0 && ids(b).indexOf('oZZS') >= 0, '不带 book（自营）仍给自营单，不被误挡　' + JSON.stringify([ids(a), ids(b)])); }
  // 前端静态
  const m = js.match(/pickBook\(e\) \{[\s\S]*?\n  \},/); const pk = m ? m[0] : '';
  ok(/call\('qSettled', this\._bookArg\(\)\)/.test(js), '前端 loadSettled 带 _bookArg');
  ok(/call\('qSaleUnsettled', this\._bookArg\(\)\)/.test(js), '前端 loadSaleTodo 带 _bookArg');
  ok(/call\('qOrders', Object\.assign\(\{ modeIn: \['in', 'direct'\] \}, this\._bookArg\(\)\)\)/.test(js), '前端 loadPre 的 qOrders 带 _bookArg');
  ok(/this\.loadPre\(\)/.test(pk) && /this\.loadSettled\(\)/.test(pk) && /this\.loadSaleTodo\(\)/.test(pk), '前端 pickBook 切账后重取预结算、已结算、销售待结算');
  ok(/settledList: \[\]/.test(pk) && /saleTodo: \[\]/.test(pk) && /pre: null/.test(pk), '前端 pickBook 先清空上一本账的数');
  finish('d7964');
})();
