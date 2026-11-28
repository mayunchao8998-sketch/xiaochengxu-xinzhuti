// d300 · 2026-09-25 云会话代码：审核 5i 4-1a～f（规格-4-1 出库单退给业务经理补资料；审核 5i 定 A：等补期间库管确认照常能点）
// 设计的演练草稿还没出，按规格 §五 那一段逐条写；草稿出了再对齐
// 2026-09-25 云会话设计：以 lab 现行 d300 为底对齐规格 §二 / §五，末尾补「八」四条（驳回后标记还在、只改备注标记还在、退回通知业务经理、补完通知库管）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const SDK = require('wx-server-sdk');
const ex = load('cloudfunctions/export/index.js');
const ST12 = require('../miniprogram/utils/state12.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SP = 'Φ20×12', TR = '晋测·A0001';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('s', 'sales', { orgUnit: '电商分公司' }), U('s2', 'sales', { orgUnit: '电商分公司' }),
    U('g', 'guest', { company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司', companyRole: 'owner' })];
  S.orders = [{ _id: 'O1', code: 'SJTH-T-1', mode: 'out', date: '2026-09-20', party: '山西测试甲钢铁有限公司', truck: TR, driver: '张三', driverPhone: '', exported: true, wbRequired: true, voided: false,
    salesOpenid: 'o-s', orgUnit: '电商分公司', items: [{ spec: SP, weight: 25.6, pieces: 64, truck: TR, salePrice: 3500 }], logs: [], rev: 1, createTime: new Date() }];
  ['plans', 'requests', 'customer_stock_jobs', 'counters', 'oplogs', 'reqResults', 'diff_cases'].forEach(c => { S[c] = []; });
}
const O = () => S.orders[0];
const call = async (who, ev) => { as(who); return api.main(ev); };
const toWx = async () => call('o-w', { action: 'uploadWenxiBill', id: 'O1', truck: TR, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: SP, pieces: 64 }] });
const BACK = x => Object.assign({ action: 'returnForMore', docKind: 'order', to: 'sales', id: 'O1', type: '资料缺失', note: '司机电话没填', fields: ['driverPhone'], seenRev: O().rev }, x || {});
const flags = () => ST12.flags('order', O(), { role: 'keeper' }).map(f => f.label);
const todo = async who => { as(who); const r = await api.main({ action: 'qTodo' }); return (r.data && r.data.mine) || []; };

