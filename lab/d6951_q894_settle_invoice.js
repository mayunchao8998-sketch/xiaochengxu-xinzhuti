// 演练 d6951 · 问894 主报告：跨票批次标识、只核对平的、失败计数与状态、缺数即停、撤销回执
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
    l[ci('开票项目名称')] = '*黑色金属冶炼压延品*螺纹钢 HRB400E'; l[ci('规格型号')] = v.spec; l[ci('单位')] = '吨'; l[ci('数量')] = (opt.blankQty === v.no) ? '' : v.qty;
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

const dbo = stub.database();
const origTx = dbo.runTransaction;
function failDoc(id) {   // 让某张单的事务写入失败（模拟云库异常）
  dbo.runTransaction = fn => origTx.call(dbo, async tx => fn({ collection: n => { const c = tx.collection(n); return n !== 'orders' ? c : { doc: d => { const q = c.doc(d); return d === id ? { get: () => q.get(), update: async () => { throw new Error('boom'); } } : q; } }; } }));
}
const okDb = () => { dbo.runTransaction = origTx; };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '：' + JSON.stringify(a));
(async () => {
  console.log('\n【d6951】问894 主报告');
  // ---- 1 跨票规格：Ф18 同时在两张票（第 2 张票改成 Ф18），盖批次标识不拒盖
  INVS[1].spec = 'Ф18×9000';
  S.orders = []; const O = (id, spec, w, amt) => S.orders.push({ _id: id, code: id, ticketNo: 'T' + id, mode: 'in', date: '2026-08-20', voided: false, settleStatus: 'settled', items: [{ spec: spec.replace('Ф', 'Φ'), weight: w, settled: true, settleQty: w, costAmount: amt }] });
  const reset = (c1) => { S.orders = []; O('a1', 'Ф18×9000', 10, 1130); O('b1', 'Ф18×9000', 20, 2260); O('c1', 'Ф25×9000', c1 || 30, 3390); };
  reset();
  let id = pkg({}), r = await st({ action: 'invoiceApply', fileID: id }), a = r.applied || {};
  const it = c => S.orders.find(o => o._id === c).items[0];
  eq([r.ok, a.cars, a.state], [true, 3, 'applied'], '1 跨票规格也核销（不再拒盖）：ok／车数／状态');
  eq([it('a1').invoiceBatch === a.pkgId, it('b1').invoiceBatch === a.pkgId, /^PK[0-9a-f]{10}$/.test(a.pkgId)], [true, true, true], '1 两车都盖同一个包号');
  eq([it('a1').invoiceNos, it('b1').invoiceNos], [[INVS[0].no, INVS[1].no], [INVS[0].no, INVS[1].no]], '1 批次标识带该规格涉及的全部票号');
  eq([it('c1').invoiceNo, it('c1').invoiceBatch || ''], [INVS[2].no, ''], '1 单票规格仍只写票号、不带批次');
  eq([a.failed.cars, a.verified, a.expected], [0, true, 3], '2 无失败：failed.cars=0，写后复读 verified，expected=车数');
  r = await st({ action: 'invoiceApply', fileID: id });
  eq([r.applied.state, r.applied.already], ['alreadyApplied', true], '2 重复核销：state=alreadyApplied');
  // ---- 2 失败计数：b1 事务写入失败，不许报成功
  reset(); failDoc('b1');
  r = await st({ action: 'invoiceApply', fileID: id }); a = r.applied || {}; okDb();
  eq([a.failed && a.failed.cars, a.failed && a.failed.codes, a.state, a.partial, a.expected], [1, ['b1'], 'partial', true, 3], '2 一车写失败：failed.cars=1、单号 b1、state=partial、expected=3');
  // ---- 3 只核对平的：c1 数量差 1 吨
  reset(29);
  r = await st({ action: 'invoiceApply', fileID: id });
  eq([r.ok, r.needConfirm, r.verdict], [false, true, 'diff'], '3 不带 partial：有差不核销，verdict=diff');
  r = await st({ action: 'invoiceApply', fileID: id, partial: true }); a = r.applied || {};
  eq([r.ok, a.cars, a.held.length, /25/.test(a.held[0] && a.held[0].spec), a.held[0] && a.held[0].reason], [true, 2, 1, true, '数量或金额对不平'], '3 partial：对平的 2 车先盖，没对平的 Ф25 列未回填并写原因');
  eq([it('c1').invoiced === true, it('a1').invoiced === true], [false, true], '3 没对平的规格没盖、对平的盖了');
  // ---- 4 缺数即停：某张票明细数量留空，点名票号，不当 0 比
  reset();
  r = await st({ action: 'invoiceParse', fileID: pkg({ blankQty: INVS[0].no }) });
  ok(r.ok === false && r.msg.indexOf('发票 ' + INVS[0].no) >= 0 && /「数量」是空的或不是数字/.test(r.msg), '4 数量留空：停下并点名票号和列，msg=' + r.msg);
  r = await st({ action: 'invoiceApply', fileID: pkg({ blankQty: INVS[0].no }) });
  ok(r.ok === false && r.msg.indexOf('发票 ' + INVS[0].no) >= 0 && !S.orders.some(o => o.items[0].invoiced === true), '4 缺数也不能核销、一车都没盖');
  // ---- 5 撤销回执：封账单上旧核销不撤，进 frozenKept；失败进 failed
  reset(); await st({ action: 'invoiceApply', fileID: id });
  S.orders.find(o => o._id === 'c1').logs = [{ act: '采购人工结算', t: '2026-08-01T00:00:00Z' }, { act: '发票核销', t: '2026-08-30T00:00:00Z' }];
  r = await st({ action: 'invoiceUnapply', fileID: id });
  eq([r.ok, r.unapplied.cars, r.unapplied.frozenKept, r.unapplied.state], [true, 2, 1, 'partial'], '5 撤销：2 车摘掉、1 行封账单不撤 frozenKept=1、state=partial');
  reset(); await st({ action: 'invoiceApply', fileID: id }); failDoc('a1');
  r = await st({ action: 'invoiceUnapply', fileID: id }); okDb();
  eq([r.ok, r.unapplied.failed.cars, r.unapplied.failed.codes, r.unapplied.state], [false, 1, ['a1'], 'partial'], '5b 撤销一车写失败：ok:false 且带失败计数 failed.cars=1、单号 a1（问906 只严）');
  console.log('\n' + (bad ? '❌ d6951 有 ' + bad + ' 处不对' : '✅ d6951 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('❌ 演练崩了：', e); process.exit(1); });
