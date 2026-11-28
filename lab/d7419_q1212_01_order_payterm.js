// -*- coding: utf-8 -*-
// d7419 · 问1212-01：出库单详情钱卡「现金／账期」——服务端 qOrderDoc 带 payTerm／creditDays／dueDate（取计划批准快照，到期日＝出库日＋账期）；
//   只给看得到钱的人（库管不给）；没快照不带；前端结算方式芯片、收款状态／账期／到期日各占一行，不再按单位隐（集采、本部带钱）
//   反证：D7419_MUT=1 去掉服务端到期日计算 → 红
'use strict';
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const FA = path.join(__dirname, '../cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
const MUT = process.env.D7419_MUT === '1';
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT) { const A = "AC.addDays(ct.startBy === 'month' ? AC.monthEnd(sd) : sd, ct.days)"; if (BAK.indexOf(A) < 0) { console.log('锚点没找到'); process.exit(2); } fs.writeFileSync(FA, BAK.replace(A, "''")); }
const Q = require('./q452_fixture');
const { L, S, J, reset, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
(async () => {
  console.log('\n【d7419】问1212-01 出库单详情付款方式／账期／到期日' + (MUT ? '（反证）' : ''));
  reset();
  const od = S.orders.filter(o => o.mode === 'out' && o.stockOwner === J)[0];
  const doc = async who => { const r = await call(api, who, { action: 'qOrderDoc', id: od._id }); return r && r.ok ? r.data.order : null; };
  // ① 赊销 30 天、按出库日算
  S.plans.push({ _id: 'pc1', schemeCode: 'PLC1', stockOwner: J, orgUnit: J, status: 'approved', arSnap: { payTerm: 'credit', creditTerms: { days: 30, startBy: 'ship' } } });
  od.planId = 'pc1';
  let o = await doc('o-a');
  ok(o && o.payTerm === 'credit' && o.creditDays === 30, '赊销：payTerm＝credit、账期 30');
  ok(o && o.dueDate === require('../cloudfunctions/api/arcalc.js').addDays(String(od.date).slice(0, 10), 30), '到期日＝出库日＋30 天（' + (o && o.dueDate) + '）');
  // ② 现金
  S.plans.push({ _id: 'pc2', schemeCode: 'PLC2', stockOwner: J, orgUnit: J, status: 'approved', arSnap: { payTerm: 'cash' } });
  od.planId = 'pc2';
  o = await doc('o-a');
  ok(o && o.payTerm === 'cash' && o.creditDays === undefined && o.dueDate === undefined, '现金：只带 payTerm，不带账期／到期日');
  // ③ 没快照不带
  od.planId = 'nope';
  o = await doc('o-a');
  ok(o && o.payTerm === undefined, '没有计划快照：不带');
  // ④ 库管看不到钱：不给
  od.planId = 'pc1';
  const ko = await doc('o-kj');
  ok(!ko || ko.payTerm === undefined, '库管：不带付款方式');
  // ⑤ 前端
  const W = R('miniprogram/pages/detail/index.wxml'), JS = R('miniprogram/pages/detail/index.js');
  ok(/收款状态[\s\S]{0,80}o\.payText/.test(W) && /wx:if="\{\{o\.termCash\}\}"/.test(W) && !/noMoney/.test(W), '前端：现金版多一行收款状态，不再按 noMoney 隐（集采带钱）');
  ok(/>账期<[\s\S]{0,80}o\.creditDays/.test(W) && />到期日<[\s\S]{0,80}o\.dueDate/.test(W) && /wx:if="\{\{o\.termCredit && o\.dueDate\}\}"/.test(W) && /wx:if="\{\{o\.termCredit && o\.creditDays\}\}"/.test(W) && !/noMoney/.test(W), '前端：账期版账期、到期日各一行，不再按 noMoney 隐（集采带钱）');
  ok(/termTag: d\.payTerm === 'credit' \? '账期'/.test(JS) && /creditDays: d\.payTerm === 'credit'/.test(JS), '前端：芯片取 现金／账期');
  ok(!/cost-pair[^\n]*(结算方式|账期|到期日|收款状态)/.test(W), '数格只留采购成本、单位成本');
  finish('d7419');
})();
