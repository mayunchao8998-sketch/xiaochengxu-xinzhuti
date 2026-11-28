// 问1303-05：按小程序同一函数（miniprogram/utils/price.js lineCost／fundUsed）算每张入库单的采购单价与金额，供备用总表对齐看板「已用」。
// 用法：node line_costs.js <raw目录> <输出json> ；只读本机 JSON。
const fs = require('fs'), path = require('path');
const ROOT = process.env.BOOKS_REPO || path.join(__dirname, '..', '..');
const P = require(path.join(ROOT, 'miniprogram/utils/price.js'));
const rv = (k, v) => v && typeof v === 'object' && Object.keys(v).length == 1 && '$date' in v ? new Date(v['$date']) : v;
const rd = n => JSON.parse(fs.readFileSync(path.join(process.argv[2], n + '.json'), 'utf8'), rv);
const o = rd('orders'), p = rd('prices'), out = {};
o.filter(x => x && x.voided !== true && (x.mode === 'in' || x.mode === 'direct')).forEach(x => {
  out[x.code] = (x.items || []).map(it => { const l = P.lineCost(it, x.date, p); return { spec: it.spec, weight: it.weight, price: l.price, amount: l.amount, priced: l.priced }; });
});
fs.writeFileSync(process.argv[3], JSON.stringify(out));
console.log('入库／直发单 ' + Object.keys(out).length + ' 张 → ' + process.argv[3]);
