// 演练 d6888 · 问888／889／891：发票压缩包对账（新版式票头金额只填一部分）、已核销过、回写现状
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
    h[ci('发票号码')] = v.no; h[ci('开票日期')] = '2026-08-25 17:46:02'; h[ci('价税合计')] = v.amt + v.tax;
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
    ho.push([i + 1, '专票', '', v.no, 46259, '山西建龙实业有限公司', a, v.tax, a + v.tax, 0.13, '山晋国际', '8.17-8.23']);
    sa += a; stx += v.tax; si += a + v.tax;
  });
  ho.push(['合计：', '', '', '', '', '', sa, stx, si, '', '', '']);
  const wb2 = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet(ho), '2026.8.25山晋国际');
  const w = (wb) => XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const zip = zipStore([{ name: '建投物贸开票数据-20260817至20260823.xlsx', data: w(wb1) }, { name: '建投物贸发票移交单-20260817至20260823.xlsx', data: w(wb2) }]);
  const id = 'cloud://lab/p' + Math.random().toString(36).slice(2); FILES[id] = zip; return id;
}
function mkOrders(extra) {
  S.orders = [];
  const O = (id, spec, w, amt, date) => S.orders.push({ _id: id, code: id, ticketNo: 'T' + id, mode: 'in', date: date || '2026-08-20', voided: false, settleStatus: 'settled', items: [{ spec: spec.replace('Ф', 'Φ'), weight: w, settled: true, settleQty: w, costAmount: amt }] });
  O('a1', 'Ф18×9000', 4, 452); O('a2', 'Ф18×9000', 6, 678); O('b1', 'Ф20×9000', 20, 2260); O('c1', 'Ф25×9000', 30, 3390);
}
(async () => {
  console.log('\n【d6888】发票包对账／已核销过／回写现状');
  mkOrders();
  // ① 8 月版式（票头金额齐）
  let id = pkg({});
  let r = await st({ action: 'invoiceParse', fileID: id });
  ok(r.ok && r.result.checks.metaVsHandover === 0 && r.result.checks.lineVsMeta === 0 && r.result.diffCount === 0, '8 月版式：三方平，metaVsHandover=' + (r.ok && r.result.checks.metaVsHandover));
  // ② 新版式：两张票头金额合计／税额合计留空
  id = pkg({ blankHead: [INVS[0].no, INVS[2].no] });
  r = await st({ action: 'invoiceParse', fileID: id });
  ok(r.ok && r.result.checks.metaVsHandover === 0 && r.result.checks.lineVsMeta === 0 && r.result.checks.lineTaxVsMeta === 0, '新版式票头空：补齐后不报假差（metaVsHandover=' + (r.ok && r.result.checks.metaVsHandover) + '，lineVsMeta=' + (r.ok && r.result.checks.lineVsMeta) + '）');
  // ③ 反证：移交单某票不含税改了 100 —— 票头空和不空都必须报差
  for (const blank of [[], [INVS[1].no]]) {
    const idT = pkg({ blankHead: blank, hoNoTax: { [INVS[1].no]: 2100 } });
    const rt = await st({ action: 'invoiceParse', fileID: idT });
    ok(rt.ok && Math.abs(rt.result.checks.metaVsHandover) >= 0.02, '改一张票的金额必报差（票头' + (blank.length ? '空' : '齐') + '）：metaVsHandover=' + (rt.ok && rt.result.checks.metaVsHandover));
    const ra = await st({ action: 'invoiceApply', fileID: idT });
    ok(!ra.ok && ra.needConfirm, '有差不能核销');
  }
  // ④ 明细行金额改了：lineVsMeta 报差
  { const rt = await st({ action: 'invoiceParse', fileID: pkg({ lineAmt: { [INVS[0].no]: 1050 } }) });
    ok(rt.ok && Math.abs(rt.result.checks.lineVsMeta) >= 0.02, '明细金额改了报差：lineVsMeta=' + (rt.ok && rt.result.checks.lineVsMeta)); }
  // ⑤ 核销：首次、重复、部分
  mkOrders(); id = pkg({ blankHead: [INVS[0].no] });
  r = await st({ action: 'invoiceApply', fileID: id });
  const a = r.applied || {};
  const stamped = S.orders.filter(o => o.items.some(i => i.invoiced === true));
  const stAmt = S.orders.reduce((s, o) => s + o.items.filter(i => i.invoiced === true).reduce((q, i) => q + i.costAmount, 0), 0);
  ok(r.ok && a.cars === 4 && a.already === false && Math.abs(a.amount - stAmt) < 0.005 && stamped.length === 4, '首次核销：4 车 ' + a.amount + '，与库里盖章一致');
  ok(a.written.cars === 4 && a.unwritten.cars === 0 && a.unwritten.list.length === 0 && Math.abs(a.written.tons - 60) < 1e-9, '回写现状：已回写 4 车 60 吨、未回写 0');
  r = await st({ action: 'invoiceApply', fileID: id });
  const b = r.applied || {};
  ok(r.ok && b.cars === 0 && b.already === true && b.alreadyCars === 4 && Math.abs(b.alreadyAmount - stAmt) < 0.005 && b.alreadyDone.invoiceNos.length === 3, '重复核销：already=true，已核销 4 车 ' + b.alreadyAmount + '，票号 ' + (b.alreadyDone && b.alreadyDone.invoiceNos.length) + ' 张');
  // 部分：把 b1 的印记摘掉（像早先只核销过一部分），再核销同一包
  S.orders.find(o => o._id === 'b1').items.forEach(i => { i.invoiced = false; i.invoiceNo = ''; });
  r = await st({ action: 'invoiceApply', fileID: id });
  const c = r.applied || {};
  ok(r.ok && c.cars === 1 && c.already === false && Math.abs(c.amount - 2260) < 0.005 && c.alreadyCars === 3 && Math.abs(c.alreadyAmount - (6780 - 2260)) < 0.005, '部分核销：新盖 1 车 2260，另有 3 车早已核销 ' + c.alreadyAmount);
  // 回写现状纯函数：已回写／未回写、吨、含税、原因
  const ws = settle.__invoiceWriteState;
  const keyInv = { 'k1': { no: '1' } }, amb = { 'k2': true };
  const w = ws([{ settled: true, invoiced: true, settleQty: 3, costAmount: 30, spec: 'x' }, { settled: false, settleQty: 9, costAmount: 90 }], keyInv, amb);
  ok(w.wN === 1 && w.wTons === 3 && w.wAmt === 30 && w.uN === 0, '回写现状：未结算行不计，已盖章计入已回写');
  const w2 = ws([{ settled: true, invoiced: false, settleQty: 2.5, costAmount: 25, spec: 'Φ12×9000', cat: '螺纹钢' }], {}, {});
  ok(w2.uN === 1 && w2.uTons === 2.5 && w2.uAmt === 25 && w2.reason === '这批发票没有这个规格', '回写现状：没盖章的记未回写并给原因');
  console.log('\n' + (bad ? '❌ d6888 有 ' + bad + ' 处不对' : '✅ d6888 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
