// 发给库房的两张正式文书，按接力链收口（2026-08-31 用户指出：业务经理视角下还看得见）。
// 提货申请单是库管导了发库房的；到货通知单是入库那一头的。
// 业务经理自己导一张发出去，库管那一环就被绕过去了。
//
// 同时守住反面：**流水表 / 库存台账 / 结算对账表不收**——里面有采购成本，
// 但用户 2026-08-31 明确「能看」，业务经理知道成本才好报价。
// 这条要有断言钉着，免得下次谁"顺手也收紧一下"。
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const XLSX = require('xlsx-js-style');
const realWrite = XLSX.write;
XLSX.write = function (wb, o) { return realWrite.call(XLSX, wb, o); };
const { load } = require('./load');
const exFn = load('cloudfunctions/export/index.js');

['users', 'orders', 'plans', 'prices', 'requests', 'counters'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };

const ROLES = ['keeper', 'purchase', 'sales', 'boss', 'admin'];
ROLES.forEach(r => S.users.push({ _id: 'u-' + r, _openid: 'o-' + r, name: r, role: r, status: 'active' }));
S.orders.push({ _id: 'A', mode: 'out', voided: false, date: '2026-08-30', code: 'SJTH-202608-001',
  party: '超跃', totalWeight: 33, saleSettleStatus: 'settled',
  items: [{ spec: 'Φ12×9000', weight: 33, pieces: 13, salePrice: 3160, truck: '晋M95868' }] });
S.orders.push({ _id: 'B', mode: 'in', voided: false, date: '2026-08-30', code: 'RK-001',
  party: '山西建龙', totalWeight: 36.442,
  items: [{ spec: 'Φ14×9000', weight: 36.442, pieces: 14 }] });

const as = r => sdk.__setOpenid('o-' + r);
const run = async (r, type) => { as(r); return await exFn.main({ type: type, start: '2026-08-01', end: '2026-08-31' }); };

(async () => {
  console.log('\n【d29】导出文书的岗位归属');

  console.log('\n══ ① 提货申请单：只有库管（领导/运维顶班）══');
  for (const r of ROLES) {
    const want = ['keeper', 'boss', 'admin'].indexOf(r) >= 0;
    const res = await run(r, 'pickup');
    ok(!!res.ok === want, r.padEnd(9) + (want ? '能导' : '被拒') + '　' + (res.ok ? 'ok' : res.msg));
  }

  console.log('\n══ ② 到货通知单：入库那一头 ══');
  for (const r of ROLES) {
    const want = ['purchase', 'keeper', 'boss', 'admin'].indexOf(r) >= 0;
    const res = await run(r, 'arrival');
    ok(!!res.ok === want, r.padEnd(9) + (want ? '能导' : '被拒') + '　' + (res.ok ? 'ok' : res.msg));
  }

  console.log('\n══ ③ 内部对账表不收：业务经理照样能看采购成本（2026-08-31 用户定）══');
  for (const t of ['flow', 'ledger']) {
    const res = await run('sales', t);
    ok(!!res.ok, '业务经理能导 ' + t + '　' + (res.ok ? 'ok' : res.msg));
  }
  // 2026-10-17 审核：X5（22d829ea，10-16 导出 D 组）对账表导出只放物采、运维、总公司领导，业务经理改为拒
  { const res = await run('sales', 'settle'); ok(res.ok === false && /无权限/.test(res.msg || ''), '业务经理导 settle 被拒（X5）　' + (res.ok ? 'ok' : res.msg)); }

  console.log('\n══ ④ 客户一张都不给 ══');
  S.users.push({ _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active' });
  for (const t of ['pickup', 'arrival', 'flow', 'ledger']) {
    const res = await run('g', t);
    ok(res.ok === false, '客户导 ' + t + ' 被拒：' + res.msg);
  }

  console.log(bad ? '\nd29 不通过：' + bad + ' 项' : '\n✅ d29 全过');
  process.exit(bad ? 1 : 0);
})();
