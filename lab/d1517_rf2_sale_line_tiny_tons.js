// d1517 · rf2：api/index.js saleLineYuan 对极小吨（1e-7、−2.7e-17，String() 带指数）曾抛「金额超限」——先把吨按三位小数规整再算。
//   手算：1e-7 吨 → 三位小数 0.000 吨 → 0 元；−2.7e-17 → 0 元（不得出 −0）；0.0004 吨×3000 → 0.000 吨 → 0；0.0005 → 0.001 吨×3000＝3 元；
//         37.724 吨×2911.962 仍＝CENTS.lineCents（不被改口径）；9.5e4 吨×3000（毫吨超上限）仍抛「金额超限」；非有限数仍当 0
//   修前红、修后绿、撤修再红：D1517_SRC=<文件> 可指向临时副本
// 用法：node lab/d1517_rf2_sale_line_tiny_tons.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const CENTS = require(path.join(ROOT, 'cloudfunctions/api/cents.js'));
const src = fs.readFileSync(process.env.D1517_SRC || path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
const a = src.indexOf('function lineYuan('), b = src.indexOf('function planRowsToItems(');
if (a < 0 || b < 0) { console.log('❌ 没找到 lineYuan／saleLineYuan'); process.exit(2); }
const saleLineYuan = new Function('CENTS', src.slice(a, b) + '; return saleLineYuan;')(CENTS);
let bad = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const val = (w, p) => { try { return saleLineYuan(w, p); } catch (e) { return 'ERR:' + e.message; } };
ok(val(1e-7, 3000) === 0, '1e-7 吨×3000 ＝ 0（实得 ' + val(1e-7, 3000) + '）');
ok(val(-2.7e-17, 3000) === 0 && !Object.is(val(-2.7e-17, 3000), -0), '−2.7e-17 吨×3000 ＝ 0、不是 −0（实得 ' + val(-2.7e-17, 3000) + '）');
ok(val(0.0004, 3000) === 0, '0.0004 吨×3000 ＝ 0（实得 ' + val(0.0004, 3000) + '）');
ok(val(0.0005, 3000) === 3, '0.0005 吨×3000 ＝ 3（0.001 吨；实得 ' + val(0.0005, 3000) + '）');
ok(val(37.724, 2911.962) === CENTS.lineCents(37.724, 2911.962) / 100, '37.724×2911.962 仍同 lineCents（实得 ' + val(37.724, 2911.962) + '）');
ok(val(1.0005, 3000) === CENTS.lineCents(1.0005, 3000) / 100, '1.0005×3000 不被规整改口径（同 lineCents 实得 ' + val(1.0005, 3000) + '）');
ok(/金额超限/.test(String(val(9.5e4, 3000))), '9.5e4 吨×3000 仍抛金额超限（实得 ' + val(9.5e4, 3000) + '）');
ok(val(NaN, 3000) === 0 && val(1, Infinity) === 0, '非有限数当 0');
console.log(bad ? 'd1517 失败 ' + bad : 'd1517 全过');
process.exit(bad ? 1 : 0);
