// 生成文件，禁止手改：正本 miniprogram/utils/state12.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 13ec606e4213ffb2ae0232d69b9799518d80313787d3f7dc423e628a53f27ec8
// 统一状态换算（2026-09-23 待办 1.2，审8）：共 14 态 = C 方案七节 11 态 + 审核加的「待销售结算」「待采购结算」+ 第 14 态 applying（2026-09-26 审核 5bq 56 乙案，只客户存货多车用）。
// 文件名沿用 state12（审核定不必改名）。「待采购结算」单独一态，不借 settle_pending——借码会把物采的待办算到业务经理头上。
//
// ★ 只在读取时换算，老数据一条不回写。出问题把调用处撤掉即恢复原样。
// ★ 前后端同一份：本文件与 cloudfunctions/api/state12.js 逐字一致（preflight【十二】镜像闸查）。
//   改一处必须两处一起改——从这里复制过去。
// ★ 不许 require 别的文件：云函数和小程序两头都要能直接用。
//
// 用法：state12.of(kind, doc, ctx) → { code, label, role, next, done }
//   kind：'order' | 'plan' | 'request' | 'custstock'
//   ctx（可选）：{ wbDone: true/false } —— 出库单每辆车的库房出库单是否传齐。
//     服务端用 wbMissing(o).length === 0 算好传进来；前端详情页用已有的 o.wbDone。
//     不传时退回看 wxStatus（kconfirm = 闻喜库传齐等库管确认），老单没有 wxStatus 就当没传齐。
//   返回：code 统一状态码、label 显示文字、role 当前处理岗位（'' = 没人要处理）、next **这一步办完之后的下一环**、done 是否终态
//   （2026-09-23 返修 F6：原来 next 写的是当前这一步要做的事，详情页拼成「下一步：库管确认实发」挂在「待库管确认」上＝说的是这一步）

const STATES = {
  draft:            '草稿',
  to_submit:        '待提交',
  applying:         '没提交完',   // 2026-09-26 56 乙案：多车申请没写齐 / 没受理，等客户「接着提交」或「整张撤回」
  pending_approval: '待审批',
  approved:         '已批准',
  rejected:         '已驳回',
  keeper_export:    '待库管导出',
  wenxi_pending:    '待现场核实',
  keeper_confirm:   '待库管确认',
  settle_pending:   '待销售结算',   // 审核 2026-09-23 加：库管确认之后、已完成之前，处理人业务经理
  purchase_settle:  '待采购结算',   // 审核 2026-09-23 加（第 13 态）：入库/直发登记之后、结算完之前，处理人物采
  completed:        '已完成',
  canceled:         '已取消',
  exception:        '异常'
};
const ORDER = Object.keys(STATES);
// 2026-09-24 审核（设计预审 E1）：库里认不出的状态落 unknown（不在 13 态里），不冒充「异常」——异常是业务上确认过的一态，认不出是数据问题，找运维

function mk(code, role, next, label) {
  return { code: code, label: label || STATES[code], role: role || '', next: next || '',
    done: code === 'completed' || code === 'canceled' };
}

// 出入库单（orders 没有 status 字段，按现有字段推；口径同 pages/detail 的链路 okAt 与服务端待办）
function ofOrder(o, ctx) {
  if (!o) return null;
  if (o.voided === true) return mk('canceled');
  // 2026-09-24 第 3-4 批 4-2（C8）：出库单库管标了异常（exception:true）——异常成真状态，库管处理，核清解除后回原来那一步
  if (o.mode === 'out' && o.exception === true) return mk('exception', 'keeper', '核清后处理');
  if (o.mode !== 'out') {
    // 入库 / 直发：登记 → 结算两环（detail 链路同口径），没结完就是「待采购结算」（第 13 态，处理人物采）
    // 同 detail 链路：整单 settled 才算；老单没有 settleStatus 时，行上有一行结过就算（部分结算 part 仍卡在结算）
    const full = o.settleStatus === 'settled' || (!o.settleStatus && (o.items || []).some(function (i) { return i && i.settled === true; }));
    if (full) return mk('completed');
    return mk('purchase_settle', 'purchase', '结算完即完成');
  }
  if (o.saleSettleStatus === 'settled') return mk('completed');
  if (!(o.exported === true || o.ticketNo)) return mk('keeper_export', 'keeper', '闻喜库传库房出库单和车辆照片');
  // 2026-09-23 待办 4.1：放行过的（领导 / 运维豁免盖章出库单，wbWaived）＝「不再要盖章单，就能开销售结算单」（放行那块原话）——
  // 服务端 wbBlocked 对它开绿灯、不再经库管确认，统一状态同口径到「待销售结算」，否则待办、按钮、状态行三处说的不一样
  const keeperOk = o.wbConfirmed === true || o.wxStatus === 'done' || o.wbWaived === true;
  if (keeperOk) return mk('settle_pending', 'sales', '开出即完成');
  // 2026-09-24 第 3-4 批 4-1：有车被退回闻喜库重拍（retakes 里库管同意、还没重交的）——回到现场核实，等闻喜库（同 utils/wxdone.js needRetake）
  if ((Array.isArray(o.retakes) ? o.retakes : []).some(function (x) { return x && x.status === 'agreed'; })) return mk('wenxi_pending', 'wenxi', '库管确认实发');
  const wbDone = ctx && typeof ctx.wbDone === 'boolean' ? ctx.wbDone : o.wxStatus === 'kconfirm';
  if (!wbDone) return mk('wenxi_pending', 'wenxi', '库管确认实发');
  return mk('keeper_confirm', 'keeper', '业务经理开销售结算');
}