(async () => {
  console.log('\n【d300】4-1 出库单退给业务经理补资料');

  console.log('\n一 · 退回（4-1a）');
  seed();
  let r = await call('o-k', BACK());
  ok(!r.ok && !O().salesFix, '4-1a-1 待现场核实（闻喜库还没传）：不能退给业务经理（' + r.msg + '）');
  await toWx();
  r = await call('o-k', BACK({ type: '照片不清' }));
  ok(!r.ok && /只收「资料缺失」/.test(r.msg) && !O().salesFix, '4-1a-2 只收「资料缺失」：照片不清拒');
  r = await call('o-k', BACK({ seenRev: undefined }));
  ok(!r.ok && r.msg === '请更新小程序后再试' && !O().salesFix, '4-1a-3 不带所见版本：拒「请更新」');
  r = await call('o-k', BACK());
  const st = ST12.of('order', O(), { wbDone: true });
  ok(r.ok && O().salesFix && O().salesFix.status === 'pending' && st.code === 'keeper_confirm' && flags().indexOf('资料待补') >= 0 && !O().salesFix.byOpenid, '★ 4-1a-4 退给业务经理：主状态仍「待库管确认」，挂「资料待补」（不存 openid）');
  r = await call('o-k', BACK());
  ok(!r.ok && r.msg === '这张单已经在等业务经理补资料', '4-1a-5 已有一件在等：再退拒');
  r = await call('o-s', BACK());
  ok(!r.ok && !((O().logs || []).filter(l => l.act === '退回补充').length > 1), '4-1a-6 业务经理调退回：拒');

  console.log('\n二 · 待办（4-1d）');
  let m = await todo('o-s');
  const fx = m.find(x => x.label === '补资料');
  ok(fx && fx.n === 1 && fx.go === 'salesfix' && fx.items[0]._id === 'O1' && fx.items[0].party === '资料缺失：司机电话没填', '4-1d-1 业务经理「我的」待办：补资料 · 单号，第二行「类型：说明」');
  m = await todo('o-s2');
  ok(!m.some(x => x.label === '补资料'), '4-1d-2 别的业务经理没有这条');

  console.log('\n三 · 等补期间库管确认照常（审核 5i 定 A）');
  r = await call('o-k', { action: 'keeperConfirmBill', id: 'O1' });
  ok(r.ok && O().wbConfirmed === true && O().salesFix.status === 'pending', '★ 4-1-A 资料待补期间库管确认：照常成功，标记还在（' + (r.msg || 'ok') + '）');
  const br = ex._t.binderRows([O()], '2026-09', 'out');
  ok(/资料待补/.test(br.rows[0].note), '4-1f 装订清单：这一张标「资料待补」（' + br.rows[0].note + '）');

  console.log('\n四 · 业务经理补完：修改申请 → 领导批 → 标记去掉（4-1b）');
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '补司机电话', changes: { fields: { driverPhone: '13900001111' } } });
  const rid = r.ok ? (r.data && (r.data.id || r.data._id)) || (S.requests[0] || {})._id : '';
  ok(r.ok && rid, '4-1b-1 业务经理提修改申请（' + (r.msg || 'ok') + '）');
  r = await call('o-bt', { action: 'reviewRequest', id: rid, pass: true });
  ok(r.ok && O().salesFix.status === 'done' && O().driverPhone === '13900001111' && flags().indexOf('资料待补') < 0 && (O().logs || []).some(l => l.act === '资料已补'), '★ 4-1b-2 领导批准：司机电话改上、标记去掉、记一条「资料已补」（' + (r.msg || 'ok') + '）');
  m = await todo('o-s');
  ok(!m.some(x => x.label === '补资料'), '4-1b-3 业务经理待办里这条没了');

  console.log('\n五 · 补不了（4-1c）');
  seed(); await toWx(); await call('o-k', BACK());
  r = await call('o-k', { action: 'cannotFixSales', id: 'O1', reason: '司机联系不上' });
  ok(!r.ok && O().salesFix.status === 'pending', '4-1c-1 库管调「补不了」：拒');
  r = await call('o-s2', { action: 'cannotFixSales', id: 'O1', reason: '司机联系不上' });
  ok(!r.ok && O().salesFix.status === 'pending', '4-1c-2 别的业务经理调：拒');
  r = await call('o-g', { action: 'cannotFixSales', id: 'O1', reason: '司机联系不上' });
  ok(!r.ok && O().salesFix.status === 'pending', '4-1c-3 客户调：拒');
  r = await call('o-s', { action: 'cannotFixSales', id: 'O1', reason: '' });
  ok(!r.ok && O().salesFix.status === 'pending', '4-1c-4 不写原因：拒');
  r = await call('o-s', { action: 'cannotFixSales', id: 'O1', reason: '司机联系不上' });
  ok(r.ok && O().salesFix.status === 'cannot' && flags().indexOf('业务经理补不了') >= 0, '★ 4-1c-5 这张单的业务经理「补不了」：回库管，标记变「业务经理补不了」');
  m = await todo('o-k');
  const kc = m.find(x => x.go === 'fixcannot');
  ok(kc && kc.n === 1 && kc.items[0].party === '司机联系不上', '4-1c-6 库管「我的」待办：业务经理补不了资料，等你决定（带原因）');
  seed(); await toWx(); await call('o-k', BACK());
  S.users.find(u => u._id === 'u-s').away = { from: '2020-01-01', to: '2099-12-31', cover: 'o-s2', coverName: '人s2', byRole: 'admin' };
  r = await call('o-s2', { action: 'cannotFixSales', id: 'O1', reason: '司机联系不上' });
  ok(r.ok && O().salesFix.status === 'cannot', '4-1c-7 休假代办人也能「补不了」（F10 代办）');

  console.log('\n六 · 超时（4-1d，F9 同档）');
  seed(); await toWx(); await call('o-k', BACK());
  const probe = new Date(); probe.setUTCHours(2, 0, 0, 0);   // 北京 10 点
  const hol = require('../cloudfunctions/api/holiday.js');
  while (hol.isWorkday(new Date(probe.getTime() + 8 * 3600000).toISOString().slice(0, 10)) === false) probe.setUTCDate(probe.getUTCDate() + 1);
  O().salesFix.at = new Date(probe.getTime() - 20 * 86400000); O().salesFix.atMs = probe.getTime() - 20 * 86400000;
  as(''); const sw = await api.main({ Type: 'Timer', now: probe.getTime() }).catch(e => ({ err: String(e) }));
  ok(O().salesFix.odRemind && O().salesFix.odEscalate && O().salesFix.status === 'pending', '4-1d-3 超 24 / 48 工作小时：提醒业务经理、推领导和运维各一次，只提醒不改状态（' + JSON.stringify(sw && sw.data && sw.data.overdue || sw).slice(0, 80) + '）');

  console.log('\n七 · 页面（4-1e）');
  const TN = fs.readFileSync(path.join(__dirname, '../miniprogram/utils/todonav.js'), 'utf8');
  const RJ = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/request/index.js'), 'utf8'), RW = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/request/index.wxml'), 'utf8');
  ok(/salesfix:\s+'\/pages\/request\/index\?type=edit&fix=1'/.test(TN) && /PAGE_OF\.salesfix \+ '&id=' \+ it\._id/.test(TN), '4-1e-1 「补资料」待办点开：修改申请页（改单类型、fix=1、那一张）');
  ok(/fixOnly: q\.fix === '1'/.test(RJ) && /<view class="card" wx:if="{{fixOnly}}">/.test(RW) && /<block wx:if="{{!fixOnly}}">/.test(RW) && /fixMiss\.driverPhone \? 'miss'/.test(RW), '4-1e-2 修改申请页 fix 模式：只摆车牌、司机、司机电话、证件号，库管点名的那格标琥珀');
  // 2026-10-06 wfi 改断言（依据：五页预览-20261005/4-1-退给业务经理.png 帧③「补不了写原因在这张卡上」、帧④改单页只有「提交修改申请」；审核追加令「图上没有就去掉」）：
  // 「补不了」从改单页搬到「我的」页业务经理待办卡，动作仍是同一个 cannotFixSales；改单页 cannotFix 方法留着（d425/d426 仍测它的退出）
  const MJ = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/mine/index.js'), 'utf8'), MW = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/mine/index.wxml'), 'utf8');
  ok(/submitFlow\('cannotFixSales'/.test(RJ) && /submitFlow\('cannotFixSales', \{ id: id, reason: why \}\)/.test(MJ) && /catchtap="cantFix"><view class="gcap-b"><text class="zi mn gi"><\/text>补不了/.test(MW) && /bindinput="onFixWhy"/.test(MW) && !/>补不了</.test(RW), '4-1e-3 「补不了」在业务经理待办卡上（原因框＋按钮），改单页不再摆');

  console.log('\n八 · 设计补（规格-4-1 §二「补完 / 通知」那几行）');
  const sentTo = oid => ((SDK.__sent && SDK.__sent()) || []).filter(x => JSON.stringify(x.arg || {}).indexOf(oid) >= 0).length;
  // 退回时通知业务经理（规格 §二「通知」）
  seed(); await toWx(); SDK.__clearSent && SDK.__clearSent();
  r = await call('o-k', BACK());
  ok(r.ok && sentTo('o-s') >= 1 && sentTo('o-s2') === 0, '8-1 退回时通知这张单的业务经理（别的业务经理不通知）（发给 o-s ' + sentTo('o-s') + ' 条）');
  // 领导驳回修改申请：标记还在、司机电话没改
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '补司机电话', changes: { fields: { driverPhone: '13900001111' } } });
  let rid2 = r.ok ? (r.data && (r.data.id || r.data._id)) || (S.requests[0] || {})._id : '';
  r = await call('o-bt', { action: 'reviewRequest', id: rid2, pass: false, note: '号码不对' });
  ok(r.ok && O().salesFix.status === 'pending' && O().driverPhone !== '13900001111' && flags().indexOf('资料待补') >= 0, '★ 8-2 领导驳回修改申请：标记还在、司机电话没改上（' + (r.msg || 'ok') + '）');
  // 只改备注、不碰司机四项：批了标记也还在
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '改备注', changes: { fields: { remark: '改个备注' } } });
  rid2 = r.ok ? (r.data && (r.data.id || r.data._id)) || (S.requests.filter(q => q.status === 'pending')[0] || {})._id : '';
  r = await call('o-bt', { action: 'reviewRequest', id: rid2, pass: true });
  ok(r.ok && O().salesFix.status === 'pending' && flags().indexOf('资料待补') >= 0, '★ 8-3 批的修改申请没碰司机四项（只改备注）：标记还在（规格 4-1b「碰到了司机四项」才算补上）（' + (r.msg || 'ok') + '）');
  // 补完通知库管
  SDK.__clearSent && SDK.__clearSent();
  r = await call('o-s', { action: 'applyRequest', orderId: 'O1', type: 'edit', reason: '补司机电话', changes: { fields: { driverPhone: '13900001111' } } });
  rid2 = r.ok ? (r.data && (r.data.id || r.data._id)) || (S.requests.filter(q => q.status === 'pending')[0] || {})._id : '';
  SDK.__clearSent && SDK.__clearSent();
  r = await call('o-bt', { action: 'reviewRequest', id: rid2, pass: true });
  ok(r.ok && O().salesFix.status === 'done' && sentTo('o-k') >= 1, '8-4 补上以后通知库管「资料已补」（发给库管 ' + sentTo('o-k') + ' 条）');

  console.log(bad ? '\n❌ d300 有 ' + bad + ' 处不对' : '\n✅ d300 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
