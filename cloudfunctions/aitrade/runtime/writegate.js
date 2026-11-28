// 生成文件，禁止手改：正本 shared/writegate.js，由 tools/build_aitrade_runtime.py 生成。正本 sha256 867461818650234733138baf468a33694db3cd3ad787b90815659427a96ad68a
// 2026-10-10 T 路（Codex 终审 P1-2）：共同停写闸。api / settle / aitrade / export 四个入口共用这一份正本。
// 开关文档：switches 集合 _id 'entry'
//   { paused: true }                 钱、库存、身份、AI 业务写 全部停（读、现场事实、现场作业账号的作业、非敏感写照常）
//   { pause: { 动作名: true } }      清单里任一敏感写单停（export 用 export_<类型>）
//   集合或文档不存在 ＝ 不停；开关读不到（除集合不存在外的任何错）＝ 停并留日志；不缓存，每次现读，改了当场生效
// 默认停：动作先查 TABLE 归类，归到 read / fact / safe / keep 的才放行；没登记的新动作按敏感处理，全停时也被停住（静态演练 d1741 逐个核）。
// 关 newGate 开关不等于全停：它只管旧前端的写入口回「请更新」或「系统维护中」，新前端的敏感写不受它影响（d1742 证）。
// 被停时调用方在读库、取号、写日志之前回「系统维护中，稍后再试」，零业务副作用。
var MSG = '系统维护中，稍后再试';
var ABSENT_CODE = -502005;   // 只认集合不存在的错误码，不按文字模糊匹配

// 类别：money 钱｜stock 库存（含占用、更正、作废、寄存、单位寄存货、直发）｜identity 身份｜ai AI 业务写｜
//       fact 现场事实（现场凭证留存）｜keep 现场作业账号的作业｜safe 非敏感写｜read 读
var EXEMPT = { read: 1, fact: 1, keep: 1, safe: 1 };

