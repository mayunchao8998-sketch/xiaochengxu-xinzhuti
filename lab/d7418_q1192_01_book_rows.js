// -*- coding: utf-8 -*-
// d7418 · 问1192-01：页顶分段条的读接口跟所选账——前端 curbook.FOLLOW 带 book；服务端 qPlans／qSaleUninvoiced／qSaleInvoiceDone／qLossPending／qLastIn 按账收窄
//   运维、公司领导选集采／本部＝只出该单位的行；选自营＝只出无寄存货主的行；不带 book 的老调用不变；集采领导点名本部账拒
//   反证：D7418_MUT=1 撤 bookRowOk 过滤 → 各接口出现别家账的行（红）
'use strict';
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const FA = path.join(__dirname, '../cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
const MUT = process.env.D7418_MUT === '1';
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT) { const A = 'function bookRowOk(me, o) {'; if (BAK.indexOf(A) < 0) { console.log('锚点没找到'); process.exit(2); } fs.writeFileSync(FA, BAK.replace(A, 'function bookRowOk(me, o) { return true;')); }
const Q = require('./q452_fixture');
const { L, S, H, J, FAM, NAME, TOK, reset, hasOwn, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const owns = (r, own) => hasOwn(r, own) && FAM.every(o => o === own || !hasOwn(r, o));
(async () => {
  console.log('\n【d7418】问1192-01 页顶分段条读接口按所选账' + (MUT ? '（反证）' : ''));
  reset();
  // 出库单补：已开票、待确认亏损（每家各一张）
  S.orders.forEach(o => { if (o.mode === 'out') { o.saleInvoiceStatus = 'invoiced'; o.saleInvoiceNo = 'FP' + o._id; o.saleInvoiceDate = '2026-10-21'; o.saleInvoiceTotal = 1000; o.lossPending = { by: '人', at: Date.now(), kind: 'settle', bookFen: -100, unavail: false }; } });
  S.orders.push(...FAM.map(ow => Object.assign({}, S.orders.filter(o => o.mode === 'out' && String(o.stockOwner || '') === ow)[0], { _id: 'u' + TOK[ow], code: 'UN' + TOK[ow], saleInvoiceStatus: 'pending', saleInvoiceNo: '', lossPending: undefined })));
  const CAN = [['o-a', '运维']];
  const ACT = [['qPlans', { status: 'pending' }], ['qSaleUninvoiced', {}], ['qSaleInvoiceDone', {}], ['qLossPending', {}]];
  for (const [who, nm] of CAN) for (const [act, ev] of ACT) {
    for (const bk of [J, H]) { const r = await call(api, who, Object.assign({ action: act, book: bk }, ev)); ok(r && r.ok && owns(r, bk), nm + ' ' + act + ' book=' + NAME[bk] + ' 只出本账的行'); }
    const r0 = await call(api, who, Object.assign({ action: act, book: 'self' }, ev)); ok(r0 && r0.ok && owns(r0, ''), nm + ' ' + act + ' book=自营 只出自营的行');
    const rn = await call(api, who, Object.assign({ action: act }, ev)); ok(rn && rn.ok && FAM.filter(o => hasOwn(rn, o)).length >= 2, nm + ' ' + act + ' 反证：不带 book 老样子（不止一本账）');
  }
  for (const bk of [J, H]) { const r = await call(api, 'o-a', { action: 'qLastIn', book: bk }); ok(r && r.ok && r.data && r.data.date === '2026-10-20', 'qLastIn book=' + NAME[bk] + ' 取该账入库日'); }
  { const r = await call(api, 'o-bj', { action: 'qPlans', status: 'pending', book: H }); ok(r && !r.ok, '集采领导点名本部账：拒'); }
  const CB = require('../miniprogram/utils/curbook.js');
  CB.reset(); CB.set(J);
  ['qPrices', 'qLastIn', 'qSearch', 'qLossPending', 'qTrace', 'qWeeklyReport', 'qVehicle', 'qSaleInvoiceDone', 'qSaleUninvoiced', 'qPlans', 'qPlanSuggest', 'qArTerms'].forEach(a => ok(CB.withBook(a, {}).book === J, '前端 ' + a + ' 带 book'));
  ok(CB.withBook('qSalesNames', {}).book === undefined, '前端 反证：与账无关的读不带');
  CB.reset();
  // 客户额度页：没有自营这本账（自营客户预付走 climit）——分段条不出自营段，选自营时落到第一段
  const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  ok(!/consign-only/.test(R('miniprogram/pages/custbook/index.wxml')), 'custbook 分段条出自营段（问1231-05：自营账有预付一本账，不再 consign-only）');
  ok(/consignOnly[\s\S]{0,200}\.filter\(k => !consignOnly \|\| k !== 'self'\)/.test(R('miniprogram/components/bookbar/index.js')), 'bookbar consignOnly 滤掉自营段');
  ok(!/b === 'self' \? '' : b/.test(R('miniprogram/pages/custbook/index.js')) && /return b; \} catch/.test(R('miniprogram/pages/custbook/index.js')), 'custbook 选自营就请求自营账（问1231-05，服务端 selfBooks 认 self）');
  finish('d7418');
})().catch(e => { console.log('❌ 崩', e && e.stack || e); process.exit(1); });
