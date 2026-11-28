// d309 · 2026-09-25 本机代码：审核 5ca 第 58g 条（E4）——settleSale、markSaleInvoice 取单以后先判归属；取单只把「不存在」当 null，超时不说成不存在
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const O = (id, x) => Object.assign({ _id: id, code: 'SJTH-' + id, mode: 'out', date: '2026-09-20', salesOpenid: 'o-s', salesManager: '人s', orgUnit: '电商分公司', voided: false, items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5 }], logs: [] }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('s', 'sales', { orgUnit: '电商分公司' }), U('s2', 'sales', { orgUnit: '电商分公司' })];
  S.orders = [O('OB'), O('OBV', { voided: true }), O('IN', { mode: 'in', salesOpenid: 'o-s' })];
  ['plans', 'requests', 'counters', 'oplogs', 'reqResults'].forEach(c => { S[c] = []; });
}
const call = async (who, ev) => { as(who); return api.main(ev); };
(async () => {
  console.log('\n【d309】58g 归属先判、只把不存在当 null');
  for (const [act, ex] of [['settleSale', { price: 3600 }], ['markSaleInvoice', { invoiced: true, no: 'FP-1' }]]) {
    seed();
    const r = {};
    for (const id of ['nope', 'OB', 'OBV', 'IN']) r[id] = (await call('o-s2', Object.assign({ action: act, id: id }, ex))).msg;
    ok(Object.values(r).every(m => m === '无权限或不存在'), '★ 58g-1 ' + act + '：别人名下的单（正常 / 作废 / 入库）和不存在的同一句（' + JSON.stringify(r) + '）');
  }
  seed(); S.__throwOn = { orders: 'database request timeout' };
  const t = await call('o-s', { action: 'markSaleInvoice', id: 'OB', invoiced: true, no: 'FP-1', reqId: 'r' + '1'.repeat(32) });
  S.__throwOn = null;
  ok(!t.ok && t.msg !== '无权限或不存在' && t.unknown, '★ 58g-2 读超时：不说成「无权限或不存在」，带编号回结果未明（' + t.msg + '）');
  // 2026-09-26 审核 5cj 58i：只在事务里超时（事务外的读照常）——另外三处取单也不能吞成「无权限或不存在」
  const sdb = require('wx-server-sdk').database(), ortx = sdb.runTransaction;
  const txOnly = function () { sdb.runTransaction = function (fn) { return ortx.call(this, async function (tx) { S.__throwOn = { orders: 'database request timeout', customer_stock_jobs: 'database request timeout' }; try { return await fn(tx); } finally { S.__throwOn = null; } }); }; };
  const txBack = function () { sdb.runTransaction = ortx; S.__throwOn = null; };
  seed(); S.users.push(U('b', 'boss', { orgUnit: '公司领导' }));
  Object.assign(S.orders[0], { saleSettleStatus: 'settled', items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5, quotePrice: 3500, salePrice: 3600 }] });
  txOnly(); const u1 = await call('o-b', { action: 'unsettleSale', id: 'OB', reqId: 'r' + '2'.repeat(32) }); txBack();
  ok(!u1.ok && u1.unknown && u1.msg !== '无权限或不存在' && S.orders[0].saleSettleStatus === 'settled', '★ 58i-1 撤销销售结算只在事务内超时：结果未明，不说成「无权限或不存在」（' + u1.msg + '）');
  seed(); S.users.push(U('k', 'keeper'));
  S.customer_stock_jobs = [{ _id: 'CS1', code: 'KC-1', direction: 'in', status: 'keeper_confirm', customerOpenid: 'o-g', companyKey: '甲', company: '甲', truck: '晋A12345', rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], actualRows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], logs: [] }];
  txOnly(); const c1 = await call('o-k', { action: 'confirmCustStock', id: 'CS1', reqId: 'r' + '3'.repeat(32) }); txBack();
  ok(!c1.ok && c1.unknown && c1.msg !== '无权限或不存在' && S.customer_stock_jobs[0].status === 'keeper_confirm', '★ 58i-2 库管确认客户存货只在事务内超时：结果未明，不说成「无权限或不存在」（' + c1.msg + '）');
  seed(); S.orders[0].wbRequired = false;
  txOnly(); const b1 = await call('o-s', { action: 'settleSaleBatch', orders: [{ id: 'OB', prices: [{ spec: 'Φ16×9000', price: 3600 }] }] }); txBack();
  const sk = JSON.stringify((b1.data && b1.data.skipped) || []);
  ok(sk !== '[]' && sk.indexOf('无权限或不存在') < 0 && S.orders[0].saleSettleStatus !== 'settled', '★ 58i-3 批量回填销售结算只在事务内超时：跳过原因不是「无权限或不存在」（' + (b1.msg || sk) + '）');

  console.log(bad ? '\n❌ d309 有 ' + bad + ' 处不对' : '\n✅ d309 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
