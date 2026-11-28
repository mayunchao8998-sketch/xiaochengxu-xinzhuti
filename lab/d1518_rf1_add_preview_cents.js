// d1518 · rf1：录出库页（pages/add）金额预览与服务端同口径。销售单价是 type=digit 输入框，没有两位小数限制（wxml:295、onItemInput 不截位），
//   可带 3 位以上小数；旧预览 r2(吨×价) 与服务端 lineCents（吨按毫吨、单价先取整到分）在这类价上差分钱。改走同口径，add/logic.js 由 pgmod 重生成。
//   手算：0.5 吨×3000.005 → 单价取整 3000.01 → 0.5×3000.01＝1500.005 → 1500.01（旧预览 1500.00）；
//         12.345 吨×3100.004 → 单价 3100.00 → 38269.50（旧预览 r2(38269.5138)＝38269.51）；
//         37.724 吨×2911.962 → 2911.96 → 109850.7…同 CENTS；两行合计逐行到分再相加
// 用法：node lab/d1518_rf1_add_preview_cents.js
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const SRC = process.env.D1518_PAGE || path.join(ROOT, 'miniprogram/pages/add/index.js');
const { mkPage } = require('./mpload');
const CENTS = require(path.join(ROOT, 'cloudfunctions/api/cents.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '✅ ' : '❌ ') + m); if (!c) bad++; };
const pg = mkPage(SRC.replace(path.join(ROOT, 'miniprogram') + path.sep, ''), { call: async () => [], alert: () => {}, askNotice: async () => true });
const tot = items => { pg.data.items = items; pg.calc(); return pg.data.totalSale; };
const it = (w, p) => ({ weight: String(w), pieces: '', salePrice: String(p) });
ok(tot([it(0.5, 3000.005)]) === '1500.01', '0.5 吨×3000.005 预览 1500.01（实得 ' + pg.data.totalSale + '）');
ok(tot([it(12.345, 3100.004)]) === '38269.50', '12.345 吨×3100.004 预览 38269.50（实得 ' + pg.data.totalSale + '）');
const want = CENTS.lineCents(37.724, 2911.962) / 100;
ok(tot([it(37.724, 2911.962)]) === want.toFixed(2), '37.724 吨×2911.962 同 lineCents ' + want.toFixed(2) + '（实得 ' + pg.data.totalSale + '）');
ok(tot([it(0.5, 3000.005), it(12.345, 3100.004)]) === '39769.51', '两行逐行到分再加 39769.51（实得 ' + pg.data.totalSale + '）');
ok(tot([it(10, 3000)]) === '30000.00' && tot([it('', '')]) === '0.00', '整数价、空行不变');
const src = fs.readFileSync(SRC, 'utf8');
ok(/saleAmount: saleLineYuan\(Number\(w\.toFixed\(3\)\), sp\)/.test(src), '提交前确认框的行金额 saleAmount 同走 saleLineYuan');
console.log(bad ? 'd1518 失败 ' + bad : 'd1518 全过');
process.exit(bad ? 1 : 0);
