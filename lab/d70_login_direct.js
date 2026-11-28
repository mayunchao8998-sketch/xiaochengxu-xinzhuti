// 演练七十 · 2026-09-17 上线前补测：退出/重新登录（服务端闸门）+ 直发单全流程
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const exp = load('cloudfunctions/export/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (o, ev) => { as(o); return await api.main(ev); };
const user = o => S.users.find(u => u._openid === o);

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'g', _openid: 'o-g', name: '立昂采购', role: 'guest', status: 'active', company: '山西立昂钢铁有限公司' },
    { _id: 's', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active' },
    { _id: 'b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', orgUnit: '公司领导' },
    { _id: 'w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active' },
    { _id: 'p', _openid: 'o-p', name: '李物采', role: 'purchase', status: 'active', orgUnit: '贸易分公司' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false,
    items: [{ spec: 'Φ14×9000', pieces: 10, weight: 26.03 }], totalWeight: 26.03, logs: [] }];
  S.prices = [{ _id: 'p1', date: '2026-08-10', spread: 103, items: [{ diameter: 25, category: '螺纹钢', mill: 3200 }, { diameter: 14, category: '螺纹钢', mill: 3200 }] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.exportLogs = [];
}

(async () => {
  console.log('\n【d70】退出登录 + 直发单');
  seed();

  console.log('\n══ ① 退出登录：服务端闸门 ══');
  // 2026-09-23 返修 B5（用户定）：闻喜库不受「退出登录」影响——不在这一轮，另起 ①b
  for (const o of ['o-s', 'o-g', 'o-b']) {
    let r = await call(o, { action: 'logout' });
    ok(r.ok && user(o).loggedOut === true, user(o).role + ' 退出，账号记上「已退出」');
    r = await call(o, { action: 'me' });
    ok(r.ok && r.data.user.loggedOut === true, '  查身份照常返回，并带着「已退出」');
    const probe = { sales: 'qFlow', guest: 'qGuestStock', wenxi: 'qWenxiTasks', boss: 'qOrders' }[user(o).role];
    r = await call(o, { action: probe, start: '2026-08-01', end: '2026-09-30', page: 0 });
    ok(!r.ok && /已退出登录/.test(r.msg), '  退出后取数被拒：' + r.msg);
    r = await call(o, { action: 'submitPlan', rows: [] });
    ok(!r.ok && /已退出登录/.test(r.msg), '  退出后写操作被拒');
    r = await call(o, { action: 'register', name: 'x', role: 'keeper' });
    ok(r.ok && r.data.already, '  退出后点注册不会新建账号，返回原账号');
    as(o); r = await exp.main({ type: 'flow', start: '2026-08-01', end: '2026-09-30' });
    ok(!r.ok, '  退出后导出被拒：' + r.msg);
    r = await call(o, { action: 'login' });
    ok(r.ok && user(o).loggedOut === false && r.data.user.loggedOut === false, '  重新登录');
    r = await call(o, { action: probe, start: '2026-08-01', end: '2026-09-30', page: 0 });
    ok(r.ok, '  登录后取数恢复');
  }
  console.log('\n══ ①b 闻喜库：退出不记标记，库里残留的退出标记也不认（B5）══');
  {
    let r = await call('o-w', { action: 'logout' });
    ok(r.ok && user('o-w').loggedOut !== true, '闻喜库点退出：服务端不记「已退出」');
    user('o-w').loggedOut = true;   // 模拟线上 09-20 残留的那一笔
    r = await call('o-w', { action: 'me' });
    ok(r.ok && r.data.user.loggedOut === false, '  库里残留 loggedOut:true，查身份照样给「没退出」');
    r = await call('o-w', { action: 'qWenxiTasks' });
    ok(r.ok, '  提货任务照常取数' + (r.ok ? '' : '：' + r.msg));
    user('o-w').loggedOut = false;
  }
  user('o-k').status = 'retired';
  let r = await call('o-k', { action: 'login' });
  ok(!r.ok, '已停用的账号不能登录：' + r.msg);
  user('o-k').status = 'active';
  r = await call('o-nobody', { action: 'login' });
  ok(!r.ok && /尚未注册/.test(r.msg), '没注册的人不能登录');

  console.log('\n══ ② 直发单：提交 → 批准 → 开结算 ══');
  const stock0 = JSON.stringify((await call('o-k', { action: 'qLedger', start: '2026-08-01', end: '2026-09-30' })).data);
  r = await call('o-s', { action: 'submitPlan', mode: 'direct', salesManager: '杨晓锋', customerName: '中铁十二局',
    projectName: '闻喜二标', address: '山西省运城市闻喜县', channel: 'external',
    rows: [{ cat: '螺纹钢', spec: 'Φ25×9000', pieces: 20, weight: 51.28, quotePrice: 3300 }] });
  ok(r.ok && r.data.status === 'pending', '直发不过库存闸（库里没有 Φ25 也能提）' + (r.ok ? '' : '：' + r.msg));
  const pid = r.data && r.data.id;
  r = await call('o-b', { action: 'reviewPlan', id: pid, pass: true });
  ok(r.ok, '领导批准' + (r.ok ? '' : '：' + r.msg));
  const oid = r.data && (r.data.orderId || (r.data.orderIds || [])[0]);
  const o = S.orders.find(x => x._id === oid);
  ok(o && o.mode === 'direct', '建出直发单 ' + (o && o.code));
  ok(o && o.party === '中铁十二局' && o.salesOpenid === 'o-s', '客户、归属业务经理正确');
  const stock1 = JSON.stringify((await call('o-k', { action: 'qLedger', start: '2026-08-01', end: '2026-09-30' })).data);
  ok(stock0 === stock1, '直发不动库存台账');
  r = await call('o-w', { action: 'qWenxiTasks' });
  ok(r.ok && !r.data.some(t => t._id === oid), '直发不进闻喜库提货任务（货不经承岳库）');
  r = await call('o-s', { action: 'issueSaleBill', id: oid, rows: [{ spec: 'Φ25×9000', weight: 51.28, price: 3300 }] });
  ok(r.ok, '直发单不用等库房盖章单，业务经理直接开结算' + (r.ok ? '' : '：' + r.msg));
  ok(S.orders.find(x => x._id === oid).saleSettleStatus === 'settled', '已结算');
  as('o-s'); r = await exp.main({ type: 'jtoutbill', orderId: oid });
  ok(r.ok, '直发单能导出库单（建投格式）' + (r.ok ? '' : '：' + r.msg));
  as('o-k'); r = await exp.main({ type: 'outbill', orderId: oid });
  ok(!r.ok, '直发单没有提货申请单：' + r.msg);
  const P = require('./mpreq').u('utils/price.js');
  const used = P.fundUsed(S.orders, P.expandPrices(S.prices));
  ok(Math.abs(used - (26.03 * 3097 + 51.28 * 3097)) < 1, '预付额度「已用」含直发采购额（' + used.toFixed(2) + '）');
  r = await call('o-s', { action: 'markSaleInvoice', id: oid, no: 'FP-D1' });
  ok(r.ok, '直发单标销项票');

  console.log(bad === 0 ? '\n✅ d70 全部通过' : ('\n❌ d70 有 ' + bad + ' 处不对'));
  process.exit(bad === 0 ? 0 : 1);
})().catch(e => { console.error(e); process.exit(2); });
