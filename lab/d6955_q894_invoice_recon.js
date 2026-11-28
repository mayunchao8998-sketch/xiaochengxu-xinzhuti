// 演练 d6955 · 问894 主报告：发票自洽零容差、移交单差额分字段、区间并集与跨年、票号失真即停、销项票空总额即停、回填口径与重述摘核销印记
// 全部现造数据（3 张票、4 车）；真样本只验过 8 月版式，10 月真包没拿到，本演练按线上返回的症状造同版式样本。
require('./clock_after_launch');
const fs = require('fs'), path = require('path');
const XLSX = require('xlsx-js-style');
const { load, S, as, stub } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const FILES = {};
stub.downloadFile = async ({ fileID }) => { if (!FILES[fileID]) throw new Error('无 ' + fileID); return { fileContent: FILES[fileID] }; };
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.users = [{ _id: 'u-p', _openid: 'o-p', name: '物采员', role: 'purchase', status: 'active' }];
const settle = load('cloudfunctions/settle/index.js');
const st = async (ev) => { as('o-p'); return await settle.main(ev); };

function zipStore(list) {
  const crcT = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c >>> 0; }
  const crc = (b) => { let c = -1; for (let i = 0; i < b.length; i++) c = crcT[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const locals = [], central = []; let off = 0;
  list.forEach(({ name, data }) => {
    const nm = Buffer.from(name, 'utf8'), c = crc(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6);
    lh.writeUInt32LE(c, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    locals.push(lh, nm, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt32LE(c, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, nm); off += 30 + nm.length + data.length;
  });
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([Buffer.concat(locals), cd, end]);
}
// 与 8 月真样本同表头
const HEAD = ['发票代码', '发票号码', '开票日期', '发票种类', '购买方名称', '购买方纳税人识别号', '购买方地址、电话', '购买方开户行及账号', '金额合计', '税额合计', '价税合计', '扣除额', '销售方名称', '销售方纳税人识别号', '销售方地址、电话', '销售方开户行及账号', '发票备注', '收款人', '复核人', '开票人', '税务组织', '操作人', '收票邮箱', '收票手机', '自定义备注', '发票请求流水号', '提取码', '提取链接', '开票项目名称', '规格型号', '单位', '数量', '单价', '金额', '价税合计', '税率', '税额', '折扣额', '特定业务', '版式下载状态', '来源单据ID', '商品税收分类编码'];
const ci = (n, last) => last ? HEAD.lastIndexOf(n) : HEAD.indexOf(n);
const INVS = [
  { no: '26142000000000000001', spec: 'Ф18×9000', qty: 10, amt: 1000, tax: 130 },
  { no: '26142000000000000002', spec: 'Ф20×9000', qty: 20, amt: 2000, tax: 260 },
  { no: '26142000000000000003', spec: 'Ф25×9000', qty: 30, amt: 3000, tax: 390 }
];
// opt.blankHead：这些票的票头「金额合计／税额合计」留空（新版式）；opt.hoNoTax：移交单里按票号改不含税；opt.lineAmt：明细行金额改
function pkg(opt) {
  opt = opt || {};
  const rows = [HEAD.slice()];
  INVS.forEach(v => {
    const h = new Array(HEAD.length).fill('');
    h[ci('发票号码')] = (opt.numNo === v.no) ? Number(v.no) : v.no; h[ci('开票日期')] = '2026-08-25 17:46:02'; h[ci('价税合计')] = v.amt + v.tax;
    if (!(opt.blankHead || []).includes(v.no)) { h[ci('金额合计')] = v.amt; h[ci('税额合计')] = v.tax; }
    rows.push(h);
    const l = new Array(HEAD.length).fill('');
    l[ci('开票项目名称')] = '*黑色金属冶炼压延品*螺纹钢 HRB400E'; l[ci('规格型号')] = v.spec; l[ci('单位')] = '吨'; l[ci('数量')] = v.qty;
    l[ci('金额', true)] = (opt.lineAmt && opt.lineAmt[v.no]) || v.amt; l[ci('价税合计', true)] = v.amt + v.tax; l[ci('税率')] = 0.13; l[ci('税额', true)] = v.tax;
    rows.push(l);
  });
  const ws1 = XLSX.utils.aoa_to_sheet(rows); const wb1 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb1, ws1, '工作簿1');
  const ho = [['山西建投物资贸易有限公司交接发票登记表'], [], ['序号', '发票属性\n（专票/普票）', '发票代码', '发票号码', '开票日期', '开票方名称', '不含税金额', '税额', '含税金额', '税率', '备注', '结算日期']];
  let sa = 0, stx = 0, si = 0;
  INVS.forEach((v, i) => {
    const a = (opt.hoNoTax && opt.hoNoTax[v.no]) || v.amt;
    ho.push([i + 1, '专票', '', v.no, 46259, '山西建龙实业有限公司', a, v.tax, a + v.tax, 0.13, '山晋国际', (opt.period && opt.period[v.no]) || '8.17-8.23']);
    sa += a; stx += v.tax; si += a + v.tax;
  });
  ho.push(['合计：', '', '', '', '', '', sa, stx, si, '', '', '']);
  const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet(ho), '2026.8.25山晋国际');
  const w = (wb) => XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const zip = zipStore([{ name: '建投物贸开票数据-20260817至20260823.xlsx', data: w(wb1) }, { name: '建投物贸发票移交单-20260817至20260823.xlsx', data: w(wb2) }]);
  const id = 'cloud://lab/p' + Math.random().toString(36).slice(2); FILES[id] = zip; return id;
}

const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
function mkOrders() {
  S.orders = [];
  const O = (id, spec, w, amt) => S.orders.push({ _id: id, code: id, ticketNo: 'T' + id, mode: 'in', date: '2026-08-20', voided: false, settleStatus: 'settled', items: [{ spec: spec.replace('Ф', 'Φ'), weight: w, settled: true, settleQty: w, costAmount: amt }] });
  O('a1', 'Ф18×9000', 10, 1130); O('b1', 'Ф20×9000', 20, 2260); O('c1', 'Ф25×9000', 30, 3390);
}
(async () => {
  console.log('\n【d6955】问894 发票对账口径');
  mkOrders();
  // 5 发票自洽零容差：明细金额多 0.01 元（旧容差 0.02 放过）必须报差、verdict=internal
  let r = await st({ action: 'invoiceParse', fileID: pkg({ lineAmt: { [INVS[0].no]: 1000.01 } }) });
  eq([r.ok, r.verdict, Math.abs(r.result.checks.lineVsMeta)], [true, 'internal', 0.01], '5／8 明细多 0.01 元：整数分对账报差、verdict=internal');
  // 6 移交单差额分字段：不含税改 100，含税／税额不动 → 只有 hoNoTaxGap 有数
  r = await st({ action: 'invoiceParse', fileID: pkg({ hoNoTax: { [INVS[1].no]: 2100 } }) });
  eq([r.result.checks.hoNoTaxGap === null ? null : Math.abs(r.result.checks.hoNoTaxGap), r.result.checks.hoTaxGap], [100, 0], '6 移交单不含税差 100：hoNoTaxGap=100、hoTaxGap=0（一字段不再装三种差）');
  // 3 区间并集：三张票区间不同取最早起～最晚止；月份晚于开票月且没写年算上一年
  r = await st({ action: 'invoiceParse', fileID: pkg({ period: { [INVS[0].no]: '8.10-8.16' } }) });
  eq([r.period.start, r.period.end], ['2026-08-10', '2026-08-23'], '3 区间取并集（不是只认第一张票）');
  r = await st({ action: 'invoiceParse', fileID: pkg({ period: { [INVS[0].no]: '12.1-12.7' } }) });
  eq([r.period.start], ['2025-12-01'], '3 区间 12 月晚于 8 月开票月且没写年：算上一年');
  // 4 票号失真：20 位票号被存成数字格（超 2^53）必须停下点名，不拿失真的号去对
  r = await st({ action: 'invoiceParse', fileID: pkg({ numNo: INVS[0].no }) });
  ok(r.ok === false && /票号/.test(r.msg), '4 票号被存成数字格：停下并点名票号，msg=' + r.msg);
  // 销项票：含税金额取不到停下，不按 0 记
  { const rows = [['发票号码', '开票日期', '购买方名称', '价税合计', '规格型号', '数量', '金额', '税额'], ['26142000000000009999', '2026-08-25', '某客户', '', 'Φ18', 1, 100, 13]];
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'S1');
    let msg = '';
    try { settle.parseSaleInvoiceFile(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), false); } catch (e) { msg = String(e.message || e); }
    ok(/含税金额取不到/.test(msg), '销项票含税金额空：停下点名，msg=' + msg); }
  // 10 回填：只有不含税单价／金额的行不回填（不把不含税数写进含税 costAmount）
  const applyRows = settle.applyRows;
  S.orders = [{ _id: 'n1', code: 'n1', mode: 'in', date: '2026-10-20', voided: false, items: [{ spec: 'Φ18×9000', weight: 10 }], logs: [] }];
  let x = await applyRows([{ orderId: 'n1', itemIndex: 0, row: { spec: 'Φ18×9000', qty: 10, priceNoTax: 2655, amountNoTax: 26550, priceTax: 0, amountTax: 0 } }], '测');
  eq([x.ok, x.rejected, S.orders[0].items[0].settled === true], [0, 1, false], '10 只有不含税金额：整行拒收、不结算、不写 costAmount');
  // 13 重述改了金额：原发票核销印记摘掉、invoiceStatus 回到未核销
  S.orders = [{ _id: 'n2', code: 'n2', mode: 'in', date: '2026-10-20', voided: false, invoiceStatus: 'invoiced', logs: [{ act: '采购人工结算', t: new Date('2026-10-21T00:00:00Z') }],
    items: [{ spec: 'Φ18×9000', weight: 10, settled: true, settleQty: 10, costPrice: 2600, costAmount: 26000, invoiced: true, invoiceNo: '26142000000000000001', invoiceDate: '2026-10-25' }] }];
  x = await applyRows([{ orderId: 'n2', itemIndex: 0, restate: true, row: { spec: 'Φ18×9000', qty: 10, priceTax: 2700, amountTax: 27000, priceNoTax: 2389.38, amountNoTax: 23893.8 } }], '测');
  const i2 = S.orders[0].items[0];
  eq([i2.costAmount, i2.invoiced, i2.invoiceNo, S.orders[0].invoiceStatus], [27000, false, '', 'none'], '13 重述改金额：核销印记摘除、整单回到未核销');
  console.log('\n' + (bad ? '❌ d6955 有 ' + bad + ' 处不对' : '✅ d6955 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
