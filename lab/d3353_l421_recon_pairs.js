// d3353 · 问088 L421 对账差异成对引原文：发票行与发货表行一对一，带原表行号和原文；程序侧拼，不新增 AI 工具
// 反证：MUT=<k>
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
const PF = 'cloudfunctions/settle/pairs.js', SF = 'cloudfunctions/settle/index.js';
const MUTS = {
  no_src: [SF, "invoiceNo: cur, srcRow: i + 1,", "invoiceNo: cur,"],
  no_pairs: [SF, "pairs: status === 'diff' ? require('./pairs.js').make(iv.refs, st.refs) : []", "pairs: []"],
  all_pairs: [SF, "pairs: status === 'diff' ?", "pairs: true ?"],
  no_ship_src: [SF, "srcRow: Number.isInteger(r.srcRow) ? r.srcRow : null   // 问088 L421", "srcRow: null   // 问088 L421"],
  no_refs: [SF, "srcRow: Number.isInteger(it.srcRow) ? it.srcRow : null, qty: Number(it.settleQty", "srcRow: null, qty: Number(it.settleQty"],
  sign: [PF, "dQty: t3((l ? l.qty : 0) - (r ? r.qty : 0))", "dQty: t3(Math.abs((l ? l.qty : 0) - (r ? r.qty : 0)))"],
  max9: [PF, "const MAX = 3;", "const MAX = 9;"],
  no_click: ['miniprogram/pages/add-tool/sheets/invoice-sheet/index.wxml', 'bindtap="togglePair">出处 <text class="zf">', '>出处 <text class="zf">'],
  no_map: ['miniprogram/pages/add-tool/sheets/invoice-sheet/index.js', "pairs: (r.pairs || []).map(", "pairs: (r.pairsX || []).map("]
};
L.mutate(MUTS);
const { ok, src } = L;
require('./d2050_common');
const S = require('../cloudfunctions/settle/index.js'), P = require('../cloudfunctions/settle/pairs.js');
(async () => {
  console.log('\n【d3353】问088 L421 对账差异成对引原文' + (process.env.MUT ? '（撤修：' + process.env.MUT + '）' : ''));
  const H = ['发票号码', '价税合计', '金额合计', '税额合计', '开票项目名称', '规格型号', '数量', '金额', '税额', '税率'];
  const raw = [['标题'], H,
    ['FP-1011-08', 128520, 113734.51, 14785.49, '', '', '', '', '', ''],
    ['', '', '', '', '螺纹钢', 'HRB400E Φ25×9米', 28.000, 113734.51, 14785.49, 0.13]];
  const pl = S.parseInvLines(raw);
  ok(pl.lines.length === 1 && pl.lines[0].srcRow === 4, '开票数据解析保留原表行号（明细在第 4 行）');
  const mkRef = (no, row, qty, inc) => ({ no: no, srcRow: row, qty: qty, inc: inc });
  const pr = P.make([mkRef('FP-1011-08', 2, 28, 128520)], [{ ticketNo: 'FH-1011', code: 'RK1', srcRow: 5, qty: 27.88, inc: 127969.2 }]);
  ok(pr.length === 1 && pr[0].inv.row === 2 && pr[0].ship.row === 5 && pr[0].dQty === '0.120' && pr[0].dInc === '550.80', '成对：左发票第 2 行、右发货表第 5 行，差 0.120 吨、550.80 元');
  ok(pr[0].inv.text === '发票 FP-1011-08 第 2 行：28.000 吨 含税 128,520.00 元' && pr[0].ship.text === '发货表 FH-1011 第 5 行：27.880 吨 含税 127,969.20 元', '原文两行与预览一致（千分位、吨 3 位、元 2 位）');
  const neg = P.make([mkRef('A', 1, 27, 100)], [{ ticketNo: 'T', code: 'C', srcRow: 2, qty: 28, inc: 150 }]);
  ok(neg[0].dQty === '-1.000' && neg[0].dInc === '-50.00', '发货表多于发票时差为负，带符号');
  const old = P.make([mkRef('A', 3, 1, 10)], [{ ticketNo: 'T', code: 'C', srcRow: null, qty: 1, inc: 10 }]);
  ok(old[0].ship.row === null && !/第/.test(old[0].ship.text), '老单没有发货表行号：只写单号，不编行号');
  ok(P.make([mkRef('A', 1, 5, 1), mkRef('B', 2, 4, 1), mkRef('C', 3, 3, 1), mkRef('D', 4, 2, 1)], []).length === 3, '一个规格最多摆 3 对');
  const sa = { 'a|b|c': { spec: 'S', qty: 27.88, inc: 127969.2, tax: 0, refs: [{ ticketNo: 'FH-1011', code: 'RK1', srcRow: 5, qty: 27.88, inc: 127969.2 }] } };
  const key = Object.keys(S.reconcileInvoice({ linesData: pl, handover: { invoices: [], total: null } }, {}).rows)[0];
  const rec = S.reconcileInvoice({ linesData: pl, handover: { invoices: [], total: null } }, {});
  ok(rec.rows.length === 1 && rec.rows[0].status === 'invoiceOnly' && rec.rows[0].pairs.length === 0, '只有一边（仅发票）不成对');
  const k = Object.keys((() => { const o = {}; pl.lines.forEach(l => { o[S.invSpecKey(l.item, l.spec)] = 1; }); return o; })())[0];
  const rec2 = S.reconcileInvoice({ linesData: pl, handover: { invoices: [], total: null } }, { [k]: { spec: pl.lines[0].spec, qty: 27.88, inc: 127969.2, tax: 0, refs: sa['a|b|c'].refs } });
  ok(rec2.rows[0].status === 'diff' && rec2.rows[0].pairs.length === 1 && rec2.rows[0].pairs[0].inv.row === 4 && rec2.rows[0].pairs[0].ship.row === 5, '对账有差异的规格带成对引文');
  const rec3 = S.reconcileInvoice({ linesData: pl, handover: { invoices: [], total: null } }, { [k]: { spec: pl.lines[0].spec, qty: 28, inc: 128520, tax: 0, refs: [] } });
  ok(rec3.rows[0].status === 'ok' && rec3.rows[0].pairs.length === 0, '对平的规格不出引文');
  ok(/srcRow: Number\.isInteger\(it\.srcRow\) \? it\.srcRow : null, qty: Number\(it\.settleQty/.test(src(SF)), '已结算汇总的每笔引用带发货表行号');
  ok(/srcRow: Number\.isInteger\(r\.srcRow\) \? r\.srcRow : null   \/\/ 问088 L421/.test(src(SF)), 'shipImport 把发货表原行号存进入库明细');
  const w = src('miniprogram/pages/add-tool/sheets/invoice-sheet/index.wxml');
  ok(/bindtap="togglePair">出处 <text class="zf">/.test(w) && !/出处 ›/.test(w) && /发货表/.test(w) && /差（吨）/.test(w) && /差（元）/.test(w) && /出处 /.test(w), '页面：左发票右发货表、差数格、出处');
  const jj = src('miniprogram/pages/add-tool/sheets/invoice-sheet/index.js');
  ok(/togglePair/.test(jj) && /pairs: \(r\.pairs \|\| \[\]\)\.map\(/.test(jj), '页面：点出处看原文两行');
  const ix = src('cloudfunctions/ai/index.js'); ok(!/reconPair|invoicePair/.test(ix), '没有新增 AI 工具');
  L.done(__filename, MUTS);
})();
