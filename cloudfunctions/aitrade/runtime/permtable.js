// 生成文件，禁止手改：正本 miniprogram/utils/permtable.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 a7a0f8e66c23e460744b4fec098ec01cfa18dcc9f2d36aa2caed29c89e242533
// 权限状态表（2026-09-23 待办 1.3，审7 + D9）：「角色 × 范围 × 状态 → 能做的动作」一份数据。
//
// ★ 前后端同一份：本文件与 cloudfunctions/api/permtable.js 逐字一致（preflight【十二】镜像闸查），从这里复制过去。
// ★ 状态用 state12.js 的统一状态码（13 态），同目录镜像。
// ★ 三处从这张表来：
//   · 演练：lab/d153_permtable.js 按表逐条生成用例，真调服务端，**服务端放行/拦截必须和表一致**；
//   · 按钮：页面用 can() 决定显不显（待办 3.4 逐页换）；
//   · 服务端：各 action 现有的岗位/状态闸以本表为准，d153 保证两边不分叉（不一致就是 bug，改代码或改表二选一，报审核）。
//
// scope（谁的单能动）：
//   any   —— 这个岗位的人都能动（库房共用、认领池）
//   own   —— 业务经理只动自己名下的（salesOpenid，D3）；其他岗位同 any
//   self  —— 只动自己提交的（_openid / customerOpenid）
//   unit  —— 按所属单位（D9，待办 1.7）：领导所属单位是「公司领导」或没填 → 全部；否则只动 orgUnit 相同的单（没 orgUnit 的单归公司领导）
//   signer —— 在会签名单里的领导（申请发起时快照）
//   co    —— 客户按公司（同公司员工权限同主账号，待办 1.4）；非客户同 self（C1）
//   mine  —— 业务经理名下或本人提的；其他岗位同 self（C1）
//   top   —— 只公司领导（所属单位「公司领导」或没填）；分公司领导不行，不看单据（2026-09-24 隔离返修单 1，客户存货归公司领导）
const ST = require('./state12.js');
const OU = require('./orgunits.js');   // 2026-10-03 审核 1640 甲：认 FULL_UNITS（贸易分公司领导＝公司领导）——top / unit / 额度编辑同 api unitScope

