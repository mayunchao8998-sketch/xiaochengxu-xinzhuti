// -*- coding: utf-8 -*-
// d3490 · 问088 L420：库存台账导出「在库均价」写成公式（含合计行），引用同行「有价在库吨」「在库成本(元)」。
// 纯函数用合成表直接测；两处台账（export、dailyExportMail）用源码静态断言；撤修反证：公式文本、挂接、门槛各撤一次，必须变红。
// 本文件只写不跑（用户 10-23 令演练放最后）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
L.mutate({
  fxtext: ['cloudfunctions/export/ledgerfx.js', "f: 'ROUND(' + C + er + '/' + W + er + ',2)'", "f: 'ROUND(' + C + er + '*' + W + er + ',2)'"],
  fxgate: ['cloudfunctions/export/ledgerfx.js', 'if (!(r.w > MIN_W) || !(r.avg > 0)) return;', ''],
  fxtotal: ['cloudfunctions/export/ledgerfx.js', "f: 'IF(' + W + tr + '>0,ROUND(' + C + tr + '/' + W + tr + ',2),\"\")'", "f: undefined"],
  nobatch: ['cloudfunctions/export/index.js', "rows.push(withD(['', '\u3000\u7b2c' + (li + 1) + '\u6279'", "rows.push(withD(['', '\u3000\u7b2c0\u6279'"],
  nomoney: ['cloudfunctions/export/index.js', 'const fxOn = !noMoney && rr && rr.pricedW > 0', 'const fxOn = rr && rr.pricedW > 0']
});
const XLSX = require('xlsx-js-style');
const FX = require('../cloudfunctions/export/ledgerfx.js');

// 合成台账：标题、副标题、空行、表头（第 4 行），数据从第 5 行起；A 序号 … G 在库均价 … K 有价在库吨 L 在库成本
const header = ['序号', '规格', '期初结存（吨）', '本期入库（吨）', '本期出库（吨）', '期末结存（吨）', '在库均价(元/吨)', '本期采购金额（元）', '无价在库（吨）', '超卖（吨）', '有价在库（吨）', '在库成本（元）'];
const rows = [
  [1, 'Φ16×12', 10, 5, 3, 12, 3400, 17000, '', '', 12, 40800],
  [2, 'Φ25×12', 8, 0, 0, 8, '待核', 0, 8, '', '', ''],
  [3, 'Φ12×9', 5, 0, 1, 4, 3500, 0, '', '', 4, 14000],
  [],
  ['合计', '', 23, 5, 4, 24, '', 17000, 8, '', 16, 54800]
];
const aoa = [['标题'], ['副标题'], [], header].concat(rows);
const ws = XLSX.utils.aoa_to_sheet(aoa);
const n = FX.patch(XLSX, ws, { avgCol: 6, wCol: 10, costCol: 11 }, 5,
  [{ idx: 0, avg: 3400, w: 12, cost: 40800 }, { idx: 2, avg: 3500, w: 4, cost: 14000 }], { row: 9, w: 16, cost: 54800 });
L.ok(n === 3, '1 公式格数：两行数据加合计行共 3 个');
L.ok(ws.G5.f === 'ROUND(L5/K5,2)' && ws.G5.v === 3400 && ws.G5.t === 'n', '2 第一行均价是 ROUND(成本/有价吨,2) 公式，缓存值照旧');
L.ok(ws.G7.f === 'ROUND(L7/K7,2)' && ws.G7.v === 3500, '3 第三行同理（行号跟着数据行走）');
L.ok(ws.G6.f === undefined && ws.G6.v === '待核', '4 「待核」行不写公式，原样保留');
L.ok(ws.G9.f === 'IF(K9>0,ROUND(L9/K9,2),"")' && ws.G9.v === 3425, '5 合计行均价引用合计行的有价吨和成本，缓存值 54800/16');
// 列号平移：带「进货日期」列时整体后移一列
const ws2 = XLSX.utils.aoa_to_sheet([[], [], [], [], [1, 'a', 0, 0, '', 0, 0, 0, 3400, 0, 0, 0, 12, 40800]]);
FX.patch(XLSX, ws2, { avgCol: 8, wCol: 12, costCol: 13 }, 5, [{ idx: 0, avg: 3400, w: 12, cost: 40800 }], null);
L.ok(ws2.I5.f === 'ROUND(N5/M5,2)', '6 带进货日期列时列号后移一位（I＝均价，M＝有价吨，N＝成本）');
// 门槛：吨数不足、均价为 0、非数字格都不写
const ws3 = XLSX.utils.aoa_to_sheet([[], [], [], [], [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.0001, 5]]);
L.ok(FX.patch(XLSX, ws3, { avgCol: 6, wCol: 10, costCol: 11 }, 5, [{ idx: 0, avg: 0, w: 0.0001, cost: 5 }], { row: 9, w: 0.0001, cost: 5 }) === 0, '7 吨数低于门槛、均价为 0 都不写公式');

// 两处台账接线（静态）。问448：用户令「不要均价」——台账不再有均价列和均价公式，ledgerfx.js 只留作纯函数、台账不再挂它；
//   改成批次行：表头是「该批进价」，每批一行。这里钉死两处台账都不出现均价表头、不再挂公式补丁，且 export 的批次行、库管不印钱的门槛还在。
const ex = L.src('cloudfunctions/export/index.js'), mc = L.src('cloudfunctions/dailyExportMail/exportCore.js');
L.ok(!/ledgerfx\.js'\)\.patch\(/.test(ex) && !/ledgerfx\.js'\)\.patch\(/.test(mc), '8 两处台账都不再挂均价公式补丁');
L.ok(/const fxOn = !noMoney && rr && rr\.pricedW > 0;/.test(ex), '9 库管／分公司业务经理（noMoney）不印有价吨和成本');
L.ok(/'有价在库（吨）', '在库成本（元）'/.test(ex) && /'有价在库（吨）', '在库成本（元）'/.test(mc) && ex.indexOf("'在库均价(元/吨)', '本期采购金额（元）'") < 0 && mc.indexOf("'在库均价(元/吨)', '本期采购金额(元)'") < 0 && mc.indexOf("'在库均价（元/吨）'") < 0, '10 两处台账表头没有「在库均价」，尾部仍有两列');
L.ok(/'\u3000\u7b2c' \+ \(li \+ 1\) \+ '\u6279'/.test(ex.replace(/　第/g, '\u3000\u7b2c').replace(/批/g, '\u6279')) || ex.indexOf("'　第' + (li + 1) + '批'") >= 0, '11 export 台账有批次行');
const a = require('fs').readFileSync(path.join(L.ROOT, 'cloudfunctions/export/ledgerfx.js'), 'utf8'), b = require('fs').readFileSync(path.join(L.ROOT, 'cloudfunctions/dailyExportMail/ledgerfx.js'), 'utf8');
L.ok(a === b, '12 两份 ledgerfx.js 逐字相同');
L.done(__filename, {
  fxtext: 1, fxgate: 1, fxtotal: 1, nobatch: 1, nomoney: 1
});
