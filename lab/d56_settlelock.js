// d56 · 结算锁死线（马超 2026-09-11：「结算可以申请修改，是从今天之前的不可以修改锁死」）
// 北京 2026-09-11 00:00 前结算的永久闭环；之后结算的走申请修改/撤销结算。
// 2026-09-17 上线封账：锁死线挪到北京 2026-09-18 00:00，本演练的「之后」样本随之改到 9-18。
// 验：① 前端 utils/settlelock.js 与 api settleFrozen 同口径 ② 申请、审批、运维直撤三道都按线放行/拦截
const fs = require('fs'), path = require('path');
console.log('读的根路径：' + path.join(__dirname, '..'));
const sdk = require('wx-server-sdk');
const S = sdk.__STORE;
const { load } = require('./load');
const apiFn = load('cloudfunctions/api/index.js');
const front = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'settlelock.js'));

['users', 'orders', 'plans', 'prices', 'requests', 'counters', 'millstock'].forEach(k => { if (!Array.isArray(S[k])) S[k] = []; });

let FAIL = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) FAIL++; };
function login(role) {
  const oid = 'lab-' + role;
  if (!S.users.some(u => u._openid === oid)) {
    S.users.push({ _id: 'u-' + oid, _openid: oid, name: role === 'admin' ? '运维' : role, role: role, status: 'active' });
  }
  sdk.__setOpenid(oid);
}
const find = id => S.orders.find(x => x._id === id);
let seq = 0;
function mk(over) {
  seq++;
  const o = Object.assign({
    _id: 'L' + seq, code: 'RK-LOCK-' + seq, mode: 'in', voided: false, date: '2026-09-05',
    party: '建龙', truck: '晋M0000' + seq, grade: 'HRB400E', settleStatus: 'settled', saleSettleStatus: 'none',
    items: [{ spec: 'Φ12×9000', weight: 10, pieces: 4, costPrice: 3000, costAmount: 30000, settled: true, settleQty: 10 }],
    totalWeight: 10, totalCost: 30000, logs: [], createTime: new Date('2026-09-05T02:00:00Z')
  }, over || {});
  S.orders.push(o);
  return o;
}
const BJ = s => new Date(s + '+08:00');

