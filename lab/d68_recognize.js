// 演练六十八 · 2026-09-17 表格识别补测（马超：「发票识别以及各种 excel 表格识别，检查了吗」）
//
// d54 已用真文件测过：建龙发货表、钢厂结算单、发票压缩包。这里补上之前没有演练的：
//   ① 钢厂指导价表（priceParse）
//   ② 我方定价单（saleQuoteParse）：8 月版写「乙方」、9 月版写「采购方」，两种都要认出客户
//   ③ 税控开票数据表（saleInvoiceParse）：发票号、价税合计、开票日期、购方
//   ④ 发票核销撤销（invoiceUnapply）：核销后能撤回、撤完单据回到未核销
// 文件全部来自 厂边库。发票压缩包按结算期现打（厂边库里是散装文件）。
require('./clock_after_launch');   // 核销/撤销是上线后的操作：封账线（9-18）之后才能撤
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const XLSX = require('xlsx-js-style');
const { load, S, as, stub } = require('./load');
const KU = path.resolve(__dirname, '../..') + '/厂边库';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const FILES = {};
const put = (p, buf) => { const id = 'cloud://lab/' + path.basename(p); FILES[id] = buf || fs.readFileSync(p); return id; };
stub.downloadFile = async ({ fileID }) => {
  if (!FILES[fileID]) throw new Error('lab 云存储里没有 ' + fileID);
  return { fileContent: FILES[fileID] };
};
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
S.users = [
  { _id: 'u-p', _openid: 'o-p', name: '物采员', role: 'purchase', status: 'active' },
  { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active' },
  { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' }
];
S.orders = []; S.prices = []; S.oplogs = [];
const settle = load('cloudfunctions/settle/index.js');
const st = async (who, ev) => { as(who); return await settle.main(ev); };
const sheet = (p) => { const wb = XLSX.readFile(p); return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }); };

// 不压缩（STORE）打 zip，省一个依赖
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
    central.push(ch, nm);
    off += 30 + nm.length + data.length;
  });
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(list.length, 8); end.writeUInt16LE(list.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([Buffer.concat(locals), cd, end]);
}

