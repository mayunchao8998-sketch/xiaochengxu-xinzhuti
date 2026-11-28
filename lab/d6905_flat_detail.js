// 演练 d6905 · 问905：数电「已开票明细」每行都带发票号（价税合计是该行的），一张票多规格时整票含税不许被最后一行覆盖
// 样本形状取自 10.26-10.31 真包：1 张票 3 个规格，票头在「已开票」表，移交单另有一张。数字现造。
require('./clock_after_launch');
const XLSX = require('xlsx-js-style');
const { load, S } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
const settle = load('cloudfunctions/settle/index.js');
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

const NO = '26142000009999999999';
const LN = [['Ф20×12000', 141.064, 366017.38, 47582.26], ['Ф25×9000', 35.896, 95997.97, 12479.74], ['Ф28×12000', 68.152, 185880.05, 24164.41]];
const sum = (i) => Math.round(LN.reduce((a, l) => a + l[i], 0) * 100) / 100;
const AMT = sum(2), TAX = sum(3), INC = Math.round((AMT + TAX) * 100) / 100;
const det = [['发票号码', '开票项目名称', '规格型号', '单位', '数量', '金额', '价税合计', '税率', '税额']];
LN.forEach(l => det.push([NO, '*黑色金属冶炼压延品*螺纹钢 HRB400E', l[0], '吨', l[1], l[2], Math.round((l[2] + l[3]) * 100) / 100, '0.130000', l[3]]));
const head = [['发票号码', '金额', '税额', '价税合计'], [NO, AMT, TAX, INC]];
const ho = [['山西建投物资贸易有限公司交接发票登记表'], [], ['序号', '发票属性\n（专票/普票）', '发票代码', '发票号码', '开票日期', '开票方名称', '不含税金额', '税额', '含税金额', '税率', '备注', '结算日期'],
  [1, '专票', '', NO, 46329, '山西建龙实业有限公司', AMT, TAX, INC, 0.13, '山晋国际', '10.26-10.31'], ['合计：', '', '', '', '', '', AMT, TAX, INC]];
function wbBuf(sheets) { const wb = XLSX.utils.book_new(); sheets.forEach(([n, a]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(a), n)); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); }
function run(withHead) {
  const l = [{ name: 'a/开票信息.xlsx', data: wbBuf((withHead ? [['已开票', head]] : []).concat([['已开票明细', det]])) }, { name: 'a/移交.xlsx', data: wbBuf([['26.11.3山晋国际', ho]]) }];
  const pkg = settle.parseInvoiceZip(zipStore(l));
  return { pkg, rc: settle.reconcileInvoice(pkg, {}) };
}
[true, false].forEach(wh => {
  const { pkg, rc } = run(wh);
  const m = pkg.linesData.invMeta[NO];
  const tag = wh ? '有票头表' : '无票头表（靠移交单／明细合计补）';
  ok(Math.abs(m.inc - INC) < 0.005, tag + '：整票含税＝三行合计 ' + INC + '（得 ' + m.inc + '）');
  ok(Math.abs(rc.checks.metaVsHandover) < 0.005 && Math.abs(rc.checks.lineVsMeta) < 0.005 && Math.abs(rc.checks.lineTaxVsMeta) < 0.005, tag + '：票头对移交单、明细对票头三项差都是 0');
});
console.log('\n' + (bad ? '❌ d6905 有 ' + bad + ' 处不对' : '✅ d6905 全部通过'));
process.exit(bad ? 1 : 0);