var API = {
  // 非敏感写与读（非 q/my/list 前缀的读）
  me: 'read', getConfig: 'read', pendingUsers: 'read', activeUsers: 'read',
  login: 'safe', logout: 'safe', markNoticeRead: 'safe', seenIntent: 'safe', markBinder: 'safe', unmarkBinder: 'safe',
  setWriteOpen: 'safe', auditMissDone: 'safe', setRemindCfg: 'safe', setPlanCols: 'safe', savePlanDraft: 'safe', delPlanDraft: 'safe', logTriDiff: 'safe', markPolicy: 'safe', submitRuleDraft: 'safe', reviewRuleDraft: 'safe',
  // 2026-10-18 AI 页第二批：只删本人 AI 记住的、只存本人提醒偏好（ai_memory 自己的集合），无业务副作用
  delAiMem: 'safe', aiMemOp: 'safe', setAiRemindPref: 'safe',
  // 2026-10-23 问088 L425：客户档案，只写 ai_cust_profile（本人记的偏好、常提量、上次价），无业务副作用
  custProfile: 'safe',
  // 2026-10-16 Z03 甲：单位改名迁移，只运维。必须在「全停」期间能跑（改名流程＝先停写入、再迁移），所以同 setWriteOpen 归运维豁免；动作内只认 admin
  migrateOrgRename: 'safe',
  // 现场事实：车辆照片留存（其余现场事实由调用方传入，见 stopped 的 opts.fact / opts.keep）
  carMedia: 'fact',
  // REQ_FACT 七个（api 里 reqBegin 的现场事实名单）：现场拍照、上传、确认、报差异，全停时照常
  uploadWarehouseBill: 'fact', keeperConfirmBill: 'fact', confirmCustStock: 'fact', reportDiff: 'fact', verifyOrder: 'fact', noteCustMismatch: 'fact',
  // 闻喜库作业（WENXI_ALLOW）：收任务、拍四单据、申请重传、撤回申请、结果未明转核实；闻喜库代码零差异，全停时照常
  uploadWenxiBill: 'keep', applyRetake: 'keep', cancelRetake: 'keep', reqVerifyOpen: 'safe',
  // 钱：额度、预付、结算、回款、开票、价格加价、封账、对账异常、请求核实判定
  addFundBatch: 'money', delFundBatch: 'money', setFundLimit: 'money', savePrices: 'money', deletePrices: 'money',
  settleItem: 'money', unsettleOrder: 'money', settleSale: 'money', confirmLossSettle: 'money', settleSaleBatch: 'money', unsettleSale: 'money',
  markSaleInvoice: 'money', markSaleInvoiceBatch: 'money', submitInvApply: 'money', issueSaleBill: 'money', waiveWb: 'money', unwaiveWb: 'money',
  sealTodo: 'money', unsealTodo: 'money', resolveReconException: 'money', openIntent: 'money',
  reqVerifyDecide: 'money', reqVerifyWithdraw: 'money',
  // 库存：入库出库直发、更正作废、占用、提货计划、客户存货、单位寄存货、差异、暂停恢复
  addOrder: 'stock', fixOrderRows: 'stock', reviewInboundHold: 'stock', resealOrder: 'stock', relinkPlan: 'stock', fixJH003: 'stock',
  auditDupCode: 'stock', fixBatchUnknown: 'stock', saveMillStock: 'stock', applyRequest: 'stock', cancelRequest: 'stock',
  reviewRequest: 'stock', ackActualAlert: 'stock', reviewRetake: 'stock', endRetake: 'stock', sweepNow: 'stock',
  repairPlanState: 'stock', mergeCustName: 'stock', transferSalesOwner: 'stock', cannotFixSales: 'stock', acceptGap: 'stock',
  pauseOnSite: 'stock', resumeOnSite: 'stock', pauseRevise: 'stock', pauseCancel: 'stock', repairCustLedger: 'stock',
  fixCustZone: 'stock', clearCustException: 'stock', markCustException: 'stock', returnForMore: 'stock', stopNotice: 'stock',
  exportNoticeV2: 'stock', exportCustStock: 'stock', cancelCustStock: 'stock', submitCustStock: 'stock', reviewCustStock: 'stock',
  applyCustChange: 'stock', requestCustChange: 'stock', requestCustCancel: 'stock', requestCustPause: 'stock', reviewCustChange: 'stock',
  openManual: 'stock', resolveDiff: 'stock', withdrawCustApply: 'stock', resumeCustApply: 'stock',
  submitPlan: 'stock', updateMyPlan: 'stock', resubmitPlan: 'stock', cancelMyPlan: 'stock', confirmPlan: 'stock',
  rejectCustomerPlan: 'stock', applyPlanChange: 'stock', applyPlanWithdraw: 'stock', reviewPlan: 'stock', issuePickup: 'stock',
  markPlanExported: 'stock', savePlanTrucks: 'stock', fillLockTrucks: 'stock', fillPlanPrice: 'stock', confirmPlanPrice: 'stock',
  submitUnitIn: 'stock', submitUnitOut: 'stock', checkUnitIn: 'stock', returnUnitIn: 'stock', confirmUnitIn: 'stock', cancelUnitIn: 'stock',
  resubmitUnitIn: 'stock', resubmitUnitOut: 'stock', reviewUnitOut: 'stock', cancelUnitOut: 'stock', exportUnitOut: 'stock',
  confirmUnitOut: 'stock', proposeUnitOpening: 'stock', proposeUnitFix: 'stock', reviewUnitFix: 'stock', reportUnitDiff: 'stock',
  resolveUnitDiff: 'stock', reviewUnitDiff: 'stock', proposeUnitClose: 'stock', reviewUnitClose: 'stock', proposeUnitRetake: 'stock',
  reviewUnitRetake: 'stock', confirmUnitQty: 'stock',
  // 身份：注册、绑手机、角色、单位、公司、白名单、交接
  register: 'identity', bindPhone: 'identity', bindTicket: 'identity', cancelJoin: 'identity', setUserRole: 'identity', clearGuestOrgUnit: 'identity',
  removeUser: 'identity', resetPwd: 'identity', retireUser: 'identity', retireUsers: 'identity', forceRetire: 'identity',
  reviewUser: 'identity', reviewCompanyJoin: 'identity', removeCompanyStaff: 'identity', setCompany: 'identity',
  applyProfile: 'identity', applyOrgProfile: 'identity', adminBindUser: 'identity', adminUnbindUser: 'identity',
  requirePhoneReverify: 'identity', handoverUser: 'identity', setAway: 'identity', endAway: 'identity',
  retryReassign: 'identity', reassignOne: 'identity',
  // 2026-10-17 外部单位寄存：名册与费率、账单属钱／库存口径；绑定外部账号属身份。全停时一律拒（方案第九节）
  saveExtConsignor: 'stock', bindExtUser: 'identity', extApprovePlan: 'stock', extRejectPlan: 'stock',   // 2026-10-25 W14 外部领导批准、驳回本货主的计划
  setExtFeeRate: 'money', genExtFeeBill: 'money', issueExtFeeBill: 'money', markExtFeePaid: 'money', voidExtFeeBill: 'money',
  addArPay: 'money', adjustAr: 'money', setArTerm: 'money', setCustLimit: 'money', addCustPay: 'money', setCustMgr: 'stock',   // 客户档（问641／问597）：赊销额度、记打款是钱；指定客户负责业务经理与 transferSalesOwner 同属归属，全停时一律拒
   addArFollow: 'safe', confirmArStatement: 'safe'   // 2026-11-03 问451 应收：回款、调整、账期是钱；催收记录只落 ar_follow，非敏感
};