const RULES = [
  // ---- 客户存货（customer_stock_jobs）----
  { kind: 'custstock', action: 'reviewCustStock',  label: '审批入库',     states: ['pending_approval'], roles: { boss: 'top', admin: 'any' } },   // 2026-09-24 隔离返修单 1：客户存货归公司领导，分公司领导不给（不看单上 orgUnit）
  { kind: 'custstock', action: 'exportCustStock',  label: '转闻喜库',     states: ['keeper_export'],    roles: { keeper: 'any', admin: 'any' } },
  { kind: 'custstock', action: 'uploadWenxiBill',  label: '传现场资料',   states: ['wenxi_pending'],    roles: { wenxi: 'any', admin: 'any' } },
  { kind: 'custstock', action: 'confirmCustStock', label: '确认入账',     states: ['keeper_confirm'],   roles: { keeper: 'any', admin: 'any' } },
  // 2026-09-23 5.4 返修（审核）：库区是不动账字段，按「单据两类改法」库管直接改——只改已入账的入库；业务单改、台账追加一条「库区更正」留痕，原行不动
  // 2026-09-23 F1 返修：现场与申请不一致、入账时没写说明的，库管事后补写（只追加说明，不动数和账）
  { kind: 'custstock', action: 'noteCustMismatch', label: '补写说明',     states: ['completed'],        roles: { keeper: 'any', admin: 'any' }, when: 'csMismatchNoNote' },
  { kind: 'custstock', action: 'fixCustZone',      label: '改库区',       states: ['completed'],        roles: { keeper: 'any', admin: 'any' }, when: 'csInbound' },
  // 2026-09-24 第 3-4 批 4-2（C8-4）：标为异常 / 解除异常（类型、说明必填，服务端另判）；库管的节点才给（规格-C8 §二：待库管导出、待库管确认，加闻喜库核实中）。
  // 待审批是领导的节点，不给（状态机 FLOW 允许，是能力；谁在哪步能点以本表为准）
  { kind: 'custstock', action: 'markCustException',  label: '标为异常',   states: ['keeper_export', 'wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' } },
  { kind: 'custstock', action: 'clearCustException', label: '解除异常',   states: ['exception'],        roles: { keeper: 'any', admin: 'any' } },
  // 2026-09-24 第 3-4 批 4-1：退回补充——待库管导出退给客户、待库管确认退给闻喜库（退给谁由服务端按状态再核）
  { kind: 'custstock', action: 'returnForMore',      label: '退回补充',   states: ['keeper_export', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' } },
  // 2026-09-24 第 3-4 批 4-8 / 4-4：结束重拍（库管，没在等接受的）、接受缺证（公司领导 / 运维，在等接受的）、报差异（客户本公司 / 库管，已完成的）
  { kind: 'custstock', action: 'endRetake',          label: '结束重拍',   states: ['keeper_confirm', 'completed'], roles: { keeper: 'any', admin: 'any' }, when: 'noGapPending' },
  { kind: 'custstock', action: 'acceptGap',          label: '接受缺证',   states: ['keeper_confirm', 'completed'], roles: { boss: 'top', admin: 'any' }, when: 'gapPending' },
  // 2026-09-27 E-4 §九（审核 5ew）：库管处理闻喜库的重传申请，只在待库管确认 / 已完成、有待处理申请时给
  { kind: 'custstock', action: 'reviewRetake',       label: '处理重拍申请', states: ['keeper_confirm', 'completed'], roles: { keeper: 'any', admin: 'any' }, when: 'csRetakePending' },
  { kind: 'custstock', action: 'reportDiff',         label: '报差异',     states: ['completed'],        roles: { guest: 'co', keeper: 'any', admin: 'any' } },
  // 2026-09-24 第 5 批 F5（分阶段改单 / 撤单，演练断言第 5 批「时点项」）：客户「更多」按时点只出当时能做的——
  //   未导出（待审批、待库管导出）：撤单、改单；已导出现场没动：申请变更、申请取消（没有撤单）；现场已开始：申请暂停；已完成：报差异（上一行）
  { kind: 'custstock', action: 'cancelCustStock',    label: '撤单',       states: ['pending_approval', 'keeper_export'], roles: { guest: 'co' } },
  // 2026-09-26 审核 5bq 56 乙案：多车申请没提交完（applying）——客户本公司「接着提交」「整张撤回」；运维在核实页「整张撤回」（撤完再判「没办」）
  { kind: 'custstock', action: 'resumeCustApply',    label: '接着提交',   states: ['applying'],         roles: { guest: 'self' } },   // 2026-09-26 56c ⑤：只提交人本人
  { kind: 'custstock', action: 'withdrawCustApply',  label: '整张撤回',   states: ['applying'],         roles: { guest: 'self' }, when: 'csNotAccepted' },   // 2026-09-26 56d ②：已受理（车还没翻）的撤不了，不下发
  { kind: 'custstock', action: 'reqVerifyWithdraw',  label: '整张撤回',   states: ['applying'],         roles: { admin: 'any' } },
  { kind: 'custstock', action: 'applyCustChange',    label: '改单',       states: ['pending_approval', 'keeper_export'], roles: { guest: 'co' }, when: 'csNoOtherChange' },
  { kind: 'custstock', action: 'requestCustChange',  label: '申请变更',   states: ['wenxi_pending'],    roles: { guest: 'co' }, when: 'csSentChange' },
  { kind: 'custstock', action: 'requestCustCancel',  label: '申请取消',   states: ['wenxi_pending'],    roles: { guest: 'co' }, when: 'csSentFree' },
  { kind: 'custstock', action: 'requestCustPause',   label: '申请暂停',   states: ['wenxi_pending', 'keeper_confirm'], roles: { guest: 'co' }, when: 'csWorkedFree' },
  // 库管处理客户的改单 / 变更 / 取消 / 暂停（入库改了规格的要公司领导）；F6：同意变更后第 1 版作废中 →「现场已停用」→ 导出新版
  { kind: 'custstock', action: 'reviewCustChange',   label: '处理改单',   states: ['pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', boss: 'top', admin: 'any' }, when: 'csChangeReviewer' },
  { kind: 'custstock', action: 'stopNotice',         label: '现场已停用', states: ['wenxi_pending'],    roles: { keeper: 'any', admin: 'any' }, when: 'csNoticeVoiding' },
  { kind: 'custstock', action: 'exportNoticeV2',     label: '导出新版',   states: ['wenxi_pending'],    roles: { keeper: 'any', admin: 'any' }, when: 'csNoticeVoided' },
  // 2026-09-25 审核 5i F5 暂停 P-1 / P-2：同意暂停后「现场已暂停」；暂停了以后三个处理决定（恢复执行 / 按现场已完成的改 / 整车取消）
  { kind: 'custstock', action: 'pauseOnSite',        label: '现场已暂停', states: ['wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' }, when: 'csPauseAgreed' },
  { kind: 'custstock', action: 'resumeOnSite',       label: '恢复执行',   states: ['wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' }, when: 'csPaused' },
  { kind: 'custstock', action: 'pauseRevise',        label: '按现场已完成的改', states: ['wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' }, when: 'csPaused' },
  { kind: 'custstock', action: 'pauseCancel',        label: '整车取消',   states: ['wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' }, when: 'csPaused' },
  // 2026-09-24 第 6 批 D1（审核 #249）：批次不明补认——已完成的出库、标了批次不明的
  { kind: 'custstock', action: 'fixBatchUnknown',    label: '补认批次',   states: ['completed'],        roles: { keeper: 'any', admin: 'any' }, when: 'csBatchUnknown' },
  // ---- 提货计划（plans）----
  // 认领池：谁确认归谁。运维顶班（isSales 含运维，d153 核出）
  { kind: 'plan', action: 'confirmPlan',        label: '确认客户计划', states: ['to_submit'],        roles: { sales: 'any', admin: 'any' } },
  { kind: 'plan', action: 'rejectCustomerPlan', label: '退回客户',     states: ['to_submit'],        roles: { sales: 'any', admin: 'any' } },
  { kind: 'plan', action: 'reviewPlan',         label: '审批计划',     states: ['pending_approval'], roles: { boss: 'unit', admin: 'any' }, when: 'notIssuingNotOvHold' },   // 2026-09-26 70c ②：出单中的锁价单不出批准按钮；2026-09-27 79 §2.5：转运维核实（ovHold）的也不出
  { kind: 'plan', action: 'markPlanExported',   label: '导出提货单',   states: ['keeper_export'],    roles: { keeper: 'any', admin: 'any' } },
  // 2026-09-23 待办 C1（规格-C1 §2.2）：详情页钉底栏按 acts 出按钮——客户 / 提交人这几样也进表。范围照各动作服务端原有的闸逐字对：
  //   cancelMyPlan  = actCancelMyPlan 的 where _openid in coIn(me)（谁提的谁撤，客户按公司）
  //   applyPlanWithdraw = 客户按公司、业务经理名下或本人提的、运维顶班；已有待批申请 / 已开销售结算的不给（when）
  //   resubmitPlan  = actResubmitPlan 的 mine（客户按公司、本人提的、业务经理名下、运维）
  //   issuePickup   = ownsLock（客户按公司、本人提的、业务经理名下、运维），只锁货单（when）
  { kind: 'plan', action: 'cancelMyPlan',       label: '撤回',         states: ['to_submit'],        roles: { guest: 'co', sales: 'co', keeper: 'co', boss: 'co', purchase: 'co', wenxi: 'co', admin: 'co' } },
  { kind: 'plan', action: 'applyPlanWithdraw',  label: '申请撤回',     states: ['pending_approval', 'keeper_export', 'approved'], roles: { guest: 'co', sales: 'mine', admin: 'any' }, when: 'noWithdrawReq' },
  { kind: 'plan', action: 'resubmitPlan',       label: '改了重提',     states: ['rejected'],         roles: { guest: 'co', sales: 'mine', keeper: 'self', boss: 'self', purchase: 'self', wenxi: 'self', admin: 'any' } },
  { kind: 'plan', action: 'issuePickup',        label: '去提货',       states: ['approved'],         roles: { guest: 'co', sales: 'mine', keeper: 'self', boss: 'self', purchase: 'self', wenxi: 'self', admin: 'any' }, when: 'isLockedPriced' },
  // 2026-11-07 问734 先锁量后定价：待定价的锁货单只有「补价」（提的人、名下业务经理、运维）；补价后「待确认价」只给领导「确认价」（不再核减库存）
  { kind: 'plan', action: 'fillPlanPrice',      label: '补价',         states: ['approved'],         roles: { guest: 'co', sales: 'mine', admin: 'any' }, when: 'lockPricePending' },
  { kind: 'plan', action: 'confirmPlanPrice',   label: '确认价',       states: ['approved'],         roles: { boss: 'unit', admin: 'any' }, when: 'lockPriceConfirming' },
  // ---- 出入库单（orders）----
  { kind: 'order', action: 'uploadWenxiBill',   label: '传库房出库单', states: ['wenxi_pending', 'keeper_confirm', 'exception'], roles: { wenxi: 'any', admin: 'any' } },  // 传齐后库管确认前仍可补传/换；2026-09-24 4-2：标了异常照样能传（现场事实先留，事后只能记）
  { kind: 'order', action: 'keeperConfirmBill', label: '确认实发',     states: ['keeper_confirm'],   roles: { keeper: 'any', admin: 'any' } },
  // 2026-09-24 第 3-4 批 4-2（C8 覆盖出库单）：出库单也能标异常（docKind:'order'），闻喜库核实、待库管确认两步
  { kind: 'order', action: 'markCustException',  label: '标为异常',       states: ['wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' } },
  { kind: 'order', action: 'clearCustException', label: '解除异常',       states: ['exception'],        roles: { keeper: 'any', admin: 'any' } },
  { kind: 'order', action: 'returnForMore',      label: '退回补充',       states: ['keeper_confirm'],   roles: { keeper: 'any', admin: 'any' } },   // 2026-09-24 4-1：按车退给闻喜库重拍
  // 2026-09-25 审核 5d 存疑 1：出库单也接 4-8 两条出路（结束重拍 / 接受缺证），和客户存货同一套
  // 2026-09-27 E-4 §三 1：出库单的结束重拍只在单上有在办重拍（agreed / pending）时给，同 api endRetakeOrder
  { kind: 'order', action: 'endRetake',          label: '结束重拍',       states: ['wenxi_pending', 'keeper_confirm'], roles: { keeper: 'any', admin: 'any' }, when: 'liveRetakeNoGap' },
  { kind: 'order', action: 'acceptGap',          label: '接受缺证',       states: ['keeper_confirm'],   roles: { boss: 'top', admin: 'any' }, when: 'gapPending' },
  { kind: 'order', action: 'issueSaleBill',     label: '开销售结算单', states: ['settle_pending'],   roles: { sales: 'own', admin: 'any' } },
  // 2026-09-23 待办 3.3 第二类（审核定）：核实到货是状态以外的一个标记（verified），用 when 补判；服务端对出库单同样拒
  // 2026-09-24 C2 批 1-3（C10 10-4）：出入库单「申请修改 / 作废 / 改吨数价格」进表——前端按 qOrderDoc 回的 acts 出按钮，和服务端 tableGate 同一个判定；
  // 入库单归库管 / 物采 / 运维，出库直发单归业务经理（自己名下）/ 库管 / 运维（when applyByMode）；作废的单只能申请恢复（状态 canceled 也在内）
  { kind: 'order', action: 'applyRequest',      label: '申请修改',     states: ['keeper_export', 'wenxi_pending', 'keeper_confirm', 'settle_pending', 'purchase_settle', 'completed', 'canceled', 'exception'],   /* 2026-09-24 4-2：异常期间照样能申请修改 / 作废（规格-C8 §四） */ roles: { sales: 'own', keeper: 'any', purchase: 'any', admin: 'any' }, when: 'applyByMode' },
  // 2026-09-25 审核 5bp 第 68 条：领导的这三个写动作按单位拦（原来只判 isBoss，分公司领导拿别单位单号就能改库）
  { kind: 'order', action: 'waiveWb',           label: '放行盖章出库单', states: ['keeper_export', 'wenxi_pending', 'keeper_confirm', 'settle_pending', 'completed', 'exception'],   /* 5cg：去掉待采购结算（入库单那一段，服务端只放销售出库） */ roles: { boss: 'unit', admin: 'any' } },
  { kind: 'order', action: 'sealTodo',          label: '封账关闭',     states: ['keeper_export', 'wenxi_pending', 'keeper_confirm', 'settle_pending', 'purchase_settle', 'completed', 'canceled', 'exception'], roles: { boss: 'unit', admin: 'any' } },   // 已作废的照收、记进「跳过」
  { kind: 'order', action: 'resealOrder',       label: '重新封账',     states: ['keeper_export', 'wenxi_pending', 'keeper_confirm', 'settle_pending', 'purchase_settle', 'completed', 'canceled', 'exception'], roles: { boss: 'unit', admin: 'any' } },   // isBoss 含运维
  { kind: 'order', action: 'verifyOrder',       label: '核实到货',     states: ['purchase_settle', 'completed'], roles: { keeper: 'any', admin: 'any' }, when: 'inUnverified' },
  // ---- 申请（requests）----
  { kind: 'request', action: 'reviewRequest',   label: '审批申请',     states: ['pending_approval'], roles: { boss: 'signer', admin: 'any' } },
  { kind: 'request', action: 'cancelRequest',   label: '撤回申请',     states: ['pending_approval'], roles: { boss: 'self', admin: 'self', keeper: 'self', purchase: 'self', sales: 'self', guest: 'self' } }
];

// 规则上的附加条件（状态表达不了的单据标记）。前后端同一份
// 2026-09-24 第 5 批 F6：通知单当前版的状态（最后一版；新版生成了还没转闻喜库的 draft 不算当前版）。老单没有版本表：导出过就当第 1 版有效
function csNoticeSt(doc) {
  const ns = ((doc && doc.notices) || []).filter(function (n) { return n && n.status !== 'draft'; });
  if (ns.length) return String(ns[ns.length - 1].status || '');
  return doc && (doc.exported === true || doc.noticeGenerated === true) ? 'active' : '';
}
// 2026-09-27 70d ①（审核 5di）：出单中＝issuing 且还没有单号（和 api occupiesStock 同一口径）；单已出成、标记没清掉的不堵撤回 / 改单
function stuckIssuing(doc) { return !!doc && doc.issuing === true && !doc.orderId; }
const WHEN = {
  inUnverified: function (doc) { return !!doc && doc.mode !== 'out' && doc.verified !== true && doc.voided !== true; },   // 入库 / 直发、还没核实、没作废
  // 2026-09-23 待办 C1：withdrawPending / saleSettled 由服务端读的时候挂上（qPlanDoc / myPlans），没挂就按没有算——服务端动作自己还会再拦
  noWithdrawReq: function (doc) { return !!doc && doc.withdrawPending !== true && !doc.withdrawReq && doc.saleSettled !== true && !stuckIssuing(doc); },   // 2026-09-26 70c ②：出单中不给；2026-09-27 70d ①：只认没出成单的
  notIssuing: function (doc) { return !!doc && !stuckIssuing(doc); },   // 2026-09-26 70c ②；2026-09-27 70d ①：已出成单（有 orderId）、只是标记没清的不算出单中
  notOvHold: function (doc) { return !!doc && !doc.ovHold; },   // 2026-09-27 79 §2.5
  notIssuingNotOvHold: function (doc) { return !!doc && !stuckIssuing(doc) && !doc.ovHold; },
  csNotAccepted: function (doc) { return !!doc && doc.applyAccepted !== true; },   // 2026-09-26 56d ②
  isLocked: function (doc) { return !!doc && doc.status === 'locked'; },
  isLockedPriced: function (doc) { return !!doc && doc.status === 'locked' && doc.priceState !== 'pending' && doc.priceState !== 'confirming'; },   // 问734：待定价、待确认价的不给「去提货」
  lockPricePending: function (doc) { return !!doc && doc.status === 'locked' && doc.priceState === 'pending'; },
  lockPriceConfirming: function (doc) { return !!doc && doc.status === 'locked' && doc.priceState === 'confirming'; },
  csInbound: function (doc) { return !!doc && doc.direction === 'in'; },   // 5.4：改库区只对入库
  csMismatchNoNote: function (doc) { return !!doc && doc.mismatch === true && !doc.confirmNote; },   // F1 返修
  gapPending: function (doc) { return !!doc && doc.gapPending === true; },   // 2026-09-24 4-8
  noGapPending: function (doc) { return !!doc && doc.gapPending !== true; },
  liveRetakeNoGap: function (doc) { return !!doc && doc.gapPending !== true && (Array.isArray(doc.retakes) ? doc.retakes : []).some(function (x) { return !!x && (x.status === 'agreed' || x.status === 'pending'); }); },   // 2026-09-27 E-4 §三 1
  csRetakePending: function (doc) { return !!doc && (Array.isArray(doc.retakes) ? doc.retakes : []).some(function (x) { return !!x && x.status === 'pending'; }); },   // 2026-09-27 E-4 §九
  // 2026-09-24 第 5 批 F5 / F6：现场动没动（闻喜库传过资料）、有没有在办的改单、通知单当前版在不在作废中
  // 在等的就是改单 / 变更本身：客户可以再改一版（上一版标「已被替换」）
  csNoOtherChange: function (doc) { return !!doc && (!doc.changePending || doc.changePending.kind === 'apply'); },
  csSentChange: function (doc) { return !!doc && (!doc.changePending || doc.changePending.kind === 'request') && !(doc.wenxiBills || []).length && ['voiding', 'void'].indexOf(csNoticeSt(doc)) < 0; },
  csSentFree: function (doc) { return !!doc && !doc.changePending && !(doc.wenxiBills || []).length && ['voiding', 'void'].indexOf(csNoticeSt(doc)) < 0; },
  csWorkedFree: function (doc) { return !!doc && !doc.changePending && !doc.pauseAgreed && (doc.status === 'keeper_confirm' || (doc.wenxiBills || []).length > 0); },   // 2026-09-25 5i：暂停在办的不能再申请暂停
  csPauseAgreed: function (doc) { return !!doc && !!doc.pauseAgreed && !doc.paused; },
  csPaused: function (doc) { return !!doc && !!doc.pauseAgreed && !!doc.paused; },
  csChangeReviewer: function (doc, me) { const c = doc && doc.changePending, r = me && me.role; return !!c && (r === 'admin' || (c.needBoss ? r === 'boss' : r === 'keeper')); },
  csBatchUnknown: function (doc) { return !!doc && doc.direction === 'out' && doc.batchUnknown === true; },
  csNoticeVoiding: function (doc) { return csNoticeSt(doc) === 'voiding'; },
  csNoticeVoided: function (doc) { return csNoticeSt(doc) === 'void' && doc.cancelAgreed !== true; },
  // C10 10-4：物采只管入库单，业务经理只管出库 / 直发单（同 api actApplyRequest 的岗位 × 单据类型闸）
  applyByMode: function (doc, me) { if (!doc) return false; const r = me && me.role; return r === 'purchase' ? doc.mode === 'in' : (r === 'sales' ? doc.mode !== 'in' : true); }
};
function ids(me) { return [me && me._openid, me && me.oldOpenid, me && me.uid].concat((me && Array.isArray(me.retiredOpenids)) ? me.retiredOpenids : []).filter(Boolean).map(String); }   // 2026-09-26 审核 5cu 53b ①：换绑退役的旧微信（retiredOpenids）也算本人，旧单仍是他的；解除记的 revokedOpenids 不认
function scopeOk(scope, me, kind, doc) {
  if (scope === 'any') return true;
  // 2026-09-24 隔离返修单 1：top —— 只公司领导（所属单位是「公司领导」或没填），分公司领导一律不行；不看单据
  if (scope === 'top') return OU.isFullUnit(me && me.orgUnit);
  if (scope === 'unit') {   // 2026-09-23 待办 1.7：同 api unitScope / inUnit
    const mu = String((me && me.orgUnit) || '');
    if (OU.isFullUnit(mu)) return true;
    if (doc && doc.mode === 'in') return false;   // 2026-10-02 待办 1.7 补丁乙第 3 条（审核 10-02，76675f9，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）：入库单一律归公司领导，同 api docUnit
    return String((doc && doc.orgUnit) || '公司领导') === mu;
  }
  // 2026-09-26 审核 5dy 53e V1：业务经理「名下」先认服务端下发的 mine（换绑退役、老库搬来的旧微信，前端拿不到那几个 openid）；没下发的照原逻辑
  if (scope === 'own') return me.role !== 'sales' || (!!doc && (typeof doc.mine === 'boolean' ? doc.mine : (!!doc.salesOpenid && ids(me).indexOf(String(doc.salesOpenid)) >= 0)));
  // 2026-09-24 返修 21：申请交接后按 decider 认人（接手人能撤，原人不能）
  if (scope === 'self' && kind === 'request' && doc && doc.decider) return ids(me).indexOf(String(doc.decider)) >= 0;
  if (scope === 'self') return !!doc && ids(me).indexOf(String(doc._openid || doc.customerOpenid || '')) >= 0;
  // 2026-09-23 待办 C1：co —— 客户按公司（同 api coIds：服务端请求开头给客户挂好 me._coIds）；非客户没有 _coIds，等同 self
  // 2026-09-23 I8 根治：单上有 companyKey 的只认它（提交当时的公司，和人现在在哪家无关）；老单没有的照旧按提交人认（同 api coDocOk）
  if (scope === 'co') {
    if (!doc) return false;
    if (typeof doc.companyKey === 'object' && doc.companyKey && me && me.role === 'guest') return false;   // 2026-09-24 隔离返修（r95_hash）：哨兵（业务经理录的）客户一律认不上
    if (doc.companyKey && me && me.role === 'guest') { const mk = String(me._coKey || me.companyKey || ''); return mk.charAt(0) !== '#' && String(doc.companyKey) === mk; }
    return ((me && me._coIds) || ids(me)).map(String).indexOf(String(doc._openid || doc.customerOpenid || '')) >= 0;
  }
  // mine —— 业务经理：名下（own）或本人提的（self）；其他岗位同 self
  if (scope === 'mine') return scopeOk('self', me, kind, doc) || (me.role === 'sales' && scopeOk('own', me, kind, doc));
  if (scope === 'signer') return !!doc && (doc.signers || []).some(function (s) { return s && ids(me).indexOf(String(s.openid)) >= 0; });
  return false;
}
function rule(kind, action) {
  for (let i = 0; i < RULES.length; i++) if (RULES[i].kind === kind && RULES[i].action === action) return RULES[i];
  return null;
}
// 能不能做：me 服务端身份；kind / doc 业务和单据；action 动作名；ctx 传给 state12（如 { wbDone }）
function can(me, kind, doc, action, ctx) {
  const r = rule(kind, action);
  if (!r || !me || !doc) return false;
  const scope = r.roles[me.role];
  if (!scope) return false;
  const st = ST.of(kind, doc, ctx);
  if (!st || r.states.indexOf(st.code) < 0) return false;
  if (r.when && !(WHEN[r.when] && WHEN[r.when](doc, me))) return false;
  return scopeOk(scope, me, kind, doc);
}
// 这张单当前这个人能做哪些（页面按钮用）
function actionsFor(me, kind, doc, ctx) {
  return RULES.filter(function (r) { return r.kind === kind && can(me, kind, doc, r.action, ctx); })
    .map(function (r) { return { action: r.action, label: r.label }; });
}

// 2026-09-23 1.11 口径对齐（审核第 8 条）：入口给不给，也从这张表推——这个岗位在这类业务里有没有一条动作、
// 按它的范围够得着一张「没写单位」的单（客户存货没有单位，归公司领导）。分公司领导 reviewCustStock 是 unit，够不着 → 入口不给
function entryOk(me, kind) {
  if (!me || !me.role) return false;
  return RULES.some(function (r) { return r.kind === kind && r.roles[me.role] && scopeOk(r.roles[me.role], me, kind, {}); });
}
// 2026-09-24 渲染复核第五批 5-2（审核）：人员类动作也进这张表，前端按钮、服务端拦截同一个判定。
// top = 公司领导（没填单位或「公司领导」）；分公司 / 科室领导不能删人（D9，I8 返修 6）
// 2026-09-24 口径审查（§98 复核 1）：对象是领导或闻喜库的，只有运维能删（原来只在服务端单写一句）——adminOnlyTargets，前后端同一个判定
// 2026-09-24 返修 20（审核 5e-20）：F10 的交接 / 停用 / 强停 / 设代办也登记进来——
//   对象是领导或闻喜库的只有运维能办；强停不能对客户（客户主账号只由运维办，规格 1.4）；
//   分公司领导不能让任何人变 retired（离职交接、停用、强停都不行，同 I8 返修 6「分公司领导不能删人」），只能对本单位非领导员工换岗 / 换单位交接、设代办（unit：本单位由服务端再核）
const USER_ACTS = { removeUser: { admin: 'any', boss: 'top', adminOnlyTargets: ['boss', 'wenxi'] },
  handoverUser: { admin: 'any', boss: 'unit', adminOnlyTargets: ['boss', 'wenxi'] },
  retireUser: { admin: 'any', boss: 'top', adminOnlyTargets: ['boss', 'wenxi'] },
  forceRetire: { admin: 'any', boss: 'top', adminOnlyTargets: ['boss', 'wenxi', 'guest'] },
  setAway: { admin: 'any', adminOnlyTargets: ['boss', 'wenxi'] } };   // 问1004-61（审核裁）：休假代办只有运维能设，领导不再按单位放行
function userActOk(me, action, target) {
  const A = USER_ACTS[action];
  const sc = me && A && A[me.role];
  if (!sc || me.role === 'adminOnlyTargets') return false;
  if (target && A.adminOnlyTargets && A.adminOnlyTargets.indexOf(target.role) >= 0 && me.role !== 'admin') return false;
  if (target && me && target._id !== undefined && me._id !== undefined && String(target._id) === String(me._id) && action !== 'removeUser') return false;   // 返修 20：不能对自己办
  if (sc === 'top') return OU.isFullUnit(me.orgUnit);
  return sc === 'any' || sc === 'unit';
}
// 2026-09-24 隔离返修 8（审核）：只读汇总类接口的范围也登记在这张表（服务端按它筛、d153 按它测）。
// qSaleInvoiceDone：已回填销项发票——业务经理本人名下（own）、领导按单位（unit）、运维全部；库管、物采不在表里＝看不到
const READS = { qSaleInvoiceDone: { kind: 'order', roles: { sales: 'own', boss: 'unit', admin: 'any' } },
  // 2026-09-24 隔离复核（审核）：经营报告里全公司口径的两块，只公司领导（没填单位的老领导同）和运维——服务端分发处按表再拦一道
  qBatchPnl: { kind: 'report', roles: { boss: 'top', admin: 'any' } },
  qTrace: { kind: 'report', roles: { boss: 'top', admin: 'any' } } };
function readRoleOk(me, action) { return !!(me && READS[action] && READS[action].roles[me.role]); }
function readOk(me, action, doc) {
  const r = READS[action]; const sc = me && r && r.roles[me.role];
  return !!sc && scopeOk(sc, me, r.kind, doc);
}
// 2026-09-27 第 68b 条（规格-68b，审核 5cg）：预付额度页「记一笔 / 删除 / 改额度」谁能做——运维，或没有单位范围的领导（所属单位空或「公司领导」）；
// 服务端 addFundBatch / delFundBatch / setFundLimit 同口径（unitScope），页面拿它决定三处渲不渲染，不摆点了必被拒的按钮
// 2026-10-11 用户定：额度看和改同一判据——运维，或公司级领导（boss 且 FULL_UNITS）；运维看和改都放开，别的岗位照旧关（服务端 fundSeeOk 同句）
function fundSeeOk(me) { return !!me && (me.role === 'admin' || (me.role === 'boss' && OU.isFullUnit(me.orgUnit))); }
function fundEditOk(me) { return fundSeeOk(me); }
// 问736（11-07 用户令）：额度只「看」再放开业务经理（自营账）；改、审仍只 fundEditOk（两类领导＋运维）
function fundViewOk(me) { return fundSeeOk(me) || (!!me && me.role === 'sales' && !OU.isConsignUnit(String(me.orgUnit || ''))); }
module.exports = { fundSeeOk: fundSeeOk, fundEditOk: fundEditOk, fundViewOk: fundViewOk, RULES: RULES, WHEN: WHEN, can: can, actionsFor: actionsFor, rule: rule, scopeOk: scopeOk, entryOk: entryOk, USER_ACTS: USER_ACTS, userActOk: userActOk, READS: READS, readRoleOk: readRoleOk, readOk: readOk, csNoticeSt: csNoticeSt };   // scopeOk：服务端读表拦截用（3.4）
