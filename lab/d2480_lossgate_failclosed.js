// d2480 · 2026-10-17 G08 亏损闸三处漏拦改失败关闭（问055 / 问056 / 问057）
//   F1 问055：库里无关的坏单让 FIFO ready=false，原先「整本不就绪＝全公司放行」。改成只看本单所涉规格的局部 FIFO；
//             该规格本身算不出＝业务经理送领导确认（lossPending），领导本人照旧（算不出不拦，亏了才弹确认）。
//   F2 问056：原先待核（pendMilli>0）直接放行。改成待核部分按已配层／价目表估成本判亏；估不出送领导确认。
//   F3 问057：直发单建单即已结算、绕过闸。改成落库前过闸，判亏／算不出的业务经理单落 lossPending，不落 settled。
//   每处都有「盈利单照常结算」反向用例。
// 撤修再红：把本文件拷到修前克隆（git worktree/克隆的 HEAD b2e34d80）的 lab/ 下跑，f1/f2/f3 组必须红；盈利反向用例必须仍绿。
// 另：D2480_REVERT=f1|f2|f3 在内存里把对应一处换回修前写法再跑（盘上不动），该组必须红。
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2480_REVERT || '';
if (REVERT) {
  const hit = f => String(f).replace(/\\/g, '/').endsWith('cloudfunctions/api/' + 'index.js');
  const swap = t => {
    if (REVERT === 'f1') {   // 局部 FIFO 改回全库：不整本就绪＝不判（修前写法：算不出放行）
      const a = t.indexOf('const local = LG.localOrders(rest, LG.specKeySet(items));');
      if (a < 0) { console.log('撤修锚点没找到 f1'); process.exit(3); }
      t = t.replace('const local = LG.localOrders(rest, LG.specKeySet(items));', 'const local = rest;');
      const b = t.indexOf("    const leader0 = ctx && ctx.leader ? ctx.leader : (isTopLeader(me) ? me : null);\n    const utext");
      if (b < 0) { console.log('撤修锚点没找到 f1b'); process.exit(3); }
      t = t.replace("    const leader0 = ctx && ctx.leader ? ctx.leader : (isTopLeader(me) ? me : null);\n    const utext", "    if (!(L.g && L.g.reason === 'PENDING')) return null;\n    const leader0 = ctx && ctx.leader ? ctx.leader : (isTopLeader(me) ? me : null);\n    const utext");
    } else if (REVERT === 'f2') {   // 待核直接放行：换回修前的 orderGross（pendMilli>0 不判）
      const k = 'const g = LG.orderGrossEst(R, order.code, function (x, a) {';
      if (t.indexOf(k) < 0) { console.log('撤修锚点没找到 f2'); process.exit(3); }
      t = t.replace(k, 'const g = LG.orderGross(R, order.code); (function (x, a) {');
    } else if (REVERT === 'f3') {   // 直发建单不过闸
      const k = "if (dLoss && dLoss.pending) return done(";
      if (t.indexOf(k) < 0) { console.log('撤修锚点没找到 f3'); process.exit(3); }
      t = t.replace(k, "if (false) return done(");
      t = t.replace("data.lossPending = dLoss.pending;", "data.lossPending = undefined;");
    }
    return t;
  };
  const orig = fs.readFileSync;
  fs.readFileSync = function (f) {
    const s = orig.apply(fs, arguments);
    if (typeof f !== 'string' || !hit(f)) return s;
    const t = swap(String(s));
    return typeof arguments[1] === 'string' || (arguments[1] && arguments[1].encoding) ? t : Buffer.from(t);
  };
  const js = Module._extensions['.js'];
  Module._extensions['.js'] = function (mod, filename) { if (!hit(filename)) return js(mod, filename); mod._compile(swap(orig.call(fs, filename, 'utf8')), filename); };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', SPEC2 = 'Φ25×12000', E = '电商分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now()), ago = d => bj(Date.now() - d * 86400e3);