// settle：识别、解析、查库存只读；下面四个写单据、一个写对账异常待办
var SETTLE = {
  sniff: 'read', lookupStock: 'read', ocrPrice: 'read', priceParse: 'read', ocrMill: 'read', shipParse: 'read', parse: 'read',
  invoiceParse: 'read', planParse: 'read', outParse: 'read', ocrSaleQuote: 'read', saleQuoteParse: 'read', ocrSaleInvoice: 'read',
  saleInvoiceParse: 'read', ocrOutBill: 'read', create: 'read', outImport: 'read',   // create / outImport 已下线，原样回「已停用」
  shipImport: 'stock', apply: 'money', invoiceApply: 'money', invoiceUnapply: 'money', warehouseRecon: 'stock',
  invoiceOverdue: 'read', ioBatches: 'read', ioExport: 'read',   // 问906 超期未开票只读；问600 集采出入库单：批次列表只读，导出只生成 xlsx 传临时文件＋留操作日志，不写单据
  stmtSniff: 'read', stmtExport: 'read', stmtRecon: 'read', stmtLog: 'stock'   // 问162-03：对账单逐行对（读）与记入差异（写对账异常记录）
};

// aitrade：只读与个人设置照常；其余写（决策、指派、反馈、关联、需求、报价、核实、扫描）算 AI 业务写。技术设置留给运维，出事时要能关 AI
var AITRADE = {
  tradeConfig: 'read', tradeList: 'read', tradeDetail: 'read', tradeRequestStatus: 'read', tradeResults: 'read', tradeAsk: 'read',
  tradeWatchList: 'read', tradeWatchRead: 'read',   // J05 规格低于阈值提醒：读本人规则与提醒记录
  tradeOutcomeBook: 'read', tradeOutcomeDetail: 'read',   // 2026-10-17 N09 建议结果账：只读（全停时照看）
  tradeMarkRead: 'safe', tradeSavePreference: 'safe', tradeSaveConfig: 'safe', tradeReqVerifyOpen: 'safe',
  tradeWatchSave: 'safe',   // J05 只写本人的提醒规则（令牌＋版本号），无业务副作用，与 tradeSavePreference 同类
  tradeWatchRenew: 'safe',   // 问088补 L330 续盯：只把本人盯库存规则的有效期顺延，令牌＋版本号，同 tradeWatchSave
  tradeDecide: 'ai', tradeAssign: 'ai', tradeFeedback: 'ai', tradeLinkBusiness: 'ai', tradeSaveDemand: 'ai', tradeSaveQuote: 'ai',
  tradeVerifyOpen: 'ai', tradeRunScan: 'ai',
  aiTradeTick: 'ai'   // 定时扫描与发送：全停时整轮跳过
};

// export：按导出类型归类。只有两种会写业务单据（到货通知单打已导出戳、客户存货通知单推进状态）
var EXPORT = {
  flow: 'read', pickup: 'read', outbill: 'read', inbill: 'read', salebill: 'read', salebilldata: 'read', jtoutbill: 'read',
  finrecon: 'read', tracks: 'read', ledger: 'read', settle: 'read', sfc: 'read', binder: 'read', unitrecon: 'read',
  report: 'read', batchpnl: 'read', oprreport: 'read',   // report／batchpnl 已写死拒绝；oprreport（问205 运营报告）失败关闭、只读，问495 补登
  ar: 'read',   // 2026-11-03 问451 应收台账导出：只读 ar_entries／ar_follow，集采、本部专用
  listx: 'read',   // 2026-10-15 E04 列表页导出：数据从 api 同名读接口以本人身份取，只读
  arrival: 'stock', custstocknotice: 'stock'
};

