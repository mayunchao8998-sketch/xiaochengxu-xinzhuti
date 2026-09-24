const A = require('./flow61-复核-补资料与存货入口.js'), B = require('./flow70-每日指导价.js');
const cfg = { title: '冻结核对', intro: '<div class="x-intro"><h1>6.3 冻结核对 · 客户现货首屏（真代码）</h1></div>', rows: [] };
cfg.a = { todo: 0, customer: A.guest.customer, 'customer#p': A.guest['customer#p'] };
cfg.b = { todo: 0, customer: B.g.customer };
cfg.rows.push(['现货（客户）· 普通 / 缺资料', '', 'a', [['customer', '普通'], ['customer#p', '缺资料']]]);
cfg.rows.push(['现货（客户）· 今日报价', '', 'b', [['customer', '含报价']]]);
module.exports = cfg;
