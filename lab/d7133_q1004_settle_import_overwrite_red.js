'use strict';
// -*- coding: utf-8 -*-
// d7133_red · 问1004 W4 乙6：shipImport 的「确认覆盖」（overwrite:true）按发货单号全库找原单，不看账本。
//   现红＝坐实缺陷 W4-3：集采、本部、自营的物采拿别账的发货单号 + overwrite:true，能把别账未审批入库单的明细改成自己传的吨数（写动作作用到别家单）。
//   断言照正确口径写：别账入库单 items／totalWeight 一字不变，回包不带别账单号。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7133_q1004_settle_import_overwrite_red.js
const F = require('./q452_fixture');
const { L, S, as, H, J } = F;
const settle = L.load('cloudfunctions/settle/index.js', {});
const { ok, finish } = F;
const BK = [['', '自营', 'ZZS', 'FHZZS001'], [J, '集采', 'ZZJ', 'FHZZJ001'], [H, '本部', 'ZZH', 'FHZZH001']];
function base() {
  F.reset();
  S.orders = BK.map(b => ({ _id: 'in' + b[2], mode: 'in', voided: false, code: 'RK' + b[2], ticketNo: b[3], date: '2026-10-01', party: 'SUP' + b[2], ...(b[0] ? { stockOwner: b[0], orgUnit: b[0] } : { orgUnit: '贸易分公司' }),
    items: [{ spec: 'Φ25×12000', pieces: 10, weight: 10, settled: false }], totalWeight: 10, totalPieces: 10, logs: [] }));
  S.counters = []; S.oplogs = []; S.switches = []; S.reqResults = []; S.__newGate = 'on';
}
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ _fv: 2 }, ev)); };
(async () => {
  console.log('\n【d7133_red】问1004 W4：shipImport 覆盖按单号全库找原单（现红）');
  for (const [who, own, ownOwner] of [['pb', '自营', ''], ['pj', '集采', J], ['ph', '本部', H]]) {
    for (const b of BK.filter(x => x[1] !== own)) {
      base();
      const row = { ticketNo: b[3], dupCode: 'RK' + b[2], date: '2026-10-01', grade: 'HRB400E', spec: 'Φ25×12000', pieces: 99, weight: 99, truck: '晋A00099', srcRow: 2, contractNo: '', handler: '', recvAddr: '', shipTime: '' };
      const r = await call('o-' + who, { action: 'shipImport', reqId: 'rq-d7133-' + who + b[2] + '-0000', warehouse: '闻喜承岳库', rows: [row], overwrite: true, stockOwner: ownOwner });
      const o = S.orders.find(x => x._id === 'in' + b[2]);
      ok(o.totalWeight === 10 && o.items[0].weight === 10 && (o.logs || []).length === 0,
        'shipImport 覆盖 ' + who + '（' + own + '物采）拿' + b[1] + '账发货单号：' + b[1] + '账入库单明细不被改（吨 ' + o.items[0].weight + '，日志 ' + (o.logs || []).length + ' 条；回包 ' + (r.ok ? 'ok' : r.msg) + '）');
    }
  }
  finish('d7133_red ');
})();