// 提货计划（plans.status：customer_submitted / pending / approved / rejected / canceled / locked）
function ofPlan(p) {
  if (!p) return null;
  switch (p.status) {
    case 'customer_submitted': return mk('to_submit', 'sales', '领导审批');
    case 'pending':            return mk('pending_approval', 'boss', '库管导出提货单');
    case 'approved':
      // 2026-09-27 第 79 条 §2.5：批后核库存超了、单证明不了没动过，转运维核实（ovHold）——各岗只看到「正在处理」，不带谁、不带原因
      if (p.ovHold) return mk('approved', '', '', '正在处理');
      // 已排提货单的，后面跟着那张出库单走；还没排的等库管导
      return p.exported === true ? mk('approved', '', '看提货单进度') : mk('keeper_export', 'keeper', '闻喜库出库');
    // 2026-09-27 72b ⑤（审核 5dg）：锁单等的是客户自己补司机、去提货，下一步不再写「库管导出提货单」
    case 'locked':             return mk('approved', 'guest', '补司机、去提货', '已批准（锁货待提）');
    case 'rejected':           return mk('rejected', (p.salesOpenid || p.hasSales) ? 'sales' : 'guest', '改了重提后重新审批');
    case 'canceled':           return mk('canceled');
    default:                   return mk('unknown', 'admin', '状态认不出，找运维', '状态未知（' + String(p.status || '空') + '）');
  }
}

// 改单 / 作废 / 资料等申请（requests.status：pending / approved / rejected / canceled）
function ofRequest(q) {
  if (!q) return null;
  switch (q.status) {
    case 'pending':  return mk('pending_approval', 'boss', '批了即生效');
    case 'approved': return mk('completed');
    case 'rejected': return mk('rejected', '', '按驳回原因改了重提后重新审批');
    case 'canceled': return mk('canceled');
    default:         return mk('unknown', 'admin', '状态认不出，找运维', '状态未知（' + String(q.status || '空') + '）');
  }
}

// 客户存货（customer_stock_jobs.status 本来就接近统一态）。2026-09-24 C7 4-4 / E1：等谁、下一步一律按 status 现算，不读单据上的旧字段 currentRole / nextNode
const CS = { applying: 'applying', pending_approval: 'pending_approval', keeper_export: 'keeper_export', wenxi_pending: 'wenxi_pending',
  keeper_confirm: 'keeper_confirm', completed: 'completed', rejected: 'rejected',
  // 2026-09-24 C6（审核：最急的 4 处之②）：撤单、异常的存货单原来落到「异常（canceled）」——认成 state12 的「已取消」「异常」
  canceled: 'canceled', exception: 'exception' };
const CS_NEXT = { pending_approval: '库管导出通知单', keeper_export: '闻喜库现场核实', wenxi_pending: '库管确认入账',
  keeper_confirm: '入账即完成', rejected: '改了重提后重新审批', exception: '核清后处理' };
const CS_ROLE = { applying: 'guest', pending_approval: 'boss', keeper_export: 'keeper', wenxi_pending: 'wenxi', keeper_confirm: 'keeper', rejected: 'guest', exception: 'keeper' };
function ofCustStock(j) {
  if (!j) return null;
  const code = CS[j.status];
  if (!code) return mk('unknown', 'admin', '状态认不出，找运维', '状态未知（' + String(j.status || '空') + '）');
  // 2026-09-23 待办 3.3 第五类（同返修 F6）：next 是下一环。单据上的 nextNode 写的是「当前这一步」，不拿来当下一步
  // 2026-09-24 C7 4-4：只按 status 算（老单带着旧 currentRole 的「等谁」不再算错）；驳回后已改了重提的（redoneCode）不再等客户
  const role = (j.status === 'rejected' && j.redoneCode) ? '' : (CS_ROLE[j.status] || '');
  // 2026-09-26 56：没提交完的下一环按方向（入库领导审批、出库库管导出通知单）
  const next = j.status === 'applying' ? (j.direction === 'in' ? '领导审批' : '库管导出通知单') : (CS_NEXT[j.status] || '');
  return mk(code, role, role ? next : '');
}

