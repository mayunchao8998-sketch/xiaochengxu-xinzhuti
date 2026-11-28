// d169 · 待办 4.1 待办单一来源（2026-09-23）：待办 = 当前处理人是我的业务，所有红点同一个数。
// 逐个状态加一张单：只有 state12 说的那个处理岗位红点 +1，别的岗位不动；页签条 / 我的页都取 qTodo 这一份。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
// 2026-09-28 V4 0929 发布前（第十二轮；Codex）：时钟拨死在北京 2026-09-15 中午——原来赶上月末最后 3 天，加第一张出库单库管、领导也各 +1（装订提醒），逐岗位断言就红
const { setClock } = require('./fixclock');
setClock('2026-09-15T04:00:00Z');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ST = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'state12.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const WHO = { boss: 'o-b', keeper: 'o-k', sales: 'o-s', purchase: 'o-p', wenxi: 'o-w' };
// 闻喜库的待办来源是提货任务（待传 / 要复核），同页签条（它没有 qTodo 权限，账号只管提货任务）
const totals = async () => { const t = {}; for (const r of Object.keys(WHO)) {
  if (r === 'wenxi') { const x = await call(WHO[r], { action: 'qWenxiTasks' }); t[r] = x.ok ? x.data.filter(k => k.wxStatus === 'pending' || k.wxStatus === 'recheck').length : ('ERR ' + x.msg); continue; }
  const x = await call(WHO[r], { action: 'qTodo' }); t[r] = x.ok ? x.data.total : ('ERR ' + x.msg); } return t; };

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-p', _openid: 'o-p', name: '物采甲', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.orders = []; S.plans = []; S.requests = []; S.oplogs = []; S.customer_stock_jobs = [];
  console.log('\n【d169】待办单一来源');
  const today = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const out = (id, extra) => Object.assign({ _id: id, code: 'SJTH-' + id, mode: 'out', date: today, truck: '晋LA0446', party: '山西立昂钢铁有限公司', orgUnit: '电商分公司',
    salesOpenid: 'o-s', salesManager: '杨晓锋', voided: false, wbRequired: true, saleSettleStatus: 'none', saleInvoiceStatus: 'none',
    items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9, salePrice: 3200, truck: '晋LA0446' }], logs: [], createTime: new Date() }, extra);
  const plan = (id, st, extra) => Object.assign({ _id: id, _openid: 'o-g', status: st, schemeCode: 'JH-' + id, customerName: '山西立昂钢铁有限公司', orgUnit: '电商分公司',
    salesOpenid: 'o-s', rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }], totalWeight: 23.427, createTime: new Date(), logs: [] }, extra || {});
  const CASES = [
    ['计划 待业务经理确认', 'plan', () => S.plans.push(plan('p1', 'customer_submitted', { salesOpenid: '' }))],
    ['计划 待审批', 'plan', () => S.plans.push(plan('p2', 'pending'))],
    ['计划 已批待库管导出', 'plan', () => S.plans.push(plan('p3', 'approved', { exported: false }))],
    ['出库单 待闻喜库核实', 'order', () => S.orders.push(out('o1', { exported: true, wxStatus: 'pending' }))],
    ['出库单 待库管确认', 'order', () => S.orders.push(out('o2', { exported: true, wxStatus: 'kconfirm', warehouseBills: [{ truck: '晋LA0446', files: ['f'], at: new Date(), rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427 }] }] }))],
    ['出库单 待销售结算', 'order', () => S.orders.push(out('o3', { exported: true, wxStatus: 'done', wbConfirmed: true }))]
  ];
  for (const [name, kind, add] of CASES) {
    const before = await totals();
    add();
    const doc = kind === 'plan' ? S.plans[S.plans.length - 1] : S.orders[S.orders.length - 1];
    // 处理人取服务端给的统一状态（stateView，同详情页状态行）
    const role = kind === 'order' ? (await call('o-b', { action: 'qOrderDoc', id: doc._id })).data.order.st.role : ST.of(kind, doc).role;
    const after = await totals();
    
    const moved = Object.keys(WHO).filter(r => after[r] !== before[r]);
    ok(moved.length === 1 && moved[0] === role && after[role] === before[role] + 1,
      name + '：处理人 ' + role + ' 红点 +1，别人不动（变了的：' + (moved.map(r => r + ' ' + before[r] + '→' + after[r]).join('，') || '无') + '）');
  }

  console.log('\n放行过的直接轮到业务经理（状态行、待办、按钮同一口径）');
  {
    const before = await totals();
    S.orders.push(out('o4', { exported: true, wxStatus: 'pending', wbRequired: false, wbWaived: true }));
    const st4 = (await call('o-b', { action: 'qOrderDoc', id: 'o4' })).data.order.st;
    const after = await totals();
    ok(st4.code === 'settle_pending' && st4.role === 'sales', '放行过：统一状态「待销售结算」、等业务经理');
    ok(after.sales === before.sales + 1 && after.keeper === before.keeper, '业务经理红点 +1，库管不动');
    // 审核定：只豁免了盖章单、照片还没传的，照旧留在闻喜库「待传」（它还得传照片）
    ok(after.wenxi === before.wenxi + 1, '放行过、照片还没传：闻喜库「待传」里照旧有它（红点 ' + before.wenxi + '→' + after.wenxi + '）');
    const b2 = await totals();
    S.orders.push(out('o5', { exported: true, wxStatus: 'pending', wbRequired: false, wbWaived: true,
      wenxiBills: [{ truck: '晋LA0446', head: ['h'], tail: ['t'], rows: [{ spec: 'Φ14×9000', pieces: 9 }], by: '承岳库房', at: new Date() }] }));
    const a2 = await totals();
    const t5 = (await call('o-w', { action: 'qWenxiTasks' })).data.find(x => x._id === 'o5');
    ok(a2.wenxi === b2.wenxi && t5 && t5.wxStatus === 'done', '放行过、车头车尾照片和件数都传了：不再进「待传」（任务在已完成里，红点不加）');
  }

  console.log('\n装订提醒算一件');
  // 本月最后几天给库管的装订提醒：卡上写张数，红点只算 1
  const APIsrc = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  ok(/go: 'binder', n: b\.n, count: 1,/.test(APIsrc) && /total: mine\.reduce\(function \(a, x\) \{ return a \+ \(x\.count !== undefined \? x\.count : x\.n\); \}, 0\)/.test(APIsrc), '装订提醒 count: 1，总数按 count 算');

  {
    // 月末（北京 09-29）：本月第一张出库单进来，库管、领导多一条装订提醒、红点只 +1；第二张再进来装订那条不再加
    setClock('2026-09-29T04:00:00Z');
    S.orders = []; S.plans = [];
    const t0 = await totals();
    S.orders.push(out('m1', { date: '2026-09-29', exported: true, wxStatus: 'done', wbConfirmed: true }));
    const t1 = await totals();
    S.orders.push(out('m2', { date: '2026-09-29', exported: true, wxStatus: 'done', wbConfirmed: true }));
    const t2 = await totals();
    const kb = ((await call('o-k', { action: 'qTodo' })).data.mine || []).filter(x => x.go === 'binder');
    ok(t1.keeper === t0.keeper + 1 && t1.boss === t0.boss + 1 && t1.purchase === t0.purchase && t1.wenxi === t0.wenxi,
      '月末第一张出库单：库管、领导各 +1（装订提醒），物采、闻喜库不动（库管 ' + t0.keeper + '→' + t1.keeper + '，领导 ' + t0.boss + '→' + t1.boss + '）');
    ok(t2.keeper === t1.keeper && t2.boss === t1.boss && kb.length === 1 && kb[0].n === 2 && kb[0].count === 1,
      '月末第二张：装订那条张数变 2，红点不再加（库管 ' + t1.keeper + '→' + t2.keeper + '）');
    setClock('2026-09-27T04:00:00Z');
    const t3 = await totals();
    ok(t3.keeper === t2.keeper - 1 && t3.boss === t2.boss - 1, '拨回北京 09-27（倒数第 4 天）：装订那条没了（库管 ' + t2.keeper + '→' + t3.keeper + '）');
    setClock('2026-09-15T04:00:00Z');
  }

  console.log('\n页签条只认 qTodo');
  const TB = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'custom-tab-bar', 'index.js'), 'utf8');
  ok(!/call\('pendingUsers'\)/.test(TB) && /call\('qTodo', todoArg\(\)\)/.test(TB) && /todo: total, todoApprove: ap/.test(TB) && /tabsOf\(role\)\.some\(t => t\.path === '\/pages\/planapprove\/index'\)/.test(TB), '2026-10-06 wfr B2：红点从 qTodo 取；「我的」＝页面 N 笔（总数），待审计划另挂审批页签（只给有该页签的岗）');

  console.log(bad ? ('\n❌ d169 有 ' + bad + ' 处不对') : '\n✅ d169 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
