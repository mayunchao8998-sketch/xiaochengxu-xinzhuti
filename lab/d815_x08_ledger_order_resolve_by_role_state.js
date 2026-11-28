// X-08（台账逐动作路径之一）：order × 六岗 × 各统一状态，从哪进／返回哪／读失败。
// 不碰闻喜库：wenxi 列只记录，不在此演练断言。只读 resolveBiz；样本一律 FAKE_。
const assert = require('assert');
const fs = require('fs');
const { load, S, as } = require('./load');
const ST12 = require('../cloudfunctions/api/state12');
const ledger = require('./v14ledger');
const api = load('cloudfunctions/api/index.js');
const roles = ['boss', 'admin', 'keeper', 'purchase', 'sales', 'guest'];
const PARENT = { boss: '/pages/list/index', admin: '/pages/list/index', keeper: '/pages/planexport/index', purchase: '/pages/list/index', sales: '/pages/list/index' };
const NOPE = '无权限或不存在';
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function seed(doc) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwNth = null; S.__throwOn = null;
  S.users = [...roles, 'wenxi'].map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, role, status: 'active', phoneVerified: true,
    company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '', orgUnit: role === 'boss' ? '公司领导' : '贸易分公司' }));
  S.orders = doc ? [doc] : []; S.reqResults = []; S.oplogs = []; S.counters = []; S.requests = []; S.plans = [];
}
const base = { _id: 'FAKE_ORDER', _openid: 'FAKE_sales', salesOpenid: 'FAKE_sales', customerOpenid: 'FAKE_guest', companyKey: 'FAKE_COMPANY',
  customerName: 'FAKE_COMPANY', orgUnit: '贸易分公司', date: '2026-10-01', items: [], trucks: [], logs: [], rev: 1 };
const variants = [
  ['keeper_export', { mode: 'out' }],
  ['wenxi_pending', { mode: 'out', exported: true }],
  ['keeper_confirm', { mode: 'out', exported: true, wxStatus: 'kconfirm' }],
  ['settle_pending', { mode: 'out', exported: true, wbConfirmed: true }],
  ['purchase_settle', { mode: 'in' }],
  ['completed', { mode: 'in', settleStatus: 'settled' }],
  ['canceled', { mode: 'out', voided: true }],
  ['exception', { mode: 'out', exception: true }]
];
const call = (id, body) => api.main(Object.assign({ action: 'resolveBiz', bizType: 'order', bizId: id }, body || {}));
(async () => {
  const text = ledger.render();
  for (const [state, extra] of variants) {
    const doc = Object.assign({}, base, extra);
    ok(ST12.of('order', doc).code === state, '样本确实落在统一状态 ' + state);
    for (const r of roles) {
      seed(doc); as('FAKE_' + r);
      const got = await call('FAKE_ORDER'), abs = await call('FAKE_ABSENT');
      const d = got.data;
      assert(got.ok && d, r + '×' + state + ' 回包形状');
      const sees = r === 'guest' ? false : r === 'purchase' ? doc.mode === 'in' && !doc.voided : true;
      ok(d.ok === sees, r + ' × ' + state + (sees ? ' 可核权' : ' 同一句拒绝'));
      ok(Object.keys(d).sort().join(',') === 'currentId,ok,parent,reason', r + ' × ' + state + ' 只回四键');
      if (sees) ok(d.parent === PARENT[r] && d.currentId === 'FAKE_ORDER', r + ' × ' + state + ' 返回父页 ' + PARENT[r]);
      else ok(d.reason === NOPE && JSON.stringify(got) === JSON.stringify(abs), r + ' × ' + state + ' 与不存在逐字同回包');
      const row = text.split('\n').find(l => l.indexOf('| order | ' + r + ' | ' + state + ' |') === 0);
      const want = PARENT[r] || '未登记父页，必须单独验';
      ok(!!row && (r === 'guest' ? true : row.indexOf(want + '／通知→核权') > 0 && row.indexOf('返回 ' + want) > 0), r + ' × ' + state + ' 台账格与服务端父页一致');
    }
  }
  // 读失败：能走到读单的岗位一律「暂时办不了」，不冒充无权／不存在
  for (const r of ['boss', 'admin', 'keeper', 'sales']) {
    seed(Object.assign({}, base, { mode: 'out', exported: true })); as('FAKE_' + r);
    S.__throwNth = { col: 'orders', doc: true, when: w => w._id === 'FAKE_ORDER' };
    const x = await call('FAKE_ORDER');
    ok(!x.ok && x.msg === '暂时办不了，请稍后再试', r + ' 读单失败＝可重试提示，不冒充无权');
  }
  seed(Object.assign({}, base, { mode: 'out' })); as('FAKE_boss');
  const before = JSON.stringify(S.orders), okr = await call('FAKE_ORDER');
  ok(okr.data.ok && JSON.stringify(S.orders) === before, '核权只读，不补写单据状态');
  if (bad) { console.log('❌ d815 有 ' + bad + ' 项失败'); process.exit(1); }
  console.log('✅ d815 全部通过');
})().catch(e => { console.error(e); process.exit(1); });
