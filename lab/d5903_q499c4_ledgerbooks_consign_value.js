// -*- coding: utf-8 -*-
// 演练 d5903（问499-C4／问522）：ledgerbooks 三本账视图货值——集采放开资金，按 FIFO 显示库存货值；本部按问1004-16（问199 本部留钱／问386）同样带 FIFO 货值；自营不变
//   夹具（出库须闻喜库填数才计入库存，口径「出库以闻喜库填数为准」，故出库单带 wxStatus:'done'）：集采入库 20 吨 @3100、出库 8 吨 → 在库 12 吨，FIFO 货值 37200 元 = 3.720 万元；本部入库 10 吨 @3200 → FIFO 货值 3.200 万元；自营另有自己的货。
// 反证：撤掉集采带货值 → 集采行没有货值列（变红）；撤掉本部放开 → 本部行没有货值列（问1004-16 反证）。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { ok, fails, fresh } = F;
const J = '集采分公司', H = '物资贸易总部';
const ord = (id, mode, w, price, owner, date) => Object.assign({ _id: id, code: id, mode, date, voided: false, verified: true, settleStatus: 'settled', items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: w, pieces: 1, settled: true, costPrice: price, costAmount: price * w }], totalWeight: w }, owner ? { stockOwner: owner } : {});
const ORDERS = [ord('JI', 'in', 20, 3100, J, '2026-10-20'), Object.assign(ord('JO', 'out', 8, 3100, J, '2026-10-25'), { wxStatus: 'done' }), ord('HI', 'in', 10, 3200, H, '2026-10-20'), ord('SI', 'in', 5, 3000, '', '2026-10-20')];
const row = (r, b) => r.table.find(x => x.账 === b);
(async () => {
  const LB = fresh('cloudfunctions/ai/ledgerbooks.js');
  const r = LB.compute('全部', '2026-10-31', ORDERS, { money: true, homeMoney: true, prices: [] });
  console.log('── ① 集采带货值（FIFO）、本部带、自营带 ──');
  ok(row(r, '集采').库存货值万元 === '3.720', '集采行库存货值 3.720 万元（实：' + row(r, '集采').库存货值万元 + '）');
  ok(row(r, '集采').库存吨 === '12.000', '集采行库存 12.000 吨');
  ok(row(r, '本部').库存货值万元 === '3.200' && row(r, '本部').库存吨 === '10.000', '本部行库存货值 3.200 万元（FIFO，问1004-16；实：' + row(r, '本部').库存货值万元 + '）');
  ok(row(r, '自营').库存货值万元 !== undefined, '自营行照旧带货值');
  ok(r.data.ledgers.find(x => x.book === '集采').stockWan === 3.72 && r.data.ledgers.find(x => x.book === '本部').stockWan === 3.2, 'data.ledgers 集采 stockWan＝3.72、本部 3.2');
  ok(!/合计|总计/.test(JSON.stringify(r)), '三行不相加、无合计');
  // 反证（出库须闻喜库填数才扣）：同一张出库单没填（wxStatus 为 pending）→ 不扣，集采仍 20 吨、6.200 万元
  { const PEND = ORDERS.map(o => o._id === 'JO' ? Object.assign({}, o, { wxStatus: 'pending' }) : o);
    const rp = LB.compute('全部', '2026-10-31', PEND, { money: true, homeMoney: true, prices: [] });
    ok(row(rp, '集采').库存吨 === '20.000' && row(rp, '集采').库存货值万元 === '6.200', '反证：出库单闻喜库没填（pending）不扣，集采仍 20.000 吨、6.200 万元（实：' + row(rp, '集采').库存吨 + ' 吨、' + row(rp, '集采').库存货值万元 + '）'); }
  console.log('── ② 不是领导档（money 不为 true）一律不带 ──');
  const r2 = LB.compute('全部', '2026-10-31', ORDERS, { prices: [] });
  ok(r2.table.every(x => x.库存货值万元 === undefined), '没传 money＝true：三行都无货值');
  console.log('── ③ 带钱不再按单位配置（问1184-03：unitNoMoney／UNIT_RULES.noMoney 已删）──');
  const srcLB = require('fs').readFileSync(require('path').join(__dirname, '../cloudfunctions/ai/ledgerbooks.js'), 'utf8');
  ok(!/noMoney|unitNoMoney/.test(srcLB), 'ledgerbooks 源码不再有按单位去钱的判断');
  ok(row(LB.compute('全部', '2026-10-31', ORDERS, { money: true, homeMoney: true, prices: [] }), '集采').库存货值万元 !== undefined, '集采带钱：领导档带货值');
  console.log('── ④ 反证 ──');
  const L0 = fresh('cloudfunctions/ai/ledgerbooks.js', { 'cloudfunctions/ai/ledgerbooks.js': { replace: [{ from: "book === '集采' || ", to: '' }] } });
  ok(row(L0.compute('全部', '2026-10-31', ORDERS, { money: true, homeMoney: true, prices: [] }), '集采').库存货值万元 === undefined, '撤集采放开：集采行没有货值列（反证变红）');
  const L1 = fresh('cloudfunctions/ai/ledgerbooks.js', { 'cloudfunctions/ai/ledgerbooks.js': { replace: [{ from: " || (book === '本部' && homeMoney === true))", to: ")" }] } });
  ok(row(L1.compute('全部', '2026-10-31', ORDERS, { money: true, homeMoney: true, prices: [] }), '本部').库存货值万元 === undefined, '撤本部放开：本部行没有货值列（问1004-16 反证变红）');
  ok(row(r2, '本部').库存货值万元 === undefined && !/合计|总计/.test(JSON.stringify(r)), '不是领导档：本部也不带钱；三行无合计');
  ok(row(LB.compute('全部', '2026-10-31', ORDERS, { money: true, prices: [] }), '本部').库存货值万元 === undefined, '问1025：不传 homeMoney（贸易非领导）本部不带货值');
  console.log(fails() ? '❌ d5903 有 ' + fails() + ' 处不对' : '✅ d5903 全过');
  process.exit(fails() ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5903 异常'); process.exit(1); });
