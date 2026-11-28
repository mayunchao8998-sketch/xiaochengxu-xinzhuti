// 问1303-12：按小程序同一套先进先出引擎（miniprogram/utils/price.js stockLayers → utils/fifo.js；正本 shared/fifo.js）
// 逐张出库单算 FIFO 出库成本、各规格在库货值、各规格累计采购额，供山晋总表出库表 O 列、库存台账回填。只读本机 JSON，不碰云端。
// 用法：node fifo_costs.js <raw目录> <输出json> [截止日 YYYY-MM-DD，缺省今天]
const fs = require('fs'), path = require('path');
const ROOT = process.env.BOOKS_REPO || path.join(__dirname, '..', '..');
const P = require(path.join(ROOT, 'miniprogram/utils/price.js'));
const rv = (k, v) => v && typeof v === 'object' && Object.keys(v).length == 1 && '$date' in v ? new Date(v['$date']) : v;
const rd = n => JSON.parse(fs.readFileSync(path.join(process.argv[2], n + '.json'), 'utf8'), rv);
const asOf = process.argv[4] || new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const orders = rd('orders'), prices = rd('prices');
const pool = P.stockLayers(orders, prices, asOf, '');     // 山晋自营账 stockOwner 为空
const R = pool.R;
const outs = (R.outs || []).map(X => ({ code: X.code, line: X.line, date: X.date, spec: X.spec, key: X.key, milli: X.milli, cogsFen: X.okCogsFen || 0, pendMilli: X.pendMilli || 0 }));
const ins = (R.layers || []).map(L => ({ code: L.code, line: L.line, date: L.date, spec: L.spec, milli: L.milli, costFen: L.costFen,
  diff: (() => { const l = P.lineCost(L.item, L.date, prices); return !!(l && l.priced && Math.abs(Math.round(Number(L.item.weight) * l.price * 100) - Math.round(l.amount * 100)) > 0); })() }));   // diff＝金额不是 吨×单价（按结算量结算的行），总表公式算不出，要写数值   // 入库层（含小程序按结算量算的采购金额）
const stock = P.stockShape(pool);
const buy = {};
orders.filter(o => o && o.voided !== true && o.mode === 'in' && !o.stockOwner && String(o.date || '') <= asOf).forEach(o => (o.items || []).forEach(it => {
  const l = P.lineCost(it, o.date, prices), k = it.spec; if (!l || !l.priced) return;
  buy[k] = (buy[k] || 0) + Math.round(l.amount * 100);
}));
fs.writeFileSync(process.argv[3], JSON.stringify({ ver: R.ver, mode: pool.mode, asOf, outs, ins, stock, buyFen: buy }));
console.log('FIFO 出库行 ' + outs.length + ' 行（' + pool.mode + '）→ ' + process.argv[3]);
