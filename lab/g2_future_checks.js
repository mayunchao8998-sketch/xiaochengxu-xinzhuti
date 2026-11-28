// G2 共用检查：给一组单据，在当前固定时钟下，把「当前在库」的各个算法入口都跑一遍，返回 { 入口名: { weight, cost, ... } }。
// 入口：七份 price.js 的 stockRemain / movingPool / holdDaysOf / batchLots(all)、ai core.stockBySpec、api/ai stockagg.stockBySpec、settle stockBySpec。
const C = require('./g2_future_common');
const { path, ROOT, SPEC, PRICE_FILES } = C;
const { load, S } = require('./load');
const LEG = require('./legacy_moving_pool.js');   // 2026-10-11 移动加权对照件（各份 price.js 已不含 movingPool）
const sdk = require('wx-server-sdk');
const SA = { api: require(path.join(ROOT, 'cloudfunctions/api/stockagg.js')), ai: require(path.join(ROOT, 'cloudfunctions/ai/stockagg.js')) };
const core = require(path.join(ROOT, 'cloudfunctions/ai/core.js'));
const st = load('cloudfunctions/settle/index.js'); S.__env = 'cloud-test';
function seed(orders) { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; }); S.users = []; S.plans = []; S.oplogs = []; S.counters = []; S.orders = JSON.parse(JSON.stringify(orders)); }
async function probe(orders, asOf, today) {
  const r = {}, k = require(path.join(ROOT, 'cloudfunctions/api/price.js')).specKey(SPEC);
  PRICE_FILES.forEach(f => {
    const P = C.priceOf(f), tag = f.replace(/\/price\.js$/, '').replace(/^cloudfunctions\//, '');
    const a = P.stockRemain(orders, [], asOf)[k] || { weight: 0, cost: 0, pricedW: 0, over: 0 };
    r['stockRemain ' + tag] = a;
    const m = LEG.bind(P).movingPool(orders, [], asOf)[k] || { inW: 0, outW: 0 };
    r['movingPool ' + tag] = { weight: m.inW - m.outW, inW: m.inW, outW: m.outW };
  });
  const P0 = C.priceOf('cloudfunctions/api/price.js');
  const lots = ((P0.batchLots(orders, [], { all: true, end: asOf }).specs || [])[0] || { lots: [] }).lots;
  r['batchLots'] = { weight: lots.reduce((s, L) => s + L.left, 0), n: lots.length };
  const hd = P0.holdDaysOf(orders)[k];
  r['holdDays'] = { age: hd || 0 };
  const cs = core.stockBySpec(orders, [], asOf || today)[k] || { bal: 0, cost: 0 };
  r['ai core'] = { weight: cs.bal, cost: cs.cost };
  for (const n of ['api', 'ai']) {
    seed(orders);
    const l = (await SA[n].stockBySpec(sdk.database(), asOf)).filter(x => x.key === k)[0] || { inW: 0, outW: 0 };
    r['stockagg ' + n] = { weight: l.inW - l.outW, inW: l.inW, outW: l.outW };
  }
  seed(orders);
  const sm = await st.__stockBySpec(); const sv = Object.keys(sm).map(x => sm[x]).filter(x => Math.abs(x.weight) > 1e-9 || true);
  r['settle'] = { weight: sv.reduce((s, x) => s + x.weight, 0) };
  return r;
}
module.exports = { probe, seed };
