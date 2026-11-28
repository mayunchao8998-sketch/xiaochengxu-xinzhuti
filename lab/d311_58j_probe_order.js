// d311 · 2026-09-26 本机代码：审核 5cl 第 58j 条——还能凭回话试出单在不在、作没作废的四处
// ① carMedia 取单后先判归属；② markSaleInvoiceBatch 读超时不当跳过；③ 被移除 / 未启用账号带单号先回「账号未启用」；④ 物采导物流轨迹、applyRequest 先判能不能碰再判作废
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ex = load('cloudfunctions/export/index.js');
S.__env = 'cloud-test';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const Y = '运城分公司', KB = '乙家客户有限公司';
const O = (id, x) => Object.assign({ _id: id, code: 'X-' + id, date: '2026-09-25', mode: 'out', truck: '晋A1', voided: false, salesOpenid: 'o-sB', salesManager: '人sB', orgUnit: Y, rev: 3,
  items: [{ spec: 'Φ16×9000', weight: 10, pieces: 5, salePrice: 3600 }], logs: [], carMedia: { '晋A1': { tracks: ['t.jpg'] } } }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('sA', 'sales', { orgUnit: '晋中分公司' }), U('sB', 'sales', { orgUnit: Y }), U('pu', 'purchase'), U('k', 'keeper'),
    U('sR', 'sales', { orgUnit: Y, status: 'removed' }), U('gR', 'guest', { company: KB, companyKey: KB, companyRole: 'staff', status: 'removed' })];
  S.orders = [O('oN', { totalSale: 100 }), O('oV', { voided: true }), O('oI', { mode: 'in', salesOpenid: '', orgUnit: '' }), O('oVI', { mode: 'in', salesOpenid: '', orgUnit: '', voided: true })];
  S.plans = [{ _id: 'pA', schemeCode: 'JH-1', status: 'approved', salesOpenid: 'o-sR', _openid: 'o-gR', companyKey: KB, orgUnit: Y, rows: [], logs: [] }];
  S.customer_stock_jobs = [{ _id: 'cP', code: 'CS-1', status: 'pending', _openid: 'o-gR', companyKey: KB, rows: [], logs: [] }];
  ['requests', 'counters', 'oplogs', 'reqResults', 'switches', 'exportLogs'].forEach(c => { S[c] = []; });
}
const call = async (who, ev) => { as(who); return api.main(ev); };
const same = m => Object.values(m).every(x => x === '无权限或不存在');
(async () => {
  console.log('\n【d311】58j 凭回话试单号');

  const m1 = {};
  for (const id of ['nope', 'oN', 'oV', 'oI']) { seed(); m1[id] = (await call('o-sA', { action: 'carMedia', id, op: 'set', field: 'head', files: ['a.jpg'] })).msg; }
  ok(same(m1), '★ 58j-① 业务经理传别人的车辆照片：不存在 / 别人的 / 作废 / 入库同一句（' + JSON.stringify(m1) + '）');
  const m1b = {};
  for (const id of ['nope', 'oN', 'oV']) { seed(); m1b[id] = (await call('o-pu', { action: 'carMedia', id, op: 'set', field: 'head', files: ['a.jpg'] })).msg; }
  ok(same(m1b), '★ 58j-①b 物采碰出库单的车辆照片：和不存在同一句（' + JSON.stringify(m1b) + '）');
  seed(); const own = await call('o-sB', { action: 'carMedia', id: 'oN', truck: '晋A1', op: 'set', field: 'head', files: ['cloud://cloud-test.bucket/carphoto/head.jpg'] });
  seed(); const ownV = await call('o-sB', { action: 'carMedia', id: 'oV', op: 'set', field: 'head', files: ['a.jpg'] });
  ok(own.ok && ownV.msg === '该单据已作废', '58j-①c 本人名下的照常能传，作废的照常说作废（' + (own.msg || 'ok') + ' / ' + ownV.msg + '）');

  seed(); S.__throwOn = { orders: 'database request timeout' };
  const K = 'r' + '5'.repeat(32);
  const t1 = await call('o-sB', { action: 'markSaleInvoiceBatch', ids: ['oN'], no: 'FP-1', amount: 100, reqId: K });
  S.__throwOn = null;
  const t2 = await call('o-sB', { action: 'markSaleInvoiceBatch', ids: ['oN'], no: 'FP-1', amount: 100, reqId: K });
  const rec = S.reqResults.find(x => x._id === K) || {};
  ok(!t1.ok && t1.unknown && rec.code !== 'ok' && !t2.ok && t2.unknown, '★ 58j-② 批量标销项发票读超时：结果未明，不按「跳过」记办成、同编号重交不回 again（' + t1.msg + ' / ' + rec.code + '）');
  seed(); const t3 = await call('o-sB', { action: 'markSaleInvoiceBatch', ids: ['nope', 'oN'], no: 'FP-1', amount: 100 });
  ok(t3.ok && t3.data.n === 1 && t3.data.skipped === 1, '58j-②b 不存在的照旧跳过、别的照常标上');

  const miss = [];
  for (const who of ['o-sR', 'o-gR']) {
    for (const [a, id] of [['cancelMyPlan', 'pA'], ['issuePickup', 'pA'], ['cancelCustStock', 'cP'], ['qOrderDoc', 'oN'], ['settleSale', 'oN']]) {
      for (const x of ['nope', id]) { seed(); const r = await call(who, { action: a, id: x, reason: '撤' }); if (r.msg !== '账号未启用') miss.push(who + ' ' + a + ' ' + x + '：' + r.msg); }
    }
  }
  ok(!miss.length, '★ 58j-③ 被移除的业务经理 / 客户带单号：不管单在不在一律「账号未启用」' + (miss.length ? '｜' + miss.join('｜') : ''));

  const m4 = {};
  for (const id of ['nope', 'oN', 'oV']) { seed(); as('o-pu'); const r = await ex.main({ type: 'tracks', orderId: id }); m4[id] = r.msg; }
  ok(same(m4), '★ 58j-④ 物采导出库单的物流轨迹：和不存在同一句（' + JSON.stringify(m4) + '）');
  seed(); as('o-pu'); const r4 = await ex.main({ type: 'tracks', orderId: 'oVI' });
  ok(r4.msg === '该单据已作废', '58j-④b 物采自己的入库单作废了照常说作废（' + r4.msg + '）');
  const m5 = {};
  for (const id of ['nope', 'oN', 'oV']) { seed(); m5[id] = (await call('o-pu', { action: 'applyRequest', orderId: id, type: 'void', reason: '测试原因' })).msg; }
  ok(same(m5), '★ 58j-④c 物采对出库单提申请：不存在 / 正常 / 作废同一句（' + JSON.stringify(m5) + '）');

  console.log(bad ? '\n❌ d311 有 ' + bad + ' 处不对' : '\n✅ d311 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