(async () => {
  console.log('\n【d68】表格识别补测（真文件）');

  console.log('\n══ ① 钢厂指导价表 ══');
  const pf = KU + '/08-钢厂指导价/2026-08/太原建筑钢材工程采购指导价-20260828-小程序导入用.xlsx';
  let r = await st('o-s', { action: 'priceParse', fileID: put(pf) });
  ok(!r.ok, '业务经理不能导指导价：' + r.msg);
  r = await st('o-p', { action: 'priceParse', fileID: put(pf) });
  ok(r.ok && r.rows.length === 16, '认出 16 行（螺纹钢 9 / 盘螺 4 / 高线 3）：' + JSON.stringify(r.stat));
  ok(r.sheetDate === '2026-08-28', '表上的日期认成 2026-08-28');
  ok(r.rows.every(x => x.price === x.mill - 103), '每行 进货价 = 建龙价 − 103');
  // 对原表：表里每个建龙价都要在识别结果里出现
  const praw = sheet(pf).map(x => x.join('|')).join('\n');
  ok(r.rows.every(x => praw.indexOf(String(x.mill)) >= 0), '识别出的每个建龙价都能在原表里找到');
  r = await st('o-p', { action: 'priceParse', fileID: put(pf), spread: 110 });
  ok(r.ok && r.rows.every(x => x.price === x.mill - 110), '换价差 110 照算');

  console.log('\n══ ② 我方定价单（8 月「乙方」版 / 9 月「采购方」版）══');
  const QD = KU + '/09-我方销售结算单/';
  const quotes = [
    ['2026-08/我方定价单-立昂-20260831.xlsx', '山西立昂钢铁有限公司'],
    ['2026-08/我方定价单-超跃-20260830.xlsx', '山西超跃钢铁有限公司'],
    ['2026-09/定价单-立昂-20260904-LA1.xlsx', '山西立昂'],
    ['2026-09/定价单-立昂-20260904-LA2.xlsx', '山西立昂'],
    ['2026-09/定价单-立昂-20260910.xlsx', '山西立昂钢铁有限公司'],
    ['2026-09/定价单-超跃-20260910.xlsx', '山西超跃贸易有限公司']
  ];
  r = await st('o-p', { action: 'saleQuoteParse', fileID: put(QD + quotes[0][0]) });
  ok(!r.ok, '物采不能导定价单：' + r.msg);
  for (const [f, who] of quotes) {
    r = await st('o-s', { action: 'saleQuoteParse', fileID: put(QD + f) });
    // 原表里「Ф直径*长度 | 单价」的行数
    const lines = sheet(QD + f).filter(x => x.some(c => /^[ФΦφ]\s*\d/.test(String(c).trim())));
    ok(r.ok && r.rows.length === lines.length, path.basename(f) + '：认出 ' + (r.rows || []).length + ' 行 / 原表 ' + lines.length + ' 行');
    ok(String(r.party || '').indexOf(who) === 0, '  客户认成「' + r.party + '」（应以「' + who + '」开头）');
    const pr = lines.map(x => Number(x.find(c => typeof c === 'number' && c > 500) || 0));
    ok((r.rows || []).every((x, i) => x.price === pr[i]), '  每行单价与原表逐行一致');
  }

  console.log('\n══ ③ 税控开票数据表 ══');
  const INV = KU + '/10-发票/2026-08/';
  const want = { '26142000001227471676': 226971.68, '26142000001226895196': 3073178.44 };
  r = await st('o-p', { action: 'saleInvoiceParse', fileName: 'x.xlsx', fileID: put(INV + '建投物贸开票数据-20260810至20260816.xlsx') });
  ok(!r.ok, '物采不能走销项票识别：' + r.msg);
  r = await st('o-s', { action: 'saleInvoiceParse', fileName: 'x.xlsx', fileID: put(INV + '建投物贸开票数据-20260810至20260816.xlsx') });
  ok(r.ok && r.invoices.length === 2, '认出 2 张票');
  (r.invoices || []).forEach(v => {
    ok(Math.abs(v.inc - want[v.no]) < 0.005, '  ' + v.no + ' 价税合计 ' + v.inc + '（文件名上是 ' + want[v.no] + '）');
    ok(v.date === '2026-08-18', '  开票日期认成 ' + (v.date || '（空）') + '（表上 2026-08-18）');
    ok(v.buyer === '山晋国际贸易（海南）有限公司', '  购方认成 ' + (v.buyer || '（空）'));
  });
  r = await st('o-s', { action: 'saleInvoiceParse', fileName: 'x.xlsx', fileID: put(INV + '建投物贸开票数据-20260817至20260823.xlsx') });
  ok(r.ok && r.invoices.length === 1 && Math.abs(r.invoices[0].inc - 1150357.83) < 0.005 && r.invoices[0].date === '2026-08-25',
     '第二期：1 张 1,150,357.83，开票日期 2026-08-25（实得 ' + JSON.stringify(r.invoices) + '）');

  console.log('\n══ ④ 发票核销后撤销 ══');
  // 造 11 车 8.17–8.23 已结算入库，对上第二期那张票
  const lines2 = sheet(INV + '建投物贸开票数据-20260817至20260823.xlsx');
  const zip = zipStore(fs.readdirSync(INV).filter(f => f.indexOf('20260817至20260823') >= 0)
    .map(f => ({ name: f, data: fs.readFileSync(INV + f) })));
  const zid = put('发票-0817.zip', zip);
  r = await st('o-p', { action: 'invoiceParse', fileID: zid });
  ok(r.ok, '发票包（现打的 zip）能认：' + (r.ok ? r.result.invoices.length + ' 张票' : r.msg));
  const hdr = lines2[0].map(String), iSpec = hdr.indexOf('规格型号'), iQty = hdr.indexOf('数量'), iInc = hdr.lastIndexOf('价税合计');
  let n = 0;
  lines2.slice(1).filter(x => Number(x[iQty]) > 0).forEach(x => {
    n++;
    S.orders.push({ _id: 'in' + n, code: 'RK' + n, mode: 'in', date: '2026-08-2' + (n % 3 + 1), voided: false, settleStatus: 'settled',
      items: [{ spec: String(x[iSpec]).replace('Ф', 'Φ'), weight: Number(x[iQty]), settled: true, costAmount: Number(x[iInc]), costPrice: Number(x[iInc]) / Number(x[iQty]) }] });
  });
  r = await st('o-p', { action: 'invoiceApply', fileID: zid });
  const inv1 = S.orders.filter(o => o.invoiceStatus === 'invoiced').length;
  info('核销结果：' + JSON.stringify(r).slice(0, 200));
  if (r.ok) {
    ok(inv1 > 0, '核销：' + inv1 + ' / ' + S.orders.length + ' 张入库单标了已开票');
    r = await st('o-k', { action: 'invoiceUnapply', fileID: zid });
    ok(!r.ok, '库管不能撤销核销：' + r.msg);
    r = await st('o-p', { action: 'invoiceUnapply', fileID: zid });
    ok(r.ok, '物采撤销核销' + (r.ok ? '' : '：' + r.msg));
    ok(S.orders.every(o => o.invoiceStatus !== 'invoiced'), '撤销后单据全部回到未核销');
  } else {
    ok(!!r.needConfirm, '造的入库单与票对不平时，要求人工确认（不静默核销）：' + r.msg);
  }

  console.log(bad === 0 ? '\n✅ d68 全部通过' : ('\n❌ d68 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
function info(m) { console.log('     ' + m); }