// ai：只写 AI 自己的集合（aiColl 白名单，d1741 核），没有业务副作用；定时批量同理
var AI = {
  aiConfig: 'read', aiStats: 'read', aiRunStatus: 'read', aiAudit: 'read', qChecks: 'read', qDoc: 'read', qRisk: 'read', qDaily: 'read',
  aiJobGet: 'read', assistant: 'read', quickList: 'read', qLossRisk: 'read', qRemind: 'read', qRemindTrend: 'read', qLedgerDraft: 'read',
  // 2026-10-16：G04 qPriority 纯程序只读；E05 exportTable 只把回答里签过名的表生成 xlsx 传临时文件；exportDo 以本人身份调 export 云函数，写单据的类型（到货通知单／客户存货通知单）由 export 的停写闸自己拦
  // 2026-10-18 C035（bd4c0ac8）：upTicket 只按本人 openid 算上传路径（目录＋本人段），不读库、不写库，归读；10-19 修红补登记
  upTicket: 'read',
  // 2026-10-25 红基线（致红 问088补 L317 aiErrByEid、问094-8-04 qReportInsight 两个新 ai 动作漏登记）：aiErrByEid 只读按错误编号查步骤；qReportInsight 读周报快照出三句、只往 AI 自己的 aichecks 集合存一份缓存（aiColl 白名单，存不上不影响本次），无业务副作用，归非敏感写。
  qReportCheck: 'read',   // 问205-15 问162-02 报告核数：读上传文件、读周报现算快照，只出稿，不写任何集合
  aiErrByEid: 'read', qReportInsight: 'safe', qMoneyHint: 'safe', qOprReportAI: 'safe',   // qMoneyHint（问108-P）：同 qReportInsight，只往 aichecks 存缓存
  qPriority: 'read', exportTable: 'read', exportBiz: 'read', exportBrief: 'read', exportDo: 'read', qMine: 'read', qFailList: 'read',   // qFailList（问165）：失败明细只读、不扣额度，仅 boss／admin；问085：P82 我的数（45f43311）只读汇总，复用助手工具、不调模型、不写库
  ping: 'safe', setAiConfig: 'safe', runDaily: 'safe', plateCheck: 'safe', docShadow: 'safe', docConfirm: 'safe', sheetKind: 'safe',
  specNorm: 'safe', approveRisk: 'safe',
  // 问1029-11：工具配置——状态只读；Op（导入版本、发灰度、转全员、回滚）只写 ai_toolcfg／aiconfig（aiColl 白名单），仅运维，出事时要能回滚，所以同 setAiConfig 归运维豁免
  chipTick: 'safe',   // 问629⑤：追问胶囊点击只记 {day,k,at} 进 ai_chip，不碰业务数据（处理函数在 chiptick.js，不可漏登）
  toolCfgOp: 'safe', toolCfgStatus: 'read',
  // 问1093-17 sumReport 程序拼总结（读）；问1093-05 aiProg 只读本人这一问的步骤
  sumReport: 'read', aiProg: 'read',
  // 2026-10-17 N15 历史会话：列表、详情只读，删只删本人 ai_sessions；Q11 点踩只改本人那条留痕
  histList: 'read', histGet: 'read', histDel: 'safe', histArch: 'safe', markBad: 'safe',
  // 问088 L179／L195 记忆提议保存、改一条：只写本人 ai_memory 行，无业务副作用
  memAdd: 'safe', memEdit: 'safe',
  // 问088 L427／L430 内部行情：列表只读；截图识别不写库；采用只写 market_quotes（参考行情，不碰指导价、不动钱和库存）
  marketRefList: 'read', planBatch: 'read', marketShot: 'safe', marketRefAdopt: 'safe',
  // 问908／981 专家观点：列表只读；下架只改 expert_views 状态（外部参考，不碰指导价、不动钱和库存）
  expertList: 'read', expertAdminList: 'read', expertOff: 'safe',
  // 2026-10-17 Q10 混元评测入口（只运维）：状态、错题、详情只读；开考、续考只写 ai_exam_runs（AI 自己的集合，aiColl 白名单）和 ailogs 用量留痕，无业务副作用
  examStatus: 'read', examWrong: 'read', examItem: 'read', examStart: 'safe', examStep: 'safe',
  aiJobRestart: 'safe',   // J09 只作废本人的周报研判断点（aijobs 自己的集合），无业务副作用
  // 2026-10-24 d1741：问088／问089 新增的 26 个 action 逐个读源码归类。写都只落 AI 自己的集合（aiColl 白名单）
  //   纯读：运维质检看板（点踩分诊列表、采纳率、缺口记录 qcGap（问089-5-07，只读只运维））、预演（纯程序）、回读计划状态、预付额度、卖还是压重算、@ 引用候选、导出预算、客户候选名单，
  //        以及会话详情、导出文本、可分享对象、被分享列表和详情（均不改库）
  qcRehearse: 'read', qcTriage: 'read', qcAdopt: 'read', qcObs: 'read', qcGap: 'read', qcPending: 'read', planReadback: 'read', planCredit: 'read', sellRecalc: 'read', refList: 'read',
  exportBudget: 'read', histCust: 'read', histOpen: 'read', histExport: 'read', histShareCands: 'read', histShared: 'read', histSharedGet: 'read',
  //   写本人或运维名下的留痕：分诊归队（改 ailogs 的 triage 字段）、采纳标记、读文件文字存 aidocs、星标归类、分支重答、选分支、回退、压缩、复制会话、复制共享会话
  qcTriageRun: 'safe', adoptMark: 'safe', readFile: 'safe', histMark: 'safe', histBranch: 'safe', histPick: 'safe', histRewind: 'safe', histPack: 'safe',
  histFork: 'safe', histSharedFork: 'safe',
  //   对别人可见、或会产生待办提醒口径的写：任务中心／提醒／口径库／分享／后台动作，以及把会话分享给同事，全停时跟着停
  aiAct: 'ai', histShare: 'ai'
};

