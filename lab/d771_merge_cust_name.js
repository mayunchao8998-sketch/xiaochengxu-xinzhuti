// d771 · 乙档②a 客户名合并（docs/自主修改能力盘点-20260918.md「客户名合并」）
// 只给运维；先预览；只改出库 / 直发单 party、内部录的计划 customerName；跳过已作废 / 封账 / 已结算 / 已开票的单、客户自己提的计划、终态计划；
// 原名是注册过的客户公司名整件拒；companyKey、金额不动；单上留 nameMerges、logs，审计一条带改前改后
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const OLD = 'FAKE_甲钢材', NEW = 'FAKE_甲钢材有限公司', CO = 'FAKE_乙建设';
const INT = { internal: true };

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = [];
  S.users = [
    { _id: 'a', _openid: 'o-FAKEadmin', name: 'FAKE_运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '' },
    { _id: 'b', _openid: 'o-FAKEboss', name: 'FAKE_领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 's', _openid: 'o-FAKEsales', name: 'FAKE_业务', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'g', _openid: 'o-FAKEguest', name: 'FAKE_客户', role: 'guest', status: 'active', phoneVerified: true, company: CO, companyKey: CO.toLowerCase() }
  ];
  S.orders = [
    { _id: 'O1', code: 'CK-FAKE-1', mode: 'out', party: OLD, totalAmount: 31000, rev: 2, companyKey: INT },
    { _id: 'O2', code: 'ZF-FAKE-2', mode: 'direct', party: OLD, totalAmount: 5000 },
    { _id: 'O3', code: 'CK-FAKE-3', mode: 'out', party: OLD, voided: true },
    { _id: 'O4', code: 'CK-FAKE-4', mode: 'out', party: OLD, saleSettleStatus: 'settled' },
    { _id: 'O5', code: 'CK-FAKE-5', mode: 'out', party: OLD, saleInvoiceStatus: 'invoiced' },
    { _id: 'O6', code: 'CK-FAKE-6', mode: 'out', party: OLD, items: [{ settled: true }] },
    { _id: 'O7', code: 'RK-FAKE-7', mode: 'in', party: OLD },
    { _id: 'O8', code: 'CK-FAKE-8', mode: 'out', party: 'FAKE_别家' }
  ];
  S.plans = [
    { _id: 'P1', schemeCode: 'JH-FAKE-1', status: 'approved', customerName: OLD, companyKey: INT, orderId: 'O1', rev: 3 },
    { _id: 'P2', schemeCode: 'JH-FAKE-2', status: 'pending', customerName: OLD, byRole: 'sales' },
    { _id: 'P3', schemeCode: 'JH-FAKE-3', status: 'pending', customerName: OLD, companyKey: 'fake_某客户', byRole: 'guest' },
    { _id: 'P4', schemeCode: 'JH-FAKE-4', status: 'canceled', customerName: OLD, companyKey: INT },
    { _id: 'P5', schemeCode: 'JH-FAKE-5', status: 'approved', customerName: OLD, companyKey: INT, orderId: 'O4' }
  ];
  S.requests = []; S.counters = []; S.oplogs = []; S.prices = []; S.reqResults = []; S.custStockJobs = [];
}
const O = id => S.orders.find(o => o._id === id), P = id => S.plans.find(p => p._id === id);

(async function () {
  console.log('\n【d771】乙档②a 客户名合并');
  seed();
  let r;
  console.log('\n① 只给运维');
  for (const w of ['o-FAKEboss', 'o-FAKEsales', 'o-FAKEguest']) {
    r = await call(w, { action: 'qMergeCustName', from: OLD, to: NEW });
    ok(!r.ok, w + ' 预览被拒：' + r.msg);
    r = await call(w, { action: 'mergeCustName', from: OLD, to: NEW, reason: '演练' });
    ok(!r.ok && O('O1').party === OLD, w + ' 合并被拒、单不动：' + r.msg);
  }

  console.log('\n② 参数');
  r = await call('o-FAKEadmin', { action: 'mergeCustName', from: OLD, to: OLD, reason: '演练' });
  ok(!r.ok, '同名拒：' + r.msg);
  r = await call('o-FAKEadmin', { action: 'mergeCustName', from: OLD, to: '', reason: '演练' });
  ok(!r.ok, '缺新名拒：' + r.msg);
  r = await call('o-FAKEadmin', { action: 'mergeCustName', from: OLD, to: NEW, reason: '' });
  ok(!r.ok && O('O1').party === OLD, '不写原因拒：' + r.msg);

  console.log('\n③ 预览');
  r = await call('o-FAKEadmin', { action: 'qMergeCustName', from: OLD, to: NEW });
  ok(r.ok && JSON.stringify(r.data.orders) === '["CK-FAKE-1","ZF-FAKE-2"]', '要改的单：' + JSON.stringify(r.ok && r.data.orders));
  ok(r.ok && JSON.stringify(r.data.plans) === '["JH-FAKE-1","JH-FAKE-2"]', '要改的计划：' + JSON.stringify(r.ok && r.data.plans));
  const sk = r.ok ? r.data.skipped.map(x => x.code + ':' + x.why).sort().join(',') : '';
  ok(/CK-FAKE-3:已作废/.test(sk) && /CK-FAKE-4:(已封账|已销售结算)/.test(sk) && /CK-FAKE-5:已开销项票/.test(sk) && /CK-FAKE-6:已封账/.test(sk) && /JH-FAKE-3:客户自己提的/.test(sk) && /JH-FAKE-4:已作废/.test(sk) && /JH-FAKE-5:关联单不改/.test(sk), '跳过清单：' + sk);
  ok(!/RK-FAKE-7|CK-FAKE-8/.test(JSON.stringify(r.data)), '入库单、别家名的单不在里面');
  ok(!JSON.stringify(r.data).includes('o-FAKE'), '回包里没有 openid');
  ok(O('O1').party === OLD, '预览不写');

  console.log('\n④ 合并');
  r = await call('o-FAKEadmin', { action: 'mergeCustName', from: OLD, to: NEW, reason: '同一家客户两种写法' });
  ok(r.ok && r.data.orders === 2 && r.data.plans === 2 && r.data.skipped === 7, '改了 2 单 2 计划、跳过 7：' + JSON.stringify(r.ok ? r.data : r.msg));
  ok(O('O1').party === NEW && O('O2').party === NEW, '两张单 party 改成新名');
  ok(['O3', 'O4', 'O5', 'O6', 'O7'].every(id => O(id).party === OLD) && O('O8').party === 'FAKE_别家', '跳过的单、入库单、别家原样');
  ok(P('P1').customerName === NEW && P('P2').customerName === NEW && ['P3', 'P4', 'P5'].every(id => P(id).customerName === OLD), '计划只改内部录的两张');
  ok(O('O1').totalAmount === 31000 && O('O1').companyKey === INT && P('P3').companyKey === 'fake_某客户', '金额、companyKey 不动');
  ok(O('O1').rev === 3 && (O('O1').nameMerges || []).length === 1 && O('O1').nameMerges[0].from === OLD && (O('O1').logs || []).some(l => l.act === '客户名合并'), '单上留 nameMerges、logs，rev +1');
  const au = S.oplogs.filter(x => x.action === 'mergeCustName' && x.result === 'ok');
  ok(au.length === 1 && au[0].before && au[0].before.orders.length === 2 && au[0].after.name === NEW, '审计一条带改前改后：' + au.length);
  r = await call('o-FAKEadmin', { action: 'mergeCustName', from: OLD, to: NEW, reason: '再来一次' });
  ok(r.ok && r.data.orders === 0 && r.data.plans === 0, '再合并一次没有可改的（幂等）');

  console.log('\n⑤ 原名是注册过的客户公司名 → 整件拒');
  S.orders.push({ _id: 'O9', code: 'CK-FAKE-9', mode: 'out', party: CO });
  r = await call('o-FAKEadmin', { action: 'mergeCustName', from: CO, to: NEW, reason: '演练' });
  ok(!r.ok && O('O9').party === CO && /注册/.test(r.msg), '拒：' + r.msg);
  r = await call('o-FAKEadmin', { action: 'qMergeCustName', from: CO, to: NEW });
  ok(!r.ok, '预览也拒');

  console.log('\n【d771】' + (bad ? '❌ ' + bad + ' 条不过' : '✅ 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