function of(kind, doc, ctx) {
  if (kind === 'order') return ofOrder(doc, ctx);
  if (kind === 'plan') return ofPlan(doc);
  if (kind === 'request') return ofRequest(doc);
  if (kind === 'custstock') return ofCustStock(doc);
  return null;
}

// 2026-09-24 E1 §1.1 附加标记：和主状态并排显示的小签（详情横幅、列表小签都读它）。按表叠加；除「异常」外不改主状态。
// 回 [{ key, label }]；「库存不够」只给领导 / 运维（me 带岗位）
function flags(kind, doc, me) {
  if (!doc) return [];
  const out = [], add = (k, l) => out.push({ key: k, label: l });
  const role = (me && me.role) || '';
  if (doc.status === 'exception' || doc.exception === true) add('exception', '异常');
  if (doc.mismatch === true) add('mismatch', '现场不一致');
  if (doc.diffOpen === true) add('diff', '差异待处置');
  // 2026-09-24 第 3-4 批 4-8 / 4-10（F7）：结束重拍的单永久带「证据未补齐」（领导接受了也不消失）；还没接受的另挂「待接受缺证」
  if (doc.evidenceGap === true) add('evidenceGap', '证据未补齐');
  if (doc.gapPending === true) add('gapPending', '待接受缺证');
  // 2026-09-25 审核 5i F5 暂停 P-3：库管同意了客户的申请暂停（主状态不动的附加事项），到处理决定出来为止
  if (kind === 'custstock' && doc.pauseAgreed) add('paused', '已暂停');
  // 2026-09-25 审核 5i 4-1d：出库单退给业务经理补资料（主状态不动的附加事项）；补不了的回库管
  if (kind === 'order' && doc.salesFix && doc.salesFix.status === 'pending') add('salesFix', '资料待补');
  if (kind === 'order' && doc.salesFix && doc.salesFix.status === 'cannot') add('salesFix', '业务经理补不了');
  // 2026-09-24 第 5 批 F5 / F6：客户存货在等处理的改单 / 变更 / 取消 / 暂停（主状态不动）；当前版通知单作废中（等现场停用）
  if (kind === 'custstock' && doc.changePending) {
    const ck = doc.changePending.kind;
    add('csChange', ck === 'apply' ? (doc.changePending.needBoss ? '改单待领导审批' : '改单待确认') : ({ request: '变更待确认', cancel: '申请取消待处理', pause: '申请暂停待处理' }[ck] || '改单待确认'));
  }
  if (kind === 'custstock' && Array.isArray(doc.notices) && doc.notices.some(n => n && n.status === 'voiding')) add('noticeVoiding', '通知单作废中');
  // 2026-09-24 第 6 批 D1：出库实取批次和建议不同、库管没写原因（可补写）；标了批次不明（等补认）——只内部（客户白名单不带这几个字段）
  if (kind === 'custstock' && doc.batchNoReason === true) add('batchNoReason', '库管未写原因');
  if (kind === 'custstock' && doc.batchUnknown === true) add('batchUnknown', '批次不明');
  // 2026-09-24 F13：入库超送多出的那部分待处理、破损件隔离（都开了差异事项、冻结着）
  if (kind === 'custstock' && doc.overPending) add('overPending', '超送待处理');
  if (kind === 'custstock' && Array.isArray(doc.damaged) && doc.damaged.length) add('damaged', '破损隔离');
  if (doc.pendingReq || doc.hasPendingReq === true) add('editReq', '修改申请待审批');
  if (doc.wdReq) add('withdrawReq', '撤回申请待审批');
  if (doc.stockShort === true && (role === 'boss' || role === 'admin')) add('short', '库存不够');
  // 2026-09-26 72（用户令：锁货锁价取消 3 天期限）：「锁货满 3 天」小签删掉
  if (doc.wbWaived === true) add('waived', '已放行');
  if (doc.todoSealed === true) add('sealed', '封账');
  if (doc.lastEdit && doc.lastEdit.checked === false) add('editCheck', '改单待确认');
  if (Number(doc.overdrawW || 0) > 0) add('overdraw', '超出可用');
  if (doc.retakeReq && doc.retakeReq.status === 'pending') add('retake', '重拍');
  return out;
}

module.exports = { STATES: STATES, ORDER: ORDER, of: of, flags: flags };
