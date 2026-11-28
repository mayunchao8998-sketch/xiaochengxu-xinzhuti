'use strict';
// -*- coding: utf-8 -*-
// d5431（问385 G3 追加）：①寄存货库存明细 worth 只给本部、集采永不带；②问199 乙「货源只能选本单位寄存」旧前端（无 _fv）回 UPDATE_MSG、新前端照常拦。
//   问1305-01：货值按行取自己账（本部/集采各一份）；反证 D5431_MUT=2 改回共用一份本部账的旧写法，必须红。
//   反证：D5431_MUT=0 去掉旧前端分流（始终回原文案）；=1 库存明细每行都带 worth:1。必须红。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv'; process.env.UNITSTOCK_LEGACY_NEW = '1';
const C = require('./v15chain');
const { S, ok, seed, sentReset, finish, as } = C;
const L = require('./load');
const MI = process.env.D5431_MUT === undefined ? -1 : Number(process.env.D5431_MUT);
const JC = '集采分公司', BB = '物资贸易总部', SPEC = 'Φ16×12000', UP = '请更新小程序后再试';
const rep = [];
if (MI === 0) rep.push({ from: "Number(e && e._fv) >= 2 ? '货源只能选本单位寄存' : UPDATE_MSG", to: "'货源只能选本单位寄存'" });
if (MI === 2) rep.push({ from: "return (me && me.role === 'keeper') ? null : ownerWorthBySpec(owner); }", to: "return (me && me.role === 'keeper') ? null : ownerWorthBySpec('物资贸易总部'); }" });
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const raw = async (who, ev) => { as(who); return api.main(ev); };
seed(X => {
  let i = 0;
  const U = (oid, role, unit) => { X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }); };
  U('FAKE_TOP', 'admin', C.IC); U('FAKE_JCsales', 'sales', JC); U('FAKE_JCkeeper', 'keeper', JC);
  const mk = (id, mode, owner, w, pr = 3000) => ({ _id: id, code: id, mode, date: '2026-10-20', voided: false, verified: true, settleStatus: 'settled', stockOwner: owner, orgUnit: owner, party: 'FAKE_方', wxStatus: 'done', wbConfirmed: true, items: [{ spec: SPEC, grade: 'HRB400E', weight: w, pieces: w, settled: true, costPrice: pr, costAmount: w * pr }], totalWeight: w, totalCost: w * pr });
  X.orders = [mk('J1', 'in', JC, 40, 3200), mk('B1', 'in', BB, 30), mk('B2', 'out', BB, 5)];
  const bal = (unit, book) => ({ _id: 'usb_FAKE_' + unit, unit, specKey: SPEC, spec: SPEC, bookPieces: book, book, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 0, heldBy: [] });
  X.unit_stock_bal = [bal(BB, 25), bal(JC, 40)];
});
(async () => {
  sentReset();
  const l = await raw('FAKE_TOP', { action: 'qUnitStockBal', _fv: 2 });
  const rows = (l.data && l.data.rows) || (l.data && l.data.list) || [];
  const b = rows.filter(r => r.unit === BB)[0], j = rows.filter(r => r.unit === JC)[0];
  ok(!!b && !!j, '库存明细两行都在：' + JSON.stringify(l).slice(0, 200));
  ok(!!b && typeof b.worth === 'number', '本部行带 worth（数值）：' + JSON.stringify(b));
  // 问1305-01：每行只取自己账的货值（本部 25 吨×3000、集采 40 吨×3200），集采行绝不借本部账的数，不传单位与单传某家一致
  ok(!!j && j.worth === 40 * 3200 && b.worth === 25 * 3000 && j.worth !== b.worth, '集采行带集采账货值、本部行带本部账货值、两行不同：' + JSON.stringify([b && b.worth, j && j.worth]));
  const lb = await raw('FAKE_TOP', { action: 'qUnitStockBal', _fv: 2, unit: JC }), lbb = await raw('FAKE_TOP', { action: 'qUnitStockBal', _fv: 2, unit: BB });
  const w1 = ((lb.data && (lb.data.rows || lb.data.list)) || []).filter(r => r.unit === JC)[0], w2 = ((lbb.data && (lbb.data.rows || lbb.data.list)) || []).filter(r => r.unit === BB)[0];
  ok(!!w1 && !!w2 && w1.worth === j.worth && w2.worth === b.worth, '单传集采／单传本部与不传单位的货值一致：' + JSON.stringify([w1 && w1.worth, w2 && w2.worth]));
  const lj = await raw('FAKE_JCsales', { action: 'qUnitStockBal', _fv: 2 });
  const jr = (lj.data && (lj.data.rows || lj.data.list)) || [];
  ok(jr.length > 0 && jr.every(r => r.unit === JC && r.worth === 40 * 3200), '集采岗位看库存明细：无本部行、只带自己账的货值：' + JSON.stringify(lj).slice(0, 200));
  const OR = { mode: 'in', truck: '晋A12345', stockOwner: '', party: 'FAKE_方', date: '2026-10-21', items: [{ spec: SPEC, grade: 'HRB400E', weight: 1, pieces: 1 }] };
  const n2 = await raw('FAKE_JCkeeper', { action: 'addOrder', _fv: undefined, reqId: undefined, order: OR });
  const o2 = await raw('FAKE_JCkeeper', { action: 'addOrder', order: OR });
  ok(n2.ok === false && n2.msg === UP, '旧前端（无 _fv）撞货源闸回 UPDATE_MSG：' + JSON.stringify(n2).slice(0, 160));
  ok(o2.ok === false && /^货源只能选本单位寄存$/.test(o2.msg || ''), '新前端（_fv 2）照常拦并回原文案：' + JSON.stringify(o2).slice(0, 160));
  finish('d5431');
})().catch(e => { console.log('FAIL ' + e.stack); process.exit(1); });
