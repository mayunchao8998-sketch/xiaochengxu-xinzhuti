// -*- coding: utf-8 -*-
// d6962 · 问894 遗留：条9 税额核对（账上无税额单列、税差只记不拦）／条14 按开票方比且不吞别批已盖行／L12 价差 103＝93＋10 与 83／15 钉死
// 反证：MUT=<k>
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
const SF = 'cloudfunctions/settle/index.js', PL = 'miniprogram/utils/planpl.js';
const MUTS = {
  tax_blocks: [SF, "taxState = 'diff';   // 条9：税额不符只记不拦，不改行状态、不挡核销", "taxState = 'diff'; if (status === 'ok') status = 'diff';"],
  unknown_ok: [SF, "taxState = 'unknown';   // 条9", "taxState = 'ok';   // 条9"],
  no_tax_sum: [SF, "    tax: taxSum,\n", ""],
  no_party: [SF, "function aggSkipOrder(o, opt) { return !!(opt &&", "function aggSkipOrder(o, opt) { return !!(false &&"],
  no_stamp: [SF, "function aggSkipItem(it, opt) { return !!(opt &&", "function aggSkipItem(it, opt) { return !!(false &&"],
  stamp_all: [SF, "!((opt.ownNos || []).indexOf(String(it.invoiceNo || '')) >= 0 || (it.invoiceBatch && it.invoiceBatch === opt.pkgId))", "true"],
  no_wire: [SF, "const sa = await settleAggInPeriod(period.start, period.end, _csScope, aggOptOf(pkg));", "const sa = await settleAggInPeriod(period.start, period.end, _csScope);"],
  r83: [PL, "(mill - 83)", "(mill - 80)"],
  r15: [PL, "(mill + Number(p.freight || 0) + 15)", "(mill + Number(p.freight || 0) + 20)"]
};
L.mutate(MUTS);
const { ok, src } = L;
require('./d2050_common');
const S = require('../cloudfunctions/settle/index.js');
const PR = require('../miniprogram/utils/price.js');
(async () => {
  console.log('\n【d6962】问894 遗留 条9／条14／L12' + (process.env.MUT ? '（撤修：' + process.env.MUT + '）' : ''));
  // ── 条9 ──
  const H = ['发票号码', '价税合计', '金额合计', '税额合计', '开票项目名称', '规格型号', '数量', '金额', '税额', '税率'];
  const pl = S.parseInvLines([['标题'], H,
    ['FP-1', 128520, 113734.51, 14785.49, '', '', '', '', '', ''],
    ['', '', '', '', '螺纹钢', 'HRB400E Φ25×9米', 28.000, 113734.51, 14785.49, 0.13]]);
  const pkg = { linesData: pl, handover: { invoices: [{ no: 'FP-1', seller: '山西建龙实业有限公司', date: '2026-11-01' }], total: null } };
  const k = S.invSpecKey(pl.lines[0].item, pl.lines[0].spec);
  const mk = tax => ({ [k]: { spec: pl.lines[0].spec, qty: 28, inc: 128520, tax: tax, refs: [] } });
  const rU = S.reconcileInvoice(pkg, mk(0)), rM = S.reconcileInvoice(pkg, mk(14785.49)), rD = S.reconcileInvoice(pkg, mk(14000));
  ok(rU.rows[0].taxState === 'unknown' && rU.tax.unknown === 1 && rU.tax.matched === 0 && rU.tax.unknownSpecs.length === 1, '条9：账上无税额 → 单列「账上无税额」，不计入税额对平');
  ok(rU.rows[0].status === 'ok' && rU.diffCount === 0, '条9：账上无税额不拦（行仍按数量金额判 ok）');
  ok(rM.rows[0].taxState === 'ok' && rM.tax.matched === 1 && rM.tax.unknown === 0 && rM.tax.diff === 0, '条9：两边税额一致 → 计入税额对平');
  ok(rD.rows[0].taxState === 'diff' && rD.tax.diff === 1 && rD.tax.matched === 0 && rD.tax.diffSpecs.length === 1, '条9：税额差 785.49 元 → 记为税额不符并列出');
  ok(rD.rows[0].status === 'ok' && rD.diffCount === 0 && rD.batchOk === true, '条9：税额不符只记不拦（行状态、差异数、批次平衡不受影响）');
  const rDQ = S.reconcileInvoice(pkg, { [k]: { spec: pl.lines[0].spec, qty: 27, inc: 128520, tax: 14000, refs: [] } });
  ok(rDQ.rows[0].status === 'diff' && rDQ.rows[0].taxState === 'diff', '条9 反例：数量真差仍判 diff，税差一并记');
  // ── 条14 ──
  const opt = S.aggOptOf(pkg);
  ok(opt.parties.length === 1 && opt.ownNos.indexOf('FP-1') >= 0 && /^PK/.test(opt.pkgId), '条14：从移交单取开票方与本包票号');
  ok(S.aggSkipOrder({ party: '山西某某贸易有限公司' }, opt) === true, '条14：别家开票方的货不进本包');
  ok(S.aggSkipOrder({ party: '山西建龙实业有限公司' }, opt) === false && S.aggSkipOrder({ party: '' }, opt) === false, '条14 反例：同一开票方、或没记开票方的货照常进');
  ok(S.aggSkipOrder({ party: '山西某某' }, undefined) === false, '条14 反例：不传选项行为同旧');
  ok(S.aggSkipItem({ invoiced: true, invoiceNo: 'FP-0' }, opt) === true, '条14：已盖别批票号的行不进下一包合计');
  ok(S.aggSkipItem({ invoiced: true, invoiceNo: 'FP-1' }, opt) === false, '条14 反例：本包自己盖的行，重复对账仍计入');
  ok(S.aggSkipItem({ invoiced: true, invoiceBatch: opt.pkgId, invoiceNo: 'X' }, opt) === false && S.aggSkipItem({ invoiced: true, invoiceBatch: 'PKother' }, opt) === true, '条14：批次标识同理（本包计入、别包跳过）');
  ok(S.aggSkipItem({ invoiced: false, invoiceNo: 'FP-0' }, opt) === false, '条14 反例：未核销的行照常进');
  const sx = src(SF);
  ok(/aggSkipOrder\(o, opt\)/.test(sx) && /aggSkipItem\(it, opt\)/.test(sx), '条14：settleAggInPeriod 里真的用上了两道滤');
  ok((sx.match(/settleAggInPeriod\(period\.start, period\.end, _csScope, aggOptOf\(pkg\)\)/g) || []).length === 2, '条14：核销、对账两处调用都带本包开票方与票号');
  // ── L12 ──
  const pp = src(PL);
  ok(/\(mill - 83\)/.test(pp) && /\(mill \+ Number\(p\.freight \|\| 0\) \+ 15\)/.test(pp), 'L12：标准价 自提 建龙价−83、送货 +运费+15 钉死');
  const prices = [{ diameter: 25, category: '螺纹钢', date: '2026-11-02', mill: 3500, spread: 93 + 10, createTime: '2026-11-02T01:00:00Z' }];
  ok(PR.priceOf(prices, 'Φ25×9000', '2026-11-03') === 3500 - 103, 'L12：指导价−103＝采购价（价差 103＝93 到太原运费＋10 让价）');
  ok(93 + 10 === 103 && /价差 103 ＝ 93 到太原运费 ＋ 10 让价/.test(L.fs.readFileSync(path.join(L.ROOT, 'CLAUDE.md'), 'utf8')), 'L12：口径文字与 93＋10 同钉');
  L.done(__filename, MUTS);
})();
