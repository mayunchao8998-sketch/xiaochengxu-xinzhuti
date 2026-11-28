// d152 · 统一 12 态换算（2026-09-23 待办 1.2）：只读时换算、不回写；前后端同一份
const path = require('path'), fs = require('fs');
const ST = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'state12.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const is = (kind, doc, want, ctx, m) => {
  const before = JSON.stringify(doc);
  const r = ST.of(kind, doc, ctx);
  ok(r && r.code === want.code && (!want.role || r.role === want.role) && (!want.label || r.label === want.label),
     m + ' → ' + (r && r.label) + (r && r.role ? '（' + r.role + '）' : ''));
  if (JSON.stringify(doc) !== before) { ok(false, '  换算改了原单据！'); }
};

console.log('\n【d152】统一状态换算（14 态）');
// 2026-09-26 审核 5bq 56：加第 14 态 applying「没提交完」（只客户存货多车申请用）
ok(ST.ORDER.length === 14 && ST.STATES.settle_pending === '待销售结算' && ST.STATES.purchase_settle === '待采购结算' && ST.STATES.exception === '异常' && ST.STATES.applying === '没提交完', '正好 14 态，含审核加的「待销售结算」「待采购结算」「异常」和 56 的「没提交完」');

console.log('\n① 出库单（口径同 detail 链路）');
const out = o => Object.assign({ mode: 'out', voided: false }, o);
is('order', out({ voided: true, exported: true }), { code: 'canceled' }, null, '作废');
is('order', out({}), { code: 'keeper_export', role: 'keeper' }, null, '还没导提货单');
is('order', out({ ticketNo: 'X-1' }), { code: 'wenxi_pending', role: 'wenxi' }, null, '老手工单有 ticketNo、没传库房单');
is('order', out({ exported: true, wxStatus: 'pending' }), { code: 'wenxi_pending' }, null, '已发库房、闻喜库没传齐');
is('order', out({ exported: true, wxStatus: 'kconfirm' }), { code: 'keeper_confirm', role: 'keeper' }, null, '闻喜库传齐，等库管确认');
is('order', out({ exported: true }), { code: 'keeper_confirm' }, { wbDone: true }, '调用方算好 wbDone=true');
is('order', out({ exported: true, wxStatus: 'kconfirm' }), { code: 'wenxi_pending' }, { wbDone: false }, '调用方说没传齐，以调用方为准');
is('order', out({ exported: true, wbConfirmed: true }), { code: 'settle_pending', role: 'sales', label: '待销售结算' }, null, '库管确认过，等业务经理开结算');
is('order', out({ exported: true, wxStatus: 'done' }), { code: 'settle_pending' }, null, 'wxStatus done 也算库管确认过');
is('order', out({ exported: true, saleSettleStatus: 'settled' }), { code: 'completed' }, null, '已开销售结算');

console.log('\n② 入库 / 直发');
is('order', { mode: 'in', items: [{}] }, { code: 'purchase_settle', role: 'purchase', label: '待采购结算' }, null, '入库没结算：第 13 态，不借 settle_pending');
is('order', { mode: 'in', settleStatus: 'part', items: [{ settled: true }, {}] }, { code: 'purchase_settle' }, null, '部分结算仍卡在结算');
is('order', { mode: 'in', items: [{ settled: true }] }, { code: 'completed' }, null, '老单没 settleStatus、有结过的行');
is('order', { mode: 'in', settleStatus: 'settled' }, { code: 'completed' }, null, '整单结完');
is('order', { mode: 'direct' }, { code: 'purchase_settle', role: 'purchase' }, null, '直发没结算');
ok(ST.of('order', { mode: 'in' }).role !== ST.of('order', { mode: 'out', exported: true, wbConfirmed: true }).role, '采购结算与销售结算的处理人分开（物采 / 业务经理），待办不会算错人');

console.log('\n③ 计划');
is('plan', { status: 'customer_submitted' }, { code: 'to_submit', role: 'sales' }, null, '客户提的，等业务经理确认');
is('plan', { status: 'pending' }, { code: 'pending_approval', role: 'boss' }, null, '待领导审批');
is('plan', { status: 'approved' }, { code: 'keeper_export', role: 'keeper' }, null, '批了还没导提货单');
is('plan', { status: 'approved', exported: true }, { code: 'approved' }, null, '批了已排提货单');
is('plan', { status: 'locked' }, { code: 'approved', role: 'guest' }, null, '锁货待提');
is('plan', { status: 'rejected', salesOpenid: 'o-s' }, { code: 'rejected', role: 'sales' }, null, '驳回，业务经理录的回业务经理');
is('plan', { status: 'rejected' }, { code: 'rejected', role: 'guest' }, null, '驳回，客户提的回客户');
is('plan', { status: 'canceled' }, { code: 'canceled' }, null, '作废');
// 2026-09-24 审核（设计预审 E1）：认不出的状态落 unknown，不冒充「异常」（异常是业务上确认过的一态）
is('plan', { status: '乱写的' }, { code: 'unknown', role: 'admin', label: '状态未知（乱写的）' }, null, '认不出的状态 → unknown「状态未知」，不猜、不冒充异常');
is('request', { status: '乱写的' }, { code: 'unknown', role: 'admin' }, null, '　申请同样');
is('custstock', { status: '乱写的' }, { code: 'unknown', role: 'admin' }, null, '　客户存货同样');

console.log('\n④ 申请、客户存货');
is('request', { status: 'pending' }, { code: 'pending_approval', role: 'boss' }, null, '申请待审');
is('request', { status: 'approved' }, { code: 'completed' }, null, '申请已批');
is('request', { status: 'rejected' }, { code: 'rejected' }, null, '申请驳回');
is('custstock', { status: 'keeper_confirm', currentRole: 'keeper', nextNode: '库管确认' }, { code: 'keeper_confirm', role: 'keeper' }, null, '客户存货：用单据上存的处理角色');
is('custstock', { status: 'wenxi_pending' }, { code: 'wenxi_pending', role: 'wenxi' }, null, '客户存货：没存处理角色时按状态推');
is('custstock', { status: 'rejected', currentRole: 'guest' }, { code: 'rejected', role: 'guest' }, null, '客户存货驳回，轮到客户');
ok(ST.of('custstock', { status: 'completed', currentRole: '' }).done === true && ST.of('order', out({})).done === false, '终态标记 done 对');

console.log('\n⑤ 前后端同一份、不依赖别的文件');
const a = fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'utils', 'state12.js'));
const b = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions', 'api', 'state12.js'));
ok(a.equals(b), 'miniprogram/utils/state12.js 与 cloudfunctions/api/state12.js 逐字一致');
ok(!/require\(/.test(a.toString().replace(/\/\/.*$/gm, '')), '不 require 任何文件（两头都能直接用）');

console.log(bad ? ('\n❌ d152 有 ' + bad + ' 处不对') : '\n✅ d152 全部通过');
process.exit(bad ? 1 : 0);
