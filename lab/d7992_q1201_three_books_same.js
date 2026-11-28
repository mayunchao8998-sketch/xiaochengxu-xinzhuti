// -*- coding: utf-8 -*-
// 问1201（用户令 11-20）：集采、物资贸易总部与自营（山晋国贸）功能完全一样、全部带价，只按账分开。
// 同一组入库／出库分别挂自营、集采、本部三账：单价、FIFO 层、在库货值、额度占用逐项与自营同算法相等。
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
const PRICE = require(path.join(root, 'cloudfunctions/api/price.js'));
let bad = 0, total = 0;
const ok = (n, c) => { total++; if (!c) { bad++; console.log('  ❌', n); } else console.log('  ✅', n); };
const BOOKS = ['', '集采分公司', '物资贸易总部'];
const prices = [{ date: '2026-10-30', spread: 103, diameter: 18, category: '螺纹钢', label: 'Φ18', mill: 3135, net: 3032, price: 3032 }, { date: '2026-11-10', spread: 103, diameter: 18, category: '螺纹钢', label: 'Φ18', mill: 3235, net: 3132, price: 3132 }];
const mk = ow => [
  { code: 'IN1', mode: 'in', date: '2026-11-02', stockOwner: ow, items: [{ spec: 'Φ18×12米', settled: false, weight: 30 }] },   // costPrice 空、未结算：按入库日指导价−103 现算
  { code: 'IN2', mode: 'in', date: '2026-11-11', stockOwner: ow, items: [{ spec: 'Φ18×12米', settled: false, weight: 20 }] },
  { code: 'OUT1', mode: 'out', wxStatus: 'done', date: '2026-11-12', stockOwner: ow, items: [{ spec: 'Φ18×12米', settled: false, weight: 35 }] }
];
const shape = (ow, book) => { const s = PRICE.stockShape(PRICE.stockLayers(mk(ow), prices, '2026-11-15', book)); return JSON.stringify(s); };
const base = shape('', undefined);
ok('自营算得出价，且出库已核减（在库 15 吨、货值非零、无未计价）', /"weight":15/.test(base) && /"cost":[1-9]/.test(base) && /"unpricedW":0/.test(base));
BOOKS.forEach(ow => {
  const lab = ow || '自营';
  ok(lab + '：不传 book，按传入的单算，与自营同算法结果逐字相等', shape(ow, undefined) === base);
  ok(lab + '：传 book 取本账，同上相等', shape(ow, ow) === base);
  ok(lab + '：额度占用 fundUsed 与自营相等', PRICE.fundUsed(mk(ow), prices, ow) === PRICE.fundUsed(mk(''), prices, ''));
  ok(lab + '：批次 batchLots 有批次、有进价', (PRICE.batchLots(mk(ow), prices, { end: '2026-11-15', book: ow }).specs || []).length > 0);
});
// 混账：传 book 只收本账，另两账的单不串进来
const mixed = [].concat(mk(''), mk('集采分公司'), mk('物资贸易总部'));
BOOKS.forEach(ow => ok((ow || '自营') + '：三账混在一起喂，传 book 只算本账，与单账结果相等', JSON.stringify(PRICE.stockShape(PRICE.stockLayers(mixed, prices, '2026-11-15', ow))) === base));
ok('混账不传 book：不把几本账混成一池，只算自营（隔离兜底）', JSON.stringify(PRICE.stockShape(PRICE.stockLayers(mixed, prices, '2026-11-15'))) === base);
ok('混账：三家额度各自只算自己的', BOOKS.every(ow => PRICE.fundUsed(mixed, prices, ow) === PRICE.fundUsed(mk(''), prices, '')));
// 反证：把「寄存货（stockOwner 非空）不进层／不占额度」的排除加回去，必红
const src = fs.readFileSync(path.join(root, 'cloudfunctions/api/price.js'), 'utf8');
const putBack = src.replace("&& !(String(o.date || '') > cutDay));", "&& !(String(o.date || '') > cutDay) && !o.stockOwner);").replace("bookOnly(orders, book).forEach(function (o) {\n    if (!o || o.voided === true) return;", "bookOnly(orders, book).forEach(function (o) {\n    if (!o || o.voided === true) return;\n    if (o.stockOwner) return;");
ok('反证：排除补丁加回去，源码能被识别出来（两处都替换成功）', putBack !== src && putBack.split('cutDay) && !o.stockOwner);').length === 2 && /if \(o\.stockOwner\) return;/.test(putBack));
const M = { exports: {} }; new Function('module', 'exports', 'require', '__dirname', putBack)(M, M.exports, p => require(p.startsWith('.') ? path.join(root, 'cloudfunctions/api', p) : p), path.join(root, 'cloudfunctions/api'));
const P2 = M.exports;
ok('反证：加回排除后，集采账算不出货值（本检查须红才算判据有效）', JSON.stringify(P2.stockShape(P2.stockLayers(mk('集采分公司'), prices, '2026-11-15', '集采分公司'))) !== base);
ok('源码里不再有「寄存货不进层／不占额度」的排除', !/cutDay\) && !o\.stockOwner\);/.test(src) && !/if \(o\.stockOwner\) return;/.test(src));
// 六份镜像逐字一致
const md = ['cloudfunctions/api', 'cloudfunctions/ai', 'cloudfunctions/export', 'cloudfunctions/settle', 'cloudfunctions/dailyExportMail'].map(d => fs.readFileSync(path.join(root, d, 'price.js'), 'utf8')).concat(fs.readFileSync(path.join(root, 'miniprogram/utils/price.js'), 'utf8'));
ok('price.js 六份镜像逐字一致', md.every(x => x === src));
console.log(bad ? '\n❌ d7992 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7992 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