(async () => {
  console.log('\n【d56】结算锁死线');

  console.log('\n══ ① 前端与服务端判定同口径 ══');
  const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'index.js'), 'utf8');
  const m = src.match(/const SETTLE_LOCK_BEFORE = [^;]+;[\s\S]*?\nfunction settleFrozen\(o\) \{[\s\S]*?\n\}\n/);
  ok(!!m, 'api 里找到 settleFrozen');
  const apiFrozen = new Function(m[0] + '\nreturn settleFrozen;')();
  const cases = [
    ['无结算', { items: [{ settled: false }] }, false],
    ['采购结算无日志', { items: [{ settled: true }] }, true],
    ['采购 9-10 23:59 结算', { items: [{ settled: true }], logs: [{ t: BJ('2026-09-10T23:59:00'), act: '采购人工结算' }] }, true],
    ['采购 9-18 00:00 结算', { items: [{ settled: true }], logs: [{ t: BJ('2026-09-18T00:00:00'), act: '结算回填' }] }, false],
    ['采购 9-18 结算后撤销的日志不算', { items: [{ settled: true }], logs: [{ t: BJ('2026-09-05T10:00:00'), act: '由结算单补录' }, { t: BJ('2026-09-18T10:00:00'), act: '批准撤销结算' }] }, true],
    ['销售 9-05 开单', { saleSettleStatus: 'settled', logs: [{ t: BJ('2026-09-05T10:00:00'), act: '开销售结算单' }] }, true],
    ['销售 9-18 回填', { saleSettleStatus: 'settled', logs: [{ t: BJ('2026-09-18T09:00:00'), act: '回填销售结算价' }] }, false],
    ['销售 旧结算、改单复位后 9-19 重新导入回填', { saleSettleStatus: 'settled', logs: [{ t: BJ('2026-09-03T09:00:00'), act: '开销售结算单' }, { t: BJ('2026-09-10T09:00:00'), act: '改单复位：撤销销售结算' }, { t: BJ('2026-09-19T09:00:00'), act: '导入回填销售结算价' }] }, false],
    ['销售 9-03 已结、9-19 又写了一条结算日志（没撤销）→ 仍封账', { saleSettleStatus: 'settled', logs: [{ t: BJ('2026-09-03T09:00:00'), act: '开销售结算单' }, { t: BJ('2026-09-19T09:00:00'), act: '导入回填销售结算价' }] }, true],
    ['直发 9-18 录入（无结算日志，认建单时间）', { mode: 'direct', saleSettleStatus: 'settled', createTime: BJ('2026-09-18T15:00:00') }, false],
    ['销售 9-17 23:59 回填（上线前最后一刻，封账）', { saleSettleStatus: 'settled', logs: [{ t: BJ('2026-09-17T23:59:00'), act: '回填销售结算价' }] }, true],
    ['直发 9-08 录入', { mode: 'direct', saleSettleStatus: 'settled', createTime: BJ('2026-09-08T15:00:00') }, true],
    ['销售新、采购旧 → 任一锁死即锁', { saleSettleStatus: 'settled', items: [{ settled: true }], logs: [{ t: BJ('2026-09-18T09:00:00'), act: '开销售结算单' }, { t: BJ('2026-09-02T09:00:00'), act: '采购人工结算' }] }, true]
  ];
  cases.forEach(function (c) {
    const a = apiFrozen(c[1]), f = front.settleFrozen(c[1]);
    ok(a === c[2] && f === c[2], c[0] + '：api ' + a + ' / 前端 ' + f + ' / 期 ' + c[2]);
  });

  console.log('\n══ ② 申请撤销结算：锁死单拒，新结算单放行 ══');
  login('boss');       // 系统里要有已启用的负责人，申请才提得出去
  login('purchase');
  const oldIn = mk({ logs: [{ t: BJ('2026-09-05T10:00:00'), act: '采购人工结算' }] });
  let r = await apiFn.main({ action: 'applyRequest', orderId: oldIn._id, type: 'unsettle', reason: '单价填错' });
  ok(!r.ok && /闭环/.test(r.msg || ''), '9-05 结算的申请撤销被拒：' + r.msg);
  // 2026-09-18 用户拍板后封账单分两类：不动账的字段（备注、司机、车牌、单号）照常申请修改，
  // 动账的（吨数/件数/价格/规格/客户名/业务日期）必须先申请解封。原来一律拒的口径已作废。
  r = await apiFn.main({ action: 'applyRequest', orderId: oldIn._id, type: 'edit', reason: '改备注',
    changes: { fields: { remark: 'x' } } });
  ok(r.ok, '封账单只改备注 → 可以提：' + (r.msg || '已提交'));
  const oldIn2 = mk({ logs: [{ t: BJ('2026-09-05T10:00:00'), act: '采购人工结算' }] });
  r = await apiFn.main({ action: 'applyRequest', orderId: oldIn2._id, type: 'edit', reason: '改业务日期',
    changes: { fields: { date: '2026-09-06' } } });
  ok(!r.ok && /解封/.test(r.msg || ''), '封账单改业务日期 → 要先解封：' + r.msg);
  const newIn = mk({ logs: [{ t: BJ('2026-09-18T10:00:00'), act: '采购人工结算' }] });
  r = await apiFn.main({ action: 'applyRequest', orderId: newIn._id, type: 'unsettle', reason: '单价填错' });
  ok(r.ok, '9-11 结算的可以申请撤销' + (r.ok ? '' : '：' + r.msg));
  if (r.ok) {
    login('admin');
    const rv = await apiFn.main({ action: 'reviewRequest', id: r.data.id, pass: true });
    ok(rv.ok, '批准后执行' + (rv.ok ? '' : '：' + rv.msg));
    ok(find(newIn._id).settleStatus === 'none', '撤销后采购结算状态复位');
  }

  console.log('\n══ ③ 锁死线上线前就挂着的旧申请：审批时拦 ══');
  const pend = mk({ logs: [{ t: BJ('2026-09-06T10:00:00'), act: '结算回填' }] });
  S.requests.push({ _id: 'rq-old', orderId: pend._id, type: 'unsettle', status: 'pending', reason: '旧申请',
    signers: [], signed: [], createTime: BJ('2026-09-10T10:00:00') });
  login('admin');
  r = await apiFn.main({ action: 'reviewRequest', id: 'rq-old', pass: true });
  ok(!r.ok && /闭环/.test(r.msg || ''), '批准被拦：' + r.msg);
  ok(find(pend._id).settleStatus === 'settled', '锁死单结算状态不动');
  r = await apiFn.main({ action: 'reviewRequest', id: 'rq-old', pass: false, note: '已闭环' });
  ok(r.ok, '驳回照常能做');

  console.log('\n══ ④ 运维直撤采购结算：同一条线 ══');
  r = await apiFn.main({ action: 'unsettleOrder', id: oldIn._id });
  ok(!r.ok && /闭环/.test(r.msg || ''), '9-05 结算的运维也撤不了：' + r.msg);
  const newIn2 = mk({ logs: [{ t: BJ('2026-09-18T11:00:00'), act: '由结算单补录' }] });
  r = await apiFn.main({ action: 'unsettleOrder', id: newIn2._id });
  ok(r.ok, '9-11 结算的运维可撤' + (r.ok ? '' : '：' + r.msg));

  console.log('\n══ ⑤ 页面接上了 ══');
  const dj = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.js'), 'utf8');
  const dw = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'detail', 'index.wxml'), 'utf8');
  const sj = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'settle', 'index.js'), 'utf8');
  const sw = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'pages', 'settle', 'index.wxml'), 'utf8');
  // 已解封待修正的单不再算「锁定」（详情页要放出修改入口），所以判据带上 unsealed
  ok(/locked: \(!o\.voided && settleFrozen\(d\) && d\.unsealed !== true\)/.test(dj), '详情页 locked 按锁死线算（已解封的除外）');
  ok(/bindtap="applyUnseal"/.test(dw) && /bindtap="reseal"/.test(dw), '详情页有申请解封与重新封账入口');
  ok(/bindtap="unsettleSale"/.test(dw) && /bindtap="unsettle"/.test(dw), '详情页两个撤销按钮在');
  ok(/frozen: settleFrozen\(o\)/.test(sj) && /wx:if="\{\{!item\.frozen\}\}"[^>]*unsettleOne/.test(sw), '结算页「申请撤销」按锁死线显隐');

  console.log(FAIL ? `\nd56 不通过：${FAIL} 项` : '\nd56 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
