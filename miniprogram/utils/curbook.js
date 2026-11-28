// 问550（2026-11-04）：当前看哪本账。看板（领导、运维）切到集采／本部后，流水、我的、待办、应收、任务页等读接口也要跟着那本账，
// 否则看板是集采、流水还是自营，三本账串在一起。只存内存：重启小程序、换账号、服务端说不能切账都回自营。
// 服务端只认 bookCanOf 的人（运维、公司领导档），别人传了也不理；这里不做权限，只做「带不带」。
const UNITS = require('./bookunits.js').UNITS;
let cur = 'self';
let ver = 0;   // 问1300-06：账本版本，换账一次加一；各页 onShow 比它，变了就清缓存重取（bookepoch.js）
const WIPE = ['todoLocate', 'aiPlanDraft', 'rpFilter', 'x088_parties', 'openDocFilter', 'openDocRange', 'planexportFocus', 'ar_terms_out', 'ar_terms_back', 'docedit:seed', 'recentParties'];   // 问1300-06：带着上一本账内容的本机暂存，切账即清
function bump(prev) {
  if (cur === prev) return;
  ver++;
  try { WIPE.forEach(function (k) { wx.removeStorageSync(k); }); } catch (e) { /* 没有 wx（演练环境）或清不掉：下面照样走 */ }
  try { require('./api.js').dropCache(); } catch (e) { /* 缓存世代同样随版本作废：读键里本来就带 book，这里是把别账残留一并丢 */ }
}
function epoch() { return ver; }
let allow;   // 问1025：本人可看的账本清单（页面进场时按岗位＋单位设；没设＝不限，服务端仍是硬闸）
function get() { return cur; }
// 问1298-11：页内算额度已用（price.fundUsed／bookOnly）要传的账：选了集采／本部传账名，自营不传（沿用「同属一账就照传入的算」，单位员工的单子不被滤空）。算已用的页一律用它，别各写各的
function bookArg() { return cur === 'self' ? undefined : cur; }
function setAllow(l) { const p = cur; allow = l; if (l && l.indexOf(cur) < 0) cur = 'self'; bump(p); }
function set(k) { const p = cur; cur = UNITS.indexOf(k) >= 0 && (!allow || allow.indexOf(k) >= 0) ? k : 'self'; bump(p); return cur; }
function reset() { const p = cur; cur = 'self'; bump(p); }
// 跟账走的读接口（只读、数据按单位收窄的那些）；其余读接口（价格、配置等）与账无关，不带
const FOLLOW = { qFlow: 1, qLedger: 1, qTodo: 1, qArList: 1, qPageBoot: 1, qOrderGross: 1, qUnitCost: 1, qNotices: 1, qNoticeCount: 1, qOrders: 1, qStock: 1, qPlanDrafts: 1, savePlanDraft: 1, delPlanDraft: 1,
  // 问1192-01（11-21）：页顶分段条的页面读接口一律跟账；服务端统一入口按 book 换视图、越界账拒，不带 book 的老调用不变
  qPrices: 1, qLastIn: 1, qSearch: 1, qLossPending: 1, qTrace: 1, qWeeklyReport: 1, qVehicle: 1, qSaleInvoiceDone: 1, qSaleUninvoiced: 1, qPlans: 1, qPlanSuggest: 1, qArTerms: 1,
  // 问1231-01：出账稿、亏损风险、提醒趋势、报告解读走 AI 云函数的周报快照读，按所选账取那本账的封存（服务端 bookgate.bookRead 判权，越账拒）
  qLedgerDraft: 1, qLossRisk: 1, qReportInsight: 1, qRemindTrend: 1,
  // 问1231-04：出账稿的版本、分享、批注三类读写也跟所选账（分享打开 ldOpen 按分享里记的账，不跟）
  ldVersions: 1, ldShare: 1, ldNotes: 1, ldNoteAdd: 1, ldNoteToAi: 1,
  // 问1300-01：读接口定类后补的跟账项（服务端统一入口按 book 换视图；qPolicyScan、qReconAmounts、qRemind 已在服务端按账收窄；其中 qRemind 同时是问1297-14 问AI 提醒卡按所选账取本账提醒，服务端 remindFor 判权，集采、本部的人固定本单位账）
  // 问1300-07：单据按号直开（扫码、分享、通知点进去）也跟账，别账单号服务端同一句拒
  resolveBiz: 1, qOrderDoc: 1, qPlanDoc: 1, qSettleDoc: 1, qCustStockDoc: 1,
  qApproveSug: 1, qBinder: 1, qCustHeld: 1, qInvDraft: 1, qMonthTrial: 1, qSaleUnsettled: 1, qSettled: 1, qQuoteStock: 1, qReconExceptions: 1, qPolicyScan: 1, qReconAmounts: 1, qRemind: 1,
  // 问1298-01：预付额度按三本账各一份，读写都带所选账（服务端 fundBookOf 判权，非领导运维带 book 拒）
  getConfig: 1, addFundBatch: 1, delFundBatch: 1, setFundLimit: 1,
  // 问1300-FOLLOW：待办索引、临时授权、三方差异、领导页内条（库存条随账）跟账；qDaily／qMoneyHint／qPriority 归 AI 系
  qTaskIndex: 1, qTempGrants: 1, qTriDiff: 1, qLeadStrip: 1 };   // 问578：提计划草稿按账存，领导切账后草稿跟账（读写都带 book）
function follow(action) { return FOLLOW[action] === 1; }
// 给读请求补 book：页面自己传了就用页面的（看板 qBoot 自带），选自营不带
function withBook(action, data) {
  if (cur === 'self' || !follow(action)) return data;
  if (data && typeof data.book === 'string') return data;
  return Object.assign({}, data || {}, { book: cur });
}
// 问597 入口：「预付额度」去哪，全项目一份（我的页格、climit 页进场都用它）。
//   null＝留在原预付额度页（climit，贸易自营）；字符串＝改进客户额度页 custbook（'' 不带单位，单位名带 ?unit=）。
//   当前所选账是集采／本部（只有运维、公司领导档才会不是 self）→ 进那本账；选自营时，本人单位是集采／本部（付款方式单位）→ 进本单位的账；其余留原页
function cbTarget(me) {
  // 问1298-02：能看、能改额度的人（运维、公司领导档）选了集采／本部，仍留 climit——额度页按所选账读那本账的建龙预付额度（getConfig 带 book，同山晋页结构）；其余人照问597 去客户额度页
  if (cur !== 'self') return (!me || require('./permtable.js').fundEditOk(me)) ? null : cur;   // 本人还没取到（冷启动）先留页，取到后 climit 进场再按真身份分流
  return me && require('./orgunits.js').unitPayTerm(me.orgUnit) ? '' : null;
}
function cbUrl(unit) { return '/pages/custbook/index' + (unit ? '?unit=' + encodeURIComponent(unit) : ''); }
module.exports = { epoch, WIPE, get, bookArg, set, setAllow, reset, follow, withBook, UNITS, cbTarget, cbUrl };
