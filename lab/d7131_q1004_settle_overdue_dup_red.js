'use strict';
// -*- coding: utf-8 -*-
// d7131_red · 问1004 W4 乙6：settle 里 _csScope 只在 parse／apply／invoiceParse／invoiceApply／invoiceUnapply 五个动作算，
//   其余读动作（invoiceOverdue、shipParse）不带账本范围。
//   现红＝坐实缺陷 W4-1：invoiceOverdue（物采岗，集采、本部的物采也能调）回「自营」超期未开票的供应商、车数、吨数、金额——集采、本部的物采拿到自营账数；
//   现红＝坐实缺陷 W4-2：shipParse 的 dupCode／ovrList 按全库查单号，集采、本部物采拿别账发货单号就能换回别账入库单号（含覆盖判定）。
//   断言照正确口径写（集采只见集采、本部只见本部、自营只见自营）。反证：构造越权时断言能抓到（本文件本身即是；正查在 d7132）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7131_q1004_settle_overdue_dup_red.js
const F = require('./q452_fixture');
const { L, S, as, H, J } = F;
const XLSX = require('xlsx');
const stub = require('./stubs/wx-server-sdk.js');
const settle = L.load('cloudfunctions/settle/index.js', {});
const { ok, finish } = F;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, uid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const xl = aoa => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), 'Sheet1'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
const BK = [['', '自营', 'ZZS', 'FHZZS001'], [J, '集采', 'ZZJ', 'FHZZJ001'], [H, '本部', 'ZZH', 'FHZZH001']];
const OLD = new Date(Date.now() - 40 * 86400000);
function base() {
  F.reset();
  S.users = S.users.concat([U('lb', 'boss', { orgUnit: '贸易分公司' })]);
  S.orders = BK.map(b => ({ _id: 'in' + b[2], mode: 'in', voided: false, code: 'RK' + b[2], ticketNo: b[3], date: '2026-10-01', party: 'SUP' + b[2], ...(b[0] ? { stockOwner: b[0], orgUnit: b[0] } : { orgUnit: '贸易分公司' }),
    invoiceStatus: 'none', logs: [{ act: '结算回填', t: OLD }], items: [{ spec: 'Φ25×12000', weight: 10, settleQty: 10, settled: true, invoiced: false, costAmount: 33330 }] }));
  S.oplogs = []; S.switches = []; S.__newGate = 'on';
}
stub.downloadFile = async () => ({ fileContent: SHEET });
let SHEET = null;
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ _fv: 2 }, ev)); };
(async () => {
  console.log('\n【d7131_red】问1004 W4：invoiceOverdue／shipParse 不带账本范围（现红）');
  // invoiceOverdue：三个物采各调一次，回包里只许出现本账供应商
  for (const [who, own] of [['pb', '自营'], ['pj', '集采'], ['ph', '本部']]) {
    base();
    const r = await call('o-' + who, { action: 'invoiceOverdue' });
    const s = JSON.stringify(r);
    const others = BK.filter(b => b[1] !== own).filter(b => s.indexOf('SUP' + b[2]) >= 0).map(b => b[1]);
    ok(r.ok && others.length === 0, 'invoiceOverdue ' + who + '（' + own + '物采）回包不带别账供应商：' + (others.length ? '漏了 ' + others.join('、') + '账供应商' : '干净') + (r.ok ? '' : '（' + r.msg + '）'));
    ok(s.indexOf('SUP' + BK.filter(b => b[1] === own)[0][2]) >= 0, '  正查：' + who + ' 能看到本账超期未开票的供应商（防假绿，应有本账那一组）');
  }
  // shipParse：别账发货单号不能换回别账入库单号
  for (const [who, own] of [['pj', '集采'], ['ph', '本部'], ['pb', '自营']]) {
    for (const b of BK.filter(x => x[1] !== own)) {
      base();
      const row = []; for (let i = 0; i < 16; i++) row.push('');
      row[1] = 'C1'; row[2] = '螺纹钢'; row[3] = 'HRB400E'; row[4] = '2026-10-01'; row[8] = 'Φ25×12000'; row[9] = '晋A00001'; row[12] = 10; row[13] = b[3]; row[14] = 10;
      SHEET = xl([['发货明细'], row]);
      const r = await call('o-' + who, { action: 'shipParse', fileID: 'cloud://cloud-test.bucket/ship/x.xlsx' });
      const s = JSON.stringify(r);
      ok(s.indexOf('RK' + b[2]) < 0, 'shipParse ' + who + '（' + own + '物采）拿' + b[1] + '账发货单号：回包不带' + b[1] + '账入库单号 RK' + b[2] + '（' + (r.ok ? (s.indexOf('RK' + b[2]) >= 0 ? '漏' : '干净') : r.msg) + '）');
    }
  }
  finish('d7131_red ');
})();
