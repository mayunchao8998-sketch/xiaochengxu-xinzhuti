// -*- coding: utf-8 -*-
// d7210 · 问1004 乙7 发票与发票对账 跨账反查（只核不修，断言按正确口径写，现红＝坐实缺陷）
//   面：qSaleUninvoiced／qSaleInvoiceDone／qInvDraft（读）、markSaleInvoice／markSaleInvoiceBatch／submitInvApply（写）、qInvCheck（运维）
//   口径：自营、集采、本部三本账各自隔离；贸易分公司业务员／领导、空单位老领导按自营账，不得见集采／本部发票、客户、票号；bookCan（运维、公司领导、bookAll）可全看
//   造数：每本账一张「已结算未开票」出库单 oiu{t}（票号空）、一张「已开票」出库单 oiv{t}（票号 FP{t}001）；t＝ZZS／ZZJ／ZZH；
//         另造一张「贸易分公司代录、货主＝集采」的出库单 odlZZJ（orgUnit＝贸易分公司、stockOwner＝集采、业务经理＝集采业务员），查贸易领导是否经 docUnit 看到集采单（疑似项）
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7210_q1004_inv_book_cross_red.js
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const C = require('./d7124_q1004_w3_common.js');
const { L, S, FAM, NAME, TOK, SUBJ, reset: reset0, ok, finish, call } = C;
const api = L.load('cloudfunctions/api/index.js', {});
const OWN = { '': 'o-sb', [C.J]: 'o-sj', [C.H]: 'o-sh' };
function reset() {
  reset0();
  S.__env = 'cloud-test';
  const add = [];
  FAM.forEach(ow => {
    const t = TOK[ow];
    const b = { voided: false, mode: 'out', date: '2026-11-05', createTime: new Date(2026, 10, 5), orgUnit: ow || '贸易分公司', customer: 'CU' + t, customerName: 'CU' + t, party: 'CU' + t, _openid: OWN[ow], salesOpenid: OWN[ow], wxStatus: 'done', saleSettleStatus: 'settled', items: [{ spec: C.SPEC[ow], weight: 7, salePrice: 3300, unitPrice: 3300, saleAmount: 23100 }], totalWeight: 7 };
    if (ow) b.stockOwner = ow;
    add.push(Object.assign({}, b, { _id: 'oiu' + t, code: 'CKU' + t, saleInvoiceStatus: 'none', truck: '晋Z' + t + 'U' }));
    add.push(Object.assign({}, b, { _id: 'oiv' + t, code: 'CKV' + t, saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FP' + t + '001', saleInvoiceDate: '2026-11-06', saleInvoiceTotal: 23100, truck: '晋Z' + t + 'V' }));
  });
  // 贸易分公司代录、货主集采：单据身份有两套（录入单位＝贸易、货主＝集采）
  add.push({ _id: 'odlZZJ', code: 'CKDLZZJ', voided: false, mode: 'out', date: '2026-11-05', orgUnit: '贸易分公司', stockOwner: C.J, customer: 'CUDLZZJ', customerName: 'CUDLZZJ', party: 'CUDLZZJ', _openid: 'o-sj', salesOpenid: 'o-sj', wxStatus: 'done', saleSettleStatus: 'settled', saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FPDLZZJ', saleInvoiceDate: '2026-11-06', saleInvoiceTotal: 100, items: [{ spec: C.SPEC[C.J], weight: 1, salePrice: 3300 }], totalWeight: 1 });
  add.push(Object.assign({}, add[add.length - 1], { _id: 'odluZZJ', code: 'CKDLUZZJ', customer: 'CUDLUZZJ', customerName: 'CUDLUZZJ', party: 'CUDLUZZJ', saleInvoiceStatus: 'none', saleInvoiceNo: '' }));
  S.orders = S.orders.concat(add);
}
const T = { '': 'ZZS', [C.J]: 'ZZJ', [C.H]: 'ZZH' };
const marks = own => FAM.filter(f => f !== own).map(f => ({ f, ks: ['CU' + T[f], 'FP' + T[f], 'CKU' + T[f], 'CKV' + T[f], '晋Z' + T[f]] }));
const q = async (w, ev) => { const lg = console.log; console.log = () => {}; console.error = () => {}; try { reset(); return await call(api, w, ev); } finally { console.log = lg; } };
const leakOf = (r, own) => { const s = JSON.stringify(r === undefined ? null : r); return marks(own).filter(m => m.ks.some(k => s.indexOf(k) >= 0)).map(m => NAME[m.f]); };
(async () => {
  console.log('\n【d7210】问1004 乙7 发票跨账');
  const subs = Object.keys(SUBJ).filter(w => SUBJ[w].fam !== null && !SUBJ[w].wx && !SUBJ[w].guest);
  // ① 读口：只见本账
  for (const a of ['qSaleUninvoiced', 'qSaleInvoiceDone', 'qInvDraft']) {
    for (const w of subs) {
      const s = SUBJ[w]; const r = await q(w, { action: a });
      if (r && r.ok === true) {
        if (s.all) { ok(true, s.n + ' ' + a + ' 可全看（bookCan，不判泄漏）'); continue; }
        const lk = leakOf(r, s.fam);
        ok(lk.length === 0, s.n + ' ' + a + ' 不得带别账发票／客户／单号（实带 ' + (lk.join(',') || '无') + '）');
      } else ok(true, s.n + ' ' + a + ' 拒（' + ((r && (r.msg || r.thrown)) || '') + '）');
    }
  }
  // 正向对照：本账数据看得到（防假绿）
  for (const [w, f] of [['o-sb', ''], ['o-sj', C.J], ['o-sh', C.H], ['o-bj', C.J], ['o-bh', C.H], ['o-bb', '']]) {
    const t = T[f]; const r = await q(w, { action: 'qSaleUninvoiced' }); const s = JSON.stringify(r);
    ok(r && r.ok === true && s.indexOf('CKU' + t) >= 0, '正向：' + SUBJ[w].n + ' qSaleUninvoiced 看得到本账待开票单 CKU' + t + '（' + ((r && r.msg) || 'ok') + '）');
    const r2 = await q(w, { action: 'qSaleInvoiceDone' }); const s2 = JSON.stringify(r2);
    ok(r2 && r2.ok === true && s2.indexOf('FP' + t + '001') >= 0, '正向：' + SUBJ[w].n + ' qSaleInvoiceDone 看得到本账票号 FP' + t + '001（' + ((r2 && r2.msg) || 'ok') + '）');
  }
  { const r = await q('o-sb', { action: 'qInvDraft' }); const s = JSON.stringify(r); ok(r && r.ok === true && s.indexOf('CKUZZS') >= 0, '正向：自营业务经理 qInvDraft 看得到自营待开票单 CKUZZS'); }
  for (const w of ['o-a', 'o-yx']) { const r = await q(w, { action: 'qSaleUninvoiced' }); const s = JSON.stringify(r); ok(r && r.ok === true && s.indexOf('CKUZZS') >= 0 && s.indexOf('CKUZZJ') >= 0 && s.indexOf('CKUZZH') >= 0, '正向：' + SUBJ[w].n + ' 可全看三本账待开票（bookCan）'); }
  { const r = await q('o-gl', { action: 'qSaleUninvoiced' }); const s = JSON.stringify(r); ok(r && r.ok === true && s.indexOf('CKUZZS') >= 0 && s.indexOf('CKUZZJ') < 0 && s.indexOf('CKUZZH') < 0, '正向：公司领导（非 bookAll）待开票只出自营账（问1004-90），不混集采、本部'); }
  // 客户端点：guest／未登录不得读销项
  for (const w of ['o-gs', 'o-jt', 'o-nobody']) for (const a of ['qSaleUninvoiced', 'qSaleInvoiceDone', 'qInvDraft']) {
    const r = await q(w, { action: a }); const s = JSON.stringify(r === undefined ? null : r);
    ok(!(r && r.ok === true && (/FPZZ|CKUZZ|CUZZ/.test(s))), (SUBJ[w] ? SUBJ[w].n : '未登录') + ' ' + a + ' 不得带任何本账发票／客户（实带 ' + ((s.match(/FPZZ.|CKUZZ.|CUZZ./g) || []).join(',') || '无') + '）');
  }
  // ② 疑似：贸易分公司代录、货主集采的单（odlZZJ），贸易领导／贸易业务员不得见
  for (const a of ['qSaleUninvoiced', 'qSaleInvoiceDone']) {
    const r = await q('o-bb', { action: a }); const s = JSON.stringify(r);
    ok(s.indexOf('DLZZJ') < 0 && s.indexOf('DLUZZJ') < 0, '疑似（数据成立才有）：贸易领导 ' + a + ' 不得见「贸易代录、货主集采」的单（docUnit 按 orgUnit 归属；实带 ' + (s.indexOf('DL') >= 0 ? '是' : '否') + '）');
  }
  { const r = await q('o-bj', { action: 'qSaleUninvoiced' }); const s = JSON.stringify(r); ok(s.indexOf('CKDLUZZJ') >= 0, '正向：集采领导 qSaleUninvoiced 看得到货主＝集采的代录单（本账）'); }
  { const r = await q('o-bj', { action: 'qSaleInvoiceDone' }); const s = JSON.stringify(r); ok(s.indexOf('FPDLZZJ') >= 0, '正向：集采领导 qSaleInvoiceDone 看得到货主＝集采的代录单票号（本账；现缺＝查询只按 orgUnit 下推，漏本账代录单）'); }
  // ③ 写口：别账单不许标、不许申请
  const wr = async (w, ev, id) => { const lg = console.log; console.log = () => {}; console.error = () => {}; try { reset(); const r = await call(api, w, ev); const o = S.orders.find(x => x._id === id); return { r, o }; } finally { console.log = lg; } };
  for (const [w, f] of [['o-sb', ''], ['o-sj', C.J], ['o-sh', C.H]]) for (const g of FAM.filter(x => x !== f)) {
    const t = T[g];
    let x = await wr(w, { action: 'markSaleInvoice', id: 'oiu' + t, no: 'EVIL1', on: true }, 'oiu' + t);
    ok(x.o && x.o.saleInvoiceStatus !== 'invoiced' && String(x.o.saleInvoiceNo || '') !== 'EVIL1', SUBJ[w].n + ' markSaleInvoice 不得标别账（' + NAME[g] + '）单（回 ' + ((x.r && x.r.msg) || (x.r && x.r.ok)) + '）');
    x = await wr(w, { action: 'markSaleInvoiceBatch', ids: ['oiu' + t], no: 'EVIL2', amount: 1 }, 'oiu' + t);
    ok(x.o && String(x.o.saleInvoiceNo || '') !== 'EVIL2', SUBJ[w].n + ' markSaleInvoiceBatch 不得标别账（' + NAME[g] + '）单');
    x = await wr(w, { action: 'submitInvApply', ids: ['oiu' + t] }, 'oiu' + t);
    ok(!(x.r && x.r.ok === true && x.r.data && x.r.data.apps && x.r.data.apps.length), SUBJ[w].n + ' submitInvApply 不得为别账（' + NAME[g] + '）单开申请');
    x = await wr(w, { action: 'markSaleInvoice', id: 'oiu' + t, no: 'EVIL1', on: true }, 'oiu' + t);
    const m1 = String((x.r && x.r.msg) || '');
    const x2 = await wr(w, { action: 'markSaleInvoice', id: 'no-such-id-xx', no: 'EVIL1', on: true }, 'x');
    ok(m1 === String((x2.r && x2.r.msg) || ''), SUBJ[w].n + ' markSaleInvoice 别账真 id 与假 id 回同一句（不可区分；实回「' + m1 + '」vs「' + String((x2.r && x2.r.msg) || '') + '」）');
  }
  // 正向：本账可标
  { const x = await wr('o-sj', { action: 'markSaleInvoice', id: 'oiuZZJ', no: 'OKJ1', on: true }, 'oiuZZJ'); ok(x.o && x.o.saleInvoiceStatus === 'invoiced' && x.o.saleInvoiceNo === 'OKJ1', '正向：集采业务经理能标本账单'); }
  // 领导、库管、物采不得写销项票
  for (const w of ['o-bb', 'o-bj', 'o-bh', 'o-kj', 'o-ph', 'o-e0']) {
    const x = await wr(w, { action: 'markSaleInvoice', id: 'oiuZZS', no: 'EVIL3', on: true }, 'oiuZZS');
    ok(x.o && x.o.saleInvoiceNo !== 'EVIL3', SUBJ[w].n + ' 不得标销项发票');
  }
  { const r = await q('o-bb', { action: 'qInvCheck' }); ok(r && r.ok === false, '非运维 qInvCheck 拒'); }
  finish('d7210');
})().catch(e => { console.error(e); process.exit(2); });