let rq = 0;
const call = async (who, a) => { as(who); return api.main(Object.assign({ reqId: 'g2480-req-' + String(++rq).padStart(6, '0') }, a)); };
const IN = (id, code, date, w, pr, x) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [{ spec: SPEC, weight: w, settled: true, costPrice: pr }] }, x || {});
const OUT = (id, x) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', wxStatus: 'done', date: ago(1), voided: false, salesOpenid: 'o-s', salesManager: '业务甲', party: '客户甲', orgUnit: '贸易分公司', channel: 'external', payStatus: 'unpaid',
  totalWeight: 10, totalPieces: 4, totalSale: 11000, items: [{ spec: SPEC, weight: 10, pieces: 4, salePrice: 1100, saleAmount: 11000 }], saleSettleStatus: 'none', saleInvoiceStatus: 'none', settleStatus: 'none', logs: [], createTime: new Date() }, x || {});
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
// 价目表：Φ20 螺纹钢 建龙价 3300，价差 103 → 估成本 3197 元/吨（日期用固定的工作日，不跟今天走）
const PRICES = [{ _id: 'P', date: '2026-09-01', spread: 103, items: [{ diameter: 20, category: '螺纹钢', mill: 3300 }, { diameter: 25, category: '螺纹钢', mill: 3300 }] }];
const seed = (orders, prices) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = []; S.prices = prices === undefined ? [] : JSON.parse(JSON.stringify(prices));
  S.requests = []; S.counters = []; S.oplogs = []; S.config = [{ _id: 'subscribe' }];
};
const BASE = () => [IN('A', 'A', ago(30), 40, 1000)];
const od = id => S.orders.find(o => o._id === id);
const settle = (who, id, price, x) => call(who, Object.assign({ action: 'settleSale', id, price }, x || {}));
const pending = id => !!(od(id) && od(id).lossPending) && od(id).saleSettleStatus !== 'settled';
const settled = id => od(id) && od(id).saleSettleStatus === 'settled' && !od(id).lossPending;
const addDirect = (who, price, x) => call(who, Object.assign({ action: 'addOrder', order: { mode: 'direct', date: TODAY, party: '客户甲', address: '太原', items: [{ spec: SPEC, cat: '螺纹钢', weight: 10, pieces: 4, salePrice: price }] } }, x || {}));
const lastOrder = () => S.orders[S.orders.length - 1];
(async () => {
  let r;
  console.log('【d2480】G08 亏损闸失败关闭 ' + (REVERT ? '（撤修 ' + REVERT + '）' : ''));

  console.log('\n══ F1 问055：无关坏单不再让全公司放行 ══');
  // 基线：健康库里的亏损单被拦（对照）
  seed(BASE().concat([OUT('L')]));
  r = await settle('o-s', 'L', 500);
  ok('f1.0', pending('L') && r.ok && r.data && r.data.lossPending === true, '健康库亏损单业务经理结算→送领导确认（对照）');
  // 无关坏单：日期坏、规格不同
  seed(BASE().concat([OUT('L'), IN('X', 'X', 'bad', 1, 1, { items: [{ spec: SPEC2, weight: 1, settled: true, costPrice: 1 }] })]));
  r = await settle('o-s', 'L', 500);
  ok('f1.1', pending('L'), '库里有别的规格的坏日期单：本单亏损仍被拦（修前整本不就绪＝放行）');
  seed(BASE().concat([OUT('L'), IN('X', 'X', ago(5), 1, 1, { items: [{ spec: '', weight: 1 }] })]));
  r = await settle('o-s', 'L', 500);
  ok('f1.2', pending('L'), '库里有空规格坏单：本单亏损仍被拦');
  // 反向：盈利单带无关坏单照常结算
  seed(BASE().concat([OUT('L'), IN('X', 'X', 'bad', 1, 1, { items: [{ spec: SPEC2, weight: 1, settled: true, costPrice: 1 }] })]));
  r = await settle('o-s', 'L', 1100);
  ok('f1.3', r.ok && settled('L') && !(r.data && r.data.lossPending), '【反向】带无关坏单的盈利单照常结算，不误拦');
  seed(BASE().concat([OUT('L')]));
  r = await settle('o-s', 'L', 1100);
  ok('f1.4', r.ok && settled('L'), '【反向】健康库盈利单照常结算');
  // 本规格自己的坏单：算不出 → 业务经理送领导，盈利价也送（失败关闭）
  seed(BASE().concat([OUT('L'), IN('Y', 'Y', 'bad', 1, 1)]));
  r = await settle('o-s', 'L', 500);
  ok('f1.5', pending('L') && od('L').lossPending.unavail === true && r.data.loss && r.data.loss.unavailable === true, '本规格有坏单、亏损价：业务经理送领导确认，标「算不出」');
  seed(BASE().concat([OUT('L'), IN('Y', 'Y', 'bad', 1, 1)]));
  r = await settle('o-s', 'L', 1100);
  ok('f1.6', pending('L') && od('L').lossPending.unavail === true, '本规格有坏单、盈利价：同样送领导确认（算不出＝不放行）');
  // 领导本人不走 settleSale（销售结算价由业务经理回填），领导的路是待确认队列，见下一条
  seed(BASE().concat([OUT('L'), IN('Y', 'Y', 'bad', 1, 1)]));
  r = await settle('o-b', 'L', 500);
  ok('f1.7', !r.ok && od('L').saleSettleStatus !== 'settled' && !od('L').lossPending, '领导直接调 settleSale 被拒（回填归业务经理），单无变化');
  // 领导队列放行 unavail：不用带账面盈亏数字
  seed(BASE().concat([OUT('L'), IN('Y', 'Y', 'bad', 1, 1)]));
  await settle('o-s', 'L', 1100);
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L' });
  ok('f1.8', r.ok && settled('L') && od('L').lossConfirm && od('L').lossConfirm.unavailable === true, '领导在待确认队列放行「算不出」的单：不用带账面盈亏，落已结算并写确认记');
  // 另一位业务经理（非领导）不能放行
  seed(BASE().concat([OUT('L'), IN('Y', 'Y', 'bad', 1, 1)]));
  await settle('o-s', 'L', 1100);
  r = await call('o-k', { action: 'confirmLossSettle', id: 'L' });
  ok('f1.9', !r.ok && pending('L'), '非领导调确认被拒，单仍待确认');
  // 局部＝全局一致：健康库里，局部 FIFO 对本单的账面盈亏与全库 FIFO 算的一致
  {
    const FIFO = require('../cloudfunctions/api/fifo.js'), PRICE = require('../cloudfunctions/api/price.js'), LG = require('../cloudfunctions/api/lossgate.js');
    if (typeof LG.localOrders !== 'function') ok('f1.10', false, '局部 FIFO 函数不存在（修前）'); else {
    const all = BASE().concat([IN('A2', 'A2', ago(20), 30, 1200, { items: [{ spec: SPEC2, weight: 30, settled: true, costPrice: 1200 }] }), OUT('L', { date: ago(2) }),
      OUT('M', { date: ago(3), items: [{ spec: SPEC2, weight: 5, pieces: 2, salePrice: 1500, saleAmount: 7500 }], totalWeight: 5, totalSale: 7500 })]);
    const prices = PRICE.expandPrices([]);
    const fn = (i, o) => PRICE.lineCost(i, o.date, prices);
    const Rg = FIFO.fifoBuild(JSON.parse(JSON.stringify(all)), fn, { attribution: 'booking', asOf: TODAY });
    const loc = LG.localOrders(JSON.parse(JSON.stringify(all)), LG.specKeySet(OUT('L').items));
    const Rl = FIFO.fifoBuild(loc, fn, { attribution: 'booking', asOf: TODAY });
    const gg = LG.orderGross(Rg, 'CK-L'), gl = LG.orderGross(Rl, 'CK-L');
    ok('f1.10', gg && gl && gg.status === gl.status && gg.grossFen === gl.grossFen && gl.grossFen === 10 * 100 * 100, '局部 FIFO 与全库 FIFO 算同一单：账面盈亏一致（1100−1000）×10 吨＝1000 元＝100000 分 ' + JSON.stringify([gg && gg.grossFen, gl && gl.grossFen]));
    }
  }

  console.log('\n══ F2 问056：待核部分不再直接放行 ══');
  // 同日入库同日出库（SAME_DAY 待核），有价目表可估成本 3197
  seed([IN('A', 'A', TODAY, 40, 1000), OUT('L', { date: TODAY })], PRICES);
  r = await settle('o-s', 'L', 500);
  ok('f2.1', pending('L') && !od('L').lossPending.unavail, '同日待核（已配层成本 1000/吨）、卖 500：判亏，送领导确认（带账面亏数）');
  seed([IN('A', 'A', TODAY, 40, 1000), OUT('L', { date: TODAY })], PRICES);
  r = await settle('o-s', 'L', 4000);
  ok('f2.2', r.ok && settled('L'), '【反向】同日待核（已配层成本 1000/吨）、卖 4000：盈利，照常结算');
  seed([IN('A', 'A', TODAY, 40, 1000), OUT('L', { date: TODAY })], PRICES);
  r = await settle('o-s', 'L', 2000);
  ok('f2.2b', r.ok && settled('L'), '【反向】同日待核按已配层成本 1000/吨 算：卖 2000 盈利，不被价目表 3197 误拦');
  // 底货没有成本（UNPRICED）：只能靠价目表估
  const NOCOST = () => IN('A', 'A', ago(30), 40, 0, { items: [{ spec: SPEC, weight: 40 }] });
  seed([NOCOST(), OUT('L')], []);
  r = await settle('o-s', 'L', 4000);
  ok('f2.3', pending('L') && od('L').lossPending.unavail === true, '底货无成本、没有价目表可估：业务经理送领导确认（估不出不放行）');
  seed([NOCOST(), OUT('L')], PRICES);
  r = await settle('o-s', 'L', 2000);
  ok('f2.3b', pending('L') && !od('L').lossPending.unavail, '底货无成本、价目表估 3197、卖 2000：判亏，送领导确认');
  seed([NOCOST(), OUT('L')], PRICES);
  r = await settle('o-s', 'L', 4000);
  ok('f2.3c', r.ok && settled('L'), '【反向】底货无成本、价目表估 3197、卖 4000：盈利，照常结算');
  seed([NOCOST(), OUT('L')], []);
  await settle('o-s', 'L', 4000);
  r = await call('o-b', { action: 'confirmLossSettle', id: 'L' });
  ok('f2.4', r.ok && settled('L') && od('L').lossConfirm && od('L').lossConfirm.unavailable === true, '领导在队列放行「待核估不出」的单：不带账面盈亏也可，落已结算并写确认记');
  // 没有任何库存层
  seed([OUT('L')], PRICES);
  r = await settle('o-s', 'L', 500);
  ok('f2.5', pending('L'), '无库存层、价目表估成本 3197、卖 500：判亏，送领导确认');
  seed([OUT('L')], PRICES);
  r = await settle('o-s', 'L', 4000);
  ok('f2.6', r.ok && settled('L'), '【反向】无库存层、价目表估成本 3197、卖 4000：盈利，照常结算');
  seed([OUT('L')], []);
  r = await settle('o-s', 'L', 4000);
  ok('f2.7', pending('L') && od('L').lossPending.unavail === true, '无库存层、无价目表：送领导确认');
  // 两行单：一行有层，一行没层没价
  const TWO = (p2) => OUT('L', { items: [{ spec: SPEC, weight: 10, pieces: 2, salePrice: 1100, saleAmount: 11000 }, { spec: SPEC2, weight: 1, pieces: 1, salePrice: p2, saleAmount: p2 }], totalWeight: 11, totalSale: 11000 + p2 });
  seed(BASE().concat([TWO(100)]), []);
  r = await call('o-s', { action: 'settleSale', id: 'L', prices: [{ spec: SPEC, price: 1100 }, { spec: SPEC2, price: 100 }] });
  ok('f2.8', pending('L') && od('L').lossPending.unavail === true, '两行单：一行有层赚、一行无层无价目表：估不出，送领导确认（修前整单放行）');
  seed(BASE().concat([TWO(5000)]), PRICES);
  r = await call('o-s', { action: 'settleSale', id: 'L', prices: [{ spec: SPEC, price: 1100 }, { spec: SPEC2, price: 5000 }] });
  ok('f2.9', r.ok && settled('L'), '【反向】两行单：第二行价目表估 3197 、卖 5000 盈利，整单盈利，照常结算');
  seed(BASE().concat([TWO(100)]), PRICES);
  r = await call('o-s', { action: 'settleSale', id: 'L', prices: [{ spec: SPEC, price: 1100 }, { spec: SPEC2, price: 100 }] });
  ok('f2.10', pending('L'), '两行单：第二行价目表估 3197 、只卖 100，整单亏（1000 吨价差 + 估亏 3097），送领导确认');
  // 其它三条结算路径同口径：提货单、批量导入
  seed([IN('A', 'A', TODAY, 40, 1000), OUT('L', { date: TODAY })], PRICES);
  r = await call('o-s', { action: 'issueSaleBill', id: 'L', rows: [{ spec: SPEC, weight: 10, price: 500 }] });
  ok('f2.11', od('L').lossPending && od('L').saleSettleStatus !== 'settled', '开销售结算单（提货单）路径：同日待核判亏也送领导确认');
  seed([IN('A', 'A', TODAY, 40, 1000), OUT('L', { date: TODAY })], PRICES);
  r = await call('o-s', { action: 'settleSaleBatch', orders: [{ id: 'L', prices: [{ spec: SPEC, price: 500 }] }], settleNo: 'XS-X1', settleDate: TODAY });
  ok('f2.12', od('L').lossPending && od('L').saleSettleStatus !== 'settled', '批量导入路径：同日待核判亏也送领导确认');

  console.log('\n══ F3 问057：直发单建单过闸 ══');
  seed(BASE(), PRICES);
  r = await addDirect('o-s', 1000);
  let d = lastOrder();
  ok('f3.1', r.ok && r.data && r.data.lossPending === true && d && d.mode === 'direct' && d.lossPending && d.saleSettleStatus !== 'settled', '直发单业务经理按 1000 卖（估成本 3197）：落 lossPending，不落已结算，返回 lossPending');
  ok('f3.2', d && d.lossPending && d.lossPending.kind === 'direct' && /亏/.test(String(d.lossPending.text)), '待确认记 kind=direct，文案带「亏」');
  seed(BASE(), PRICES);
  r = await addDirect('o-s', 4000);
  d = lastOrder();
  ok('f3.3', r.ok && d && d.saleSettleStatus === 'settled' && d.saleSettleBy === 'direct' && !d.lossPending && !(r.data && r.data.lossPending), '【反向】直发单卖 4000 盈利：建单即已结算，saleSettleBy=direct，不误拦');
  seed(BASE(), []);
  r = await addDirect('o-s', 4000);
  d = lastOrder();
  ok('f3.4', r.ok && d && d.lossPending && d.lossPending.unavail === true && d.saleSettleStatus !== 'settled', '直发单无价目表估不出成本：业务经理单落 lossPending（算不出），不落已结算');
  // 领导确认后落直发结算
  seed(BASE(), PRICES);
  r = await addDirect('o-s', 1000);
  d = lastOrder();
  const fen = d.lossPending ? d.lossPending.bookFen : undefined;
  const rBad = await call('o-b', { action: 'confirmLossSettle', id: d._id });
  ok('f3.5', !rBad.ok && !settled(d._id), '领导不带账面盈亏点确认：被拒，单仍待确认');
  r = await call('o-b', { action: 'confirmLossSettle', id: d._id, confirmLossFen: fen });
  d = od(d._id);
  ok('f3.6', r.ok && d.saleSettleStatus === 'settled' && d.saleSettleBy === 'direct' && d.lossConfirm && !d.lossPending, '领导带账面盈亏确认：直发单落已结算（saleSettleBy=direct），写确认记，待确认清掉');
  // 领导退回
  seed(BASE(), PRICES);
  r = await addDirect('o-s', 1000);
  d = lastOrder();
  r = await call('o-b', { action: 'confirmLossSettle', id: d._id, back: true });
  d = od(d._id);
  ok('f3.7', !r.ok && /只能确认，不能退回/.test(String(r.msg || r.message || r.error || '')) && !!d.lossPending && d.saleSettleStatus !== 'settled', '问058-9 改口径：直发单已发货只能确认，领导退回被拒，待确认还在');
  // 算不出的直发单领导放行不带数
  seed(BASE(), []);
  r = await addDirect('o-s', 4000);
  d = lastOrder();
  r = await call('o-b', { action: 'confirmLossSettle', id: d._id });
  d = od(d._id);
  ok('f3.8', r.ok && d.saleSettleStatus === 'settled' && d.lossConfirm && d.lossConfirm.unavailable === true, '领导放行「算不出」的直发单：不带数也行，落已结算并写确认记');
  // 领导不走 addOrder（只有业务岗登记单据）
  seed(BASE(), PRICES);
  const n0 = S.orders.length;
  r = await addDirect('o-b', 4000);
  ok('f3.9', !r.ok && S.orders.length === n0, '领导建直发单被拒（只有业务岗可登记），库里没新单');
  // 非直发建单（提货单／出库）不被误改：出库单建单仍是未结算
  seed(BASE(), PRICES);
  r = await call('o-s', { action: 'addOrder', order: { mode: 'out', date: TODAY, party: '客户甲', truck: '晋A00001', items: [{ spec: SPEC, cat: '螺纹钢', weight: 10, pieces: 4, salePrice: 1000 }] } });
  d = lastOrder();
  ok('f3.11', r.ok && d && d.mode === 'out' && d.saleSettleStatus !== 'settled' && !d.lossPending, '出库单建单：照旧未结算、不进待确认（闸只在结算动作上）');

  console.log(bad ? '\nd2480 ❌ ' + bad + ' 项不过' : '\nd2480 ✅ 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