var TABLE = { api: API, settle: SETTLE, aitrade: AITRADE, export: EXPORT, ai: AI };

function own(o, k) { return o !== null && typeof o === 'object' && Object.prototype.hasOwnProperty.call(o, k); }
function isReadApi(a) { return /^(q[A-Z]|my[A-Z]|list[A-Z])/.test(a) || a === 'custStockList' || a === 'custStockLedger' || a === 'resolveBiz'; }

// 归类：api 的读按前缀判，调用方传入的现场事实 / 现场作业名单优先；没登记返回 ''（按敏感处理）
function classOf(fn, action, opts) {
  var a = typeof action === 'string' ? action : '';
  if (!a || !own(TABLE, fn)) return '';
  var o = opts || {};
  if (fn === 'api') {
    if (Array.isArray(o.keep) && o.keep.indexOf(a) >= 0) return 'keep';
    if (Array.isArray(o.fact) && o.fact.indexOf(a) >= 0) return 'fact';
    if (isReadApi(a)) return 'read';
  }
  return own(TABLE[fn], a) ? TABLE[fn][a] : '';
}
function sensitive(fn, action, opts) { return !EXEMPT[classOf(fn, action, opts)]; }
function keyOf(fn, action) { return fn === 'export' ? 'export_' + action : action; }

// 读开关：回 { v, err }；只有集合不存在算没建（不停），别的错一律 err（按停）
async function readEntry(db) {
  try { var r = await db.collection('switches').where({ _id: 'entry' }).limit(1).get(); return { v: ((r && r.data) || [])[0] || {} }; }
  catch (e) {
    if (e && Number(e.errCode) === ABSENT_CODE) return { v: {} };
    console.error('[E8] 开关读不到，按停处理', 'entry', e && (e.errCode + ' ' + (e.errMsg || e.message)));
    return { v: {}, err: true };
  }
}
// true ＝ 这个动作现在被停。读、现场事实、现场作业、非敏感写不读开关、永不被停
async function stopped(db, fn, action, opts) {
  if (!sensitive(fn, action, opts)) return false;
  var sd = await readEntry(db);
  if (sd.err) return true;
  var s = sd.v || {};
  return s.paused === true || !!(s.pause && typeof s.pause === 'object' && s.pause[keyOf(fn, action)] === true);
}
module.exports = { MSG: MSG, TABLE: TABLE, EXEMPT: EXEMPT, classOf: classOf, sensitive: sensitive, stopped: stopped, readEntry: readEntry, keyOf: keyOf, isReadApi: isReadApi };
