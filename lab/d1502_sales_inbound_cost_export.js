// d1502 · 2026-10-10 G1：业务经理拿入库采购价——导出流水表、库存台账
//   c1 业务经理导出入库出库流水表：入库行进价列有 3122；自己的出库行有 3456；没有乙的 4567／客户乙
//   c2 业务经理导库存台账：采购金额列有 3122（原本就有，不许回退）
//   c3 反证：库管导流水、台账无 3122（d1400 口径不回退）；客户、闻喜库导流水被拒；公司领导导流水仍有 3122
//   c4 入库单（inbill）表本身没有价格列：业务经理仍不开放（该单据由物采或库管导出），不扩范围
// 用法：node lab/d1502_sales_inbound_cost_export.js     撤修：D1500_REVERT=1
const C = require('./d1500_common'); const { seed, sheet, ok } = C;
const ev = t => ({ type: t, start: C.sh(-30), end: C.today });
(async () => {
  seed(); let r = await sheet('s', ev('flow'));
  ok('c1', !r.err && r.txt.indexOf('3122') >= 0 && r.txt.indexOf('RK-G1') >= 0, '业务经理导流水：入库行有 3122 与入库单号' + (r.err ? '（' + r.err + '）' : ''));
  ok('c1', r.txt.indexOf('3456') >= 0 && r.txt.indexOf('4567') < 0 && r.txt.indexOf('客户乙') < 0, '业务经理导流水：自己的出库行有 3456，无乙的 4567／客户乙');
  seed(); r = await sheet('s', ev('ledger'));
  ok('c2', !r.err && r.txt.indexOf('3122') >= 0, '业务经理导库存台账仍有 3122');
  seed(); r = await sheet('k', ev('flow'));
  ok('c3', !r.err && r.txt.length > 2 && r.txt.indexOf('3122') < 0, '库管导流水无 3122（反证）');
  seed(); r = await sheet('k', ev('ledger'));
  ok('c3', !r.err && r.txt.indexOf('3122') < 0, '库管导台账无 3122（反证）');
  for (const w of ['g', 'w']) { seed(); r = await sheet(w, ev('flow')); ok('c3', !!r.err && r.txt.indexOf('3122') < 0, (w === 'g' ? '客户' : '闻喜库') + '导流水被拒（反证）：' + r.err); }
  seed(); r = await sheet('b', ev('flow'));
  ok('c3', !r.err && r.txt.indexOf('3122') >= 0 && r.txt.indexOf('4567') >= 0, '公司领导导流水仍有 3122、4567（反证）');
  seed(); r = await sheet('s', ev('inbill'));
  ok('c4', !!r.err, '业务经理导入库单仍拒（表里没有价格列，不扩范围）：' + r.err);
  C.done('d1502');
})();
