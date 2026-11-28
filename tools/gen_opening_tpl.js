'use strict';
// -*- coding: utf-8 -*-
// 问686：集采期初库存导入模板生成器。
// 系统里期初库存进账的实际入口＝物采在「导入」页传建龙《产品销售综合报表》发货明细（settle 云函数 sniff → shipParse → shipImport）。
// 该入口按「列位置」读（settle/index.js 的 SH：合同号 B、品类 C、牌号 D、发货日期 E、装车时间 F、规格 I、车牌 J、经办人 K、件数 M、发货通知单号 N、重量 O、收货地址 P），
// 认表靠前 8 行里有「发货通知单号」字样（detectKind），所以模板严格按这十六列位排，列头第 4 行，数据第 5 行起。
// 旧的 proposeUnitOpening 逐规格期初入口 10-15 已关（UNIT_NEW_CLOSED），不在此列。
// 用法：node tools/gen_opening_tpl.js <输出路径>；也可 require 后调 build() 取 { wb, rows }。
const path = require('path'), fs = require('fs');
let XLSX;
// 优先 xlsx-js-style（带样式）；本克隆的 cloudfunctions/export/node_modules 未装时退回 lab 的 xlsx（样式字段会被忽略，列位置不受影响）
try { XLSX = require(path.join(__dirname, '../lab/node_modules/xlsx-js-style')); }
catch (e) { XLSX = require(path.join(__dirname, '../lab/node_modules/xlsx')); }
const MARK = '示例（导入前删除）';
const HEAD = ['序号', '合同号', '品类', '牌号', '发货日期', '装车时间', '备用1', '备用2', '规格', '车牌号', '经办人', '备用3', '件数', '发货通知单号', '重量（吨）', '收货地址'];
const SAMPLES = [
  [MARK, 'HT-示例-001', '螺纹钢', 'HRB400E', '2026-11-01', '2026-11-01 08:30:00', '', '', 'Φ25×12000', '晋A12345', '张三', '', 60, 'SFN-示例-0001', 30.123, '闻喜承岳库'],
  [MARK, 'HT-示例-001', '盘螺', 'HRB400E', '2026-11-01', '2026-11-01 09:10:00', '', '', 'Φ8', '晋A67890', '张三', '', 0, 'SFN-示例-0002', 28.5, '闻喜承岳库']
];
const NOTES = [
  ['项目', '要求'],
  ['适用', '集采分公司期初库存进账，物采在「导入」页上传；货源选「集采分公司」'],
  ['列位置', '系统按列位置读，不能删列、插列、换列序；A、G、H、L 四列不读，留着占位'],
  ['表头', '第 4 行是列头，第 5 行起是数据；前 3 行是标题，可写可空；表头里必须有「发货通知单号」'],
  ['必填', '发货通知单号（N 列，不许重复，已入账的单号会被跳过）、规格（I 列）、重量（O 列，大于 0）'],
  ['建议填', '发货日期（E 列）、车牌号（J 列）、件数（M 列）、牌号（D 列，空则按 HRB400E）、品类（C 列）'],
  ['单位', '重量写吨，数字格式，最多 3 位小数；件数写整数；盘螺、高线没有件数，填 0'],
  ['日期', '写 2026-11-01 这种年月日；装车时间写 2026-11-01 08:30:00'],
  ['规格', '螺纹钢写 Φ25×12000（米数也可：Φ25×12 米）；盘螺、高线只写直径，如 Φ8，品类栏写盘螺或高线'],
  ['一单多行', '同一发货通知单号写多行，系统合并成一张入库单；同号各行的车牌、日期要一致'],
  ['价格', '本表没有价格列；采购价由结算单回填'],
  ['示例行', '第 5、6 行是示例，A 列标「示例（导入前删除）」，导入前整行删掉']
];
function build() {
  const aoa = [['集采分公司期初库存导入（建龙发货明细格式）'], [], [], HEAD].concat(SAMPLES);
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = HEAD.map((h, i) => ({ wch: [8, 14, 8, 10, 12, 20, 6, 6, 14, 10, 8, 6, 8, 18, 12, 14][i] }));
  const hs = { font: { bold: true }, alignment: { horizontal: 'center' } };
  HEAD.forEach((h, i) => { const a = XLSX.utils.encode_cell({ r: 3, c: i }); if (ws[a]) ws[a].s = hs; });
  [[4, 14], [5, 14], [4, 12], [5, 12]].forEach(([r, c]) => { const a = XLSX.utils.encode_cell({ r: r, c: c }); if (ws[a] && typeof ws[a].v === 'number') ws[a].z = c === 14 ? '0.000' : '0'; });
  [4, 5].forEach(r => { const a = XLSX.utils.encode_cell({ r: r, c: 0 }); if (ws[a]) ws[a].s = { font: { color: { rgb: 'C0392B' }, bold: true } }; });
  const wn = XLSX.utils.aoa_to_sheet(NOTES);
  wn['!cols'] = [{ wch: 10 }, { wch: 80 }];
  wn.A1.s = wn.B1.s = hs;
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, '期初库存');   // 必须第一张：系统只读第一张工作表
  XLSX.utils.book_append_sheet(wb, wn, '填写说明');
  return { wb: wb, head: HEAD, samples: SAMPLES, notes: NOTES, mark: MARK };
}
module.exports = { build, HEAD, SAMPLES, NOTES, MARK, XLSX };
if (require.main === module) {
  const out = process.argv[2];
  if (!out) { console.error('用法：node tools/gen_opening_tpl.js <输出路径.xlsx>'); process.exit(2); }
  fs.writeFileSync(out, XLSX.write(build().wb, { type: 'buffer', bookType: 'xlsx' }));
  console.log('已生成 ' + out);
}
