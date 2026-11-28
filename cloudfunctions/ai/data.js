// 只读取数：AI 云函数自己查库，不经 api（云函数互调拿不到调用人身份）。
// 口径照抄 api 对应接口；lab/d74 会拿同一份数据把这里和 api 的结果对一遍，防止悄悄分叉。
const cloud = require('wx-server-sdk');
const { expandPrices, normSpec } = require('./price.js');
const ST12 = require('./state12.js');   // 2026-09-24 AI 开放：车辆趟次带状态

function db() { return cloud.database(); }
// 2026-09-26 审核 5db 70c ①：strict——读失败照实抛（默认照旧当空表；客户现货那一支要严格，不然计划读不到时答出比可用多的现货）
// 2026-09-27 第 71 条（规格-71 §2 AI，审核 5fv）：默认 strict——读失败照实抛，AI 回「现在查不到，请稍后再问。」，不按空表答「没有」、不按空均价算成本；只有显式传 false 的才照旧当空
// 2026-10-03 清单 202 尾巴 1（审核 cb686b3 核后）：同 api readAll——按 _id 升序接着读（不用 skip），读满 200 页（二十万条）再探一条，还有就整次失败；
//   _id 不是字符串（游标会漏页）也整次失败。原来 skip 翻 20 页、两万条就停，和 api 不一致
const ALL_PAGES = 200;
// 问088 L269：云集合读白名单。写早有白名单（index.js AI_COLLS），读也要登记：新读一个集合，先登记到这里、说明为什么要读，再放行。
//   业务集合（只读）：订单、计划、价格、用户、操作日志、封存快照、客户信用流水、联系卡分组标记、客户现货任务；AI 自己的集合随 index.js 的 C。
const READ_COLLS = ['orders', 'plans', 'prices', 'users', 'oplogs', 'uc_week_snap', 'weekly_report_snap', 'cust_credit_ledger', 'binder_marks', 'customer_stock_jobs',
  'millstock', 'ailogs', 'aichecks', 'aipredicts', 'aidocs', 'aidaily', 'aiconfig', 'ai_sessions', 'ai_exam_runs', 'ai_memory', 'ai_chip', 'ai_cust_profile', 'recon_exceptions'];   // 问1004 d7151③：库房对账异常（getReconEx 只读；按所连订单认账本、三本账分开出）
// 问094-6-24：READ_COLLS 里的 millstock＝厂边库存配置（只读 _id=CONFIG 一行），实时周报快照取数同 api weekly_sources 要读；不写
async function all(coll, where, field, strict) {
  if (READ_COLLS.indexOf(coll) < 0) throw new Error('AI 读的集合没登记：' + coll);
  strict = strict !== false;
  const _ = db().command, w0 = where && Object.keys(where).length ? where : null;
  const page = function (last, n) {
    let q = db().collection(coll).where(last ? (w0 ? _.and([w0, { _id: _.gt(last) }]) : { _id: _.gt(last) }) : (w0 || {}));
    if (field) q = q.field(Object.keys(field).some(function (k) { return field[k] === true; }) ? Object.assign({ _id: true }, field) : field);   // 只列要的字段时补 _id（游标要用）
    q = q.orderBy('_id', 'asc').limit(n);
    return strict ? q.get() : q.get().catch(() => ({ data: [] }));
  };
  const out = [];
  let last = '';
  for (let pg = 0; pg < ALL_PAGES; pg++) {
    const d = ((await page(last, 1000)) || {}).data || [];
    if (d.some(x => !x || typeof x._id !== 'string')) throw new Error(coll + ' 有非字符串 _id，游标读不全');
    out.push(...d);
    if (d.length < 1000) return out;
    last = d[d.length - 1]._id;
  }
  const more = ((await page(last, 1)) || {}).data || [];
  if (!more.length) return out;
  // 翻满还没读完——strict 的照实抛，不拿读到的那部分当全量
  if (strict) throw new Error(coll + ' 超过 ' + (ALL_PAGES * 1000) + ' 条，没读全');
  return out;
}
// 2026-10-03 V1-3 甲①：分公司 / 科室领导的敏感金额只认已封存的上一完整自然周快照（uc_week_snap，api 封存；AI 只读、不封存、不重算）。
//   周的取法同 api/ucweek.js lastFullWeek（lab/d512 对一遍）；同周多版取 ver 最大的；集合没建、没封存、读失败一律 null＝待周结，不拿实时数顶
function ucLastFullWeek(today) {
  const ok = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(today) && !isNaN(Date.parse(today + 'T00:00:00Z'));
  if (!ok) return null;
  const sh = (d, n) => new Date(Date.parse(d + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
  const mon = sh(today, -((new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay() + 6) % 7));
  return [sh(mon, -7), sh(mon, -1)];
}
// 问499-F3：没封存就走 api 的按需封存路径（qUnitWeek→ucWeekSeal：先读已封的、没有才封 v1、_id 定死幂等），AI 自己不写库；
//   apiCall 以本人身份调（云函数互调沿用调用者 OPENID，岗位、单位由 api 判），封完重读一次；调失败或仍没有＝待周结
async function ucWeekSnap(me, today, apiCall) {
  const unit = unitScope(me), week = ucLastFullWeek(today);
  if (!unit || !week) return { week: week, doc: null };
  const read = async () => {
    let rows = [];
    try { rows = await all('uc_week_snap', { unit: unit, weekFrom: week[0] }); } catch (e) { rows = []; }
    return rows.filter(x => x && x.weekTo === week[1]).sort((x, y) => Number(y.ver || 0) - Number(x.ver || 0))[0] || null;
  };
  let doc = await read();
  if (!doc && typeof apiCall === 'function') {
    try { await apiCall({ action: 'qUnitWeek' }); doc = await read(); } catch (e) { doc = null; }
  }
  return { week: week, doc: doc };
}
// 2026-10-16 G05：公司级封存周报快照（scopeKey role:boss）里最新一期（周期起日大、同期取版本号大）；读失败返回 null，不回落实时
async function sealedWeekBoss(startAt, scopeKey) {   // startAt：指定周期起日（出账稿取上期用），不给就取最新一期
  let rows = [];
  try { rows = await all('weekly_report_snap', { scopeKey: scopeKey || 'role:boss' }); } catch (e) { return null; }   // 问1231-01：scopeKey 不给＝公司级，给了取那本账的封存
  const ok = rows.filter(x => x && x.snapshotStatus === 'sealed' && x.period && Array.isArray(x.period.current) && x.period.kind === 'lastWeek' && (!startAt || x.period.current[0] === startAt));
  ok.sort((a, b) => String(b.period.current[0]).localeCompare(String(a.period.current[0])) || Number(b.revision || 0) - Number(a.revision || 0));
  return ok[0] || null;
}
// 问1192-04：按所选账取上周封存快照（自营＝role:boss，集采／本部＝unit:<单位>）；账本名不认、没封、字段校验不过都返回 null，不回落自营
async function sealedWeekBook(book, week) {
  const WR = require('./weeklyreport.js');
  const readSnapshot = async (scopeKey, w) => {
    let rows = [];
    try { rows = await all('weekly_report_snap', { scopeKey: scopeKey }); } catch (e) { return null; }
    const ok = rows.filter(x => x && x.scopeKey === scopeKey && x.snapshotStatus === 'sealed' && x.period && Array.isArray(x.period.current) && x.period.current[0] === w[0] && x.period.current[1] === w[1]);
    ok.sort((a, b) => Number(b.revision || 0) - Number(a.revision || 0));
    return ok[0] || null;
  };
  return WR.readBookSnapshot(readSnapshot, book, week);
}
// 2026-09-26 审核 5el ③ 77b：strict——算钱、算库存的地方（额度、审批风险、每日批量）读失败照实抛，不按空表出数
// 2026-10-15 审核裁定：AI 的自营口径（营收、盈亏、FIFO、库存、风险）不含寄存货（stockOwner 非空）的入库和销售；要看全部单据（查车牌等）用 ordersAll
// 问355：一次请求只读一遍订单表——env 先读原表（raw），再用下面两个纯函数派生出 ordersAll／orders，口径和下面两个读函数逐字相同
const ordersAllFrom = raw => (raw || []).filter(o => o && o.voided !== true);
// 问1203-03：账本显式——book 由服务端按本人身份算出（ledgerUnit(me)，自营＝''），按 stockOwner === book 取，不信客户端
const ordersFrom = (raw, book) => ordersAllFrom(raw).filter(o => String(o.stockOwner || '') === String(book || ''));
async function ordersAll(strict) { return ordersAllFrom(await all('orders', {}, null, strict)); }
async function orders(strict) { return ordersFrom(await all('orders', {}, null, strict)); }
// 2026-10-30 问199-辛：这人看哪本账（统一入口）——集采分公司、物资贸易总部（isConsignUnit）的业务经理、物采、库管、领导看本单位寄存单（stockOwner＝本单位），
//   其他人照旧自营（orders）。寄存货不涉及任何资金：寄存单只留白名单里的数量字段，价格、金额、结算、运费等钱字段一律抹掉（白名单，不是黑名单——将来新增的钱字段也进不来）；
//   stockOwner 一并抹掉（核库存的函数把带货主的单当寄存货剔掉），本账里每一单都是本单位的，用不着再标
const LEDGER_ROLES = ['sales', 'purchase', 'keeper', 'boss'];
function ledgerUnit(me) {
  // 2026-10-30 问200-三本账：运维、公司领导、名单内的人点名问集采或本部时，这一问挂 _lv（只由 ai/index.js 判过资格后挂），按该单位寄存账答
  if (me && me._lv && require('./orgunits.js').isConsignUnit(me._lv)) return String(me._lv);
  if (!me || LEDGER_ROLES.indexOf(me.role) < 0) return '';
  const u = String(me.orgUnit || '');
  return require('./orgunits.js').isConsignUnit(u) ? u : '';
}
// 问1025：业务经理（贸易分公司）在本部账里仍是业务经理——只看本人名下（_lv 只是换账本，不是升权）；领导、运维、名单内的人不在此列
const salesOwnOnly = me => !!me && me.role === 'sales' && !!me._lv && String(me.orgUnit || '') === '贸易分公司' && !require('./bookgate.js').bookCan(me);
async function ledgerOrders(me, strict, raw) {   // raw：调用方已读好的订单原表（问355，省一次读库）；不给就自己读
  const u = ledgerUnit(me);
  if (!u) return raw ? ordersFrom(raw) : orders(strict);
  // 2026-10-30 用户改令（问199）：去钱只对集采分公司；本部（物资贸易总部）保留本部账的全部字段（含钱），只是不含自营、集采；货主字段抹掉（核库存的函数把带货主的单当寄存货剔掉）
  let mine = ordersFrom(raw ? raw : await all('orders', {}, null, strict), u);   // 问1203-03：显式 stockOwner === book
  if (salesOwnOnly(me)) mine = mine.filter(o => ownSales(me, o));   // 问1025：贸易的业务经理挂 _lv 看本部账——每本账仍只本人名下，不是整本账
  return mine.map(o => { const c = Object.assign({}, o, { _book: u }); delete c.stockOwner; return c; });   // 问1203-03：账视图内每单打 _book＝所选账（下游只在本账视图内计算，不再靠「无货主＝自营」猜）
}
// 2026-09-26 70c ①：客户问现货——订单、计划读失败都照实抛（同 api 客户现货页：读不到就报错，不按「已锁 0」算）
// 2026-09-26 审核 5el 77b：客户现货和 api 同一个读法（stockagg.js 一次聚合，逐字一致）——不再读全部订单、计划；读失败、组数到上限照实抛
const SA = require('./stockagg.js');
async function guestStockStrict() {
  const [st, rv] = await Promise.all([SA.stockBySpec(db()), SA.reservedBySpec(db())]);
  const gv = SA.guestView(st, rv);   // 2026-10-16 S3：同 api qGuestStock——只给已锁合计吨，不带各规格已锁明细
  return { specs: gv.specs, lockedTotal: Number((gv.locked || []).reduce(function (a, x) { return a + (Number(x.weight) || 0); }, 0).toFixed(3)) };
}
async function prices(strict) { return expandPrices(await all('prices', {}, null, strict)); }
async function plans(statuses, strict) {
  const _ = db().command;
  return all('plans', statuses ? { status: _.in(statuses) } : {}, null, strict);
}
// AI 的数据边界：先在服务端按身份裁剪，再交给任何工具或模型。
// 库管、领导、运维保留现有全量权限；业务经理只拿自己名下的单和计划。
// 归属只认 salesOpenid（2026-09-23 待办 0.9，同 api.ownsSales）：不按 salesManager 名字认，没有账号归属的不归任何业务经理。
function isSales(me) { return !!me && me.role === 'sales'; }
function ownSales(me, row) {
  if (!isSales(me) || !row) return false;
  const ids = [me._openid, me.oldOpenid].concat((Array.isArray(me.retiredOpenids) ? me.retiredOpenids : [])).filter(Boolean).map(String);   // 2026-09-26 审核 5cu 53b ①：换绑退役的旧微信（retiredOpenids）也算本人，旧单仍是他的；解除记的 revokedOpenids 不认
  const oid = String(row.salesOpenid || '');
  return !!oid && ids.indexOf(oid) >= 0;
}
// 2026-09-23 待办 1.7：按所属单位隔开，同 api unitScope/inUnit——只隔领导；单据没 orgUnit 的归「公司领导」
const TOP_UNIT = '公司领导';
function unitScope(me) {
  if (!me || me.role !== 'boss') return null;
  return require('./orgdoc.js').docScopeOf(me);   // 2026-11-03 问499 修补四 1：全公司判定与 api 同源（docScopeOf）；空单位领导得哨兵，什么单都不归
}
// 2026-10-02 待办 1.7 补丁乙第 3 条（审核 10-02，76675f9，审核 10-02 对 D9 1.7 第 3 条的解读：汇总成本可给，入库单据层面（单号、供应商、车牌、逐批进价，以及能把日期对上批次成本的批次明细）不给）：入库单不论库里 orgUnit 写的什么，一律归「公司领导」——导入、迁移脚本给入库单写了 orgUnit 也不算本单位的单
// 2026-10-16 AI 检查 H05：同 api inUnit——寄存货出库单（有单号、非入库、stockOwner 非空）货主单位的领导也算本单位；录入人单位与货主单位两边都认
// 2026-10-17 外部单位寄存：货主不是内部单位名的单据，归属权威字段固定为 stockHost（对接单位），缺了当无归属，不放给任何分公司（同 api docUnit）
function extHostOf(row) {
  const so = String((row && row.stockOwner) || '');
  if (!so) return null;
  const OUX = require('./orgunits.js');
  if (so === OUX.INTERNAL_COMPANY || OUX.ORG_UNITS.indexOf(so) >= 0 || (OUX.ORG_EVER || []).indexOf(so) >= 0) return null;
  return String(row.stockHost || '') || '\u0000无归属';
}
function inUnit(me, row) { const sc = unitScope(me); if (!sc) return true; if (sc === require('./orgdoc.js').EMPTY_SCOPE) return false; const xh = extHostOf(row); if (xh !== null) return xh === sc; return (!(row && row.mode === 'in') && String((row && row.orgUnit) || TOP_UNIT) === sc) || (!!row && !!row.code && row.mode === 'out' && String(row.stockOwner || '') === sc) || (sc === '贸易分公司' && !!row && row.mode !== 'in' && (!String(row.stockOwner || '') || String(row.stockOwner) === require('./orgunits.js').INTERNAL_COMPANY)); }   // 2026-11-03 问499 修补四 1：贸易分公司领导看自营账，同 api inUnit
// 寄存货计划的单位＝货主单位（stockOwner），自营照旧按 orgUnit（同 api planUnit / inPlanUnit）
function planUnit(p) { const xh = extHostOf(p); if (xh !== null) return xh; const so = String((p && p.stockOwner) || ''); return so || (p && p.mode === 'in' ? TOP_UNIT : String((p && p.orgUnit) || TOP_UNIT)); }
// 问744：「批」的范围（领导：orgUnit∪planUnits，集采计划不到杨晓锋）——待批队列、待办、提醒只算批得了的；「看」另走 bookgate.bookCan
function canApprove(me, p) { if (!(me && me.role === 'boss')) return true; const lu = ledgerUnit(me); return lu ? require('./planscope.js').planSeeOk(me, lu, null) : inPlanUnit(me, p); }   // 点名账（_lv）时 scopedPlans 已抹掉货主，按账所属单位判
function inPlanUnit(me, p) { return require('./planscope.js').planSeeOk(me, planUnit(p), p); }   // 问499-10／问746：AI 的待批、风险口仍走「批」口径（审查员查出放成看口径会漏进别单位待批）；只有 172 行的单位账口走看口径，与 api 同一份 planscope
async function scopedOrders(me, raw) {   // raw：同上
  const rows = raw ? ordersFrom(raw) : await orders();
  if (isSales(me)) return rows.filter(o => ownSales(me, o));
  return unitScope(me) ? rows.filter(o => inUnit(me, o)) : rows;
}
// 2026-09-27 70d（审核 5dl 并入）：strict——「我的计划」读失败照实抛（原来按空表答「您还没有提交过计划」）
async function scopedPlans(me, strict, allUnits) {   // 问1029-03：allUnits 只给运维「待审批计划」一处用（env.plansAll），其余自营汇总（占用、待办合计）一律不带集采／本部
  let rows = await plans(null, strict);
  // 2026-09-28 V4 十条 3（第十二轮；Codex 云测试）：客户在这里就按本公司裁（失败关闭），不靠调用方再筛；其余不认识的岗位给空
  if (me && me.role === 'guest') return guestOwnPlans(rows, me);
  if (!me || ['boss', 'admin', 'keeper', 'purchase', 'wenxi', 'sales'].indexOf(me.role) < 0) return [];
  // 2026-10-17 外部单位寄存：外部货主（stockOwner 非空、不是公司名、不在 ORG_UNITS／ORG_EVER）的计划不是自营货，不进 AI 自营事实（占用、提货、待办、客户口径都不算它）
  // 2026-10-30 问200-1：两单位的人只看本单位寄存计划（stockOwner＝本单位），去掉一切钱字段；自营计划一条不给
  { const lu = ledgerUnit(me); if (lu && me.role === 'boss' && !require('./bookgate.js').homeCan(me, lu) && !require('./planscope.js').planViewOk(me, lu, null)) return []; if (lu) return rows.filter(p => String((p && p.stockOwner) || '') === lu && (me.role !== 'sales' || (!!me._lv && !me._ownOnly && !salesOwnOnly(me)) || ownSales(me, p))).map(p => { const c = Object.assign({}, p); delete c.stockOwner; return c; }); }   // 问1025：贸易领导看本部计划（planscope 与 api 镜像不动，在此按贸易两账判据放）
  // 2026-10-30 问200-三本账：自营计划不含两单位（集采、本部）的寄存计划——原来货主是这两家的计划会混进自营的待审批、已锁里相加
  rows = rows.filter(p => extHostOf(p) === null && ((allUnits === true && me.role === 'admin') || !require('./orgunits.js').isConsignUnit(p && p.stockOwner)));   // 问1029-03：照问353 运维待审批看全部单位（仅 allUnits）；默认与非运维三本账隔离照旧，自营汇总不混入集采／本部
  if (!isSales(me)) return me.role === 'boss' ? rows.filter(p => inPlanUnit(me, p)) : rows;   // 2026-09-23 待办 1.7；10-16 H05 计划按货主单位
  return rows.filter(p => ownSales(me, p));   // 2026-09-24 第 3-4 批 3-9（审核定）：业务经理只认 salesOpenid，不认本人提交——交接转走的原人问 AI 取不到
}
// 2026-09-26 Codex 第九轮 76：只有 CONFIG 确实不存在才当没配置（期初 480 万）；读超时、权限错记 fundDown，额度回 null——不拿 480 万顶、不参与可用计算
// 问1298-03：额度三本账各读各的——自营＝millstock/CONFIG，集采、本部＝CONFIG#<单位名>（取名同 api fundDocId）；book 不是寄存账单位一律回 CONFIG。不出合计，别账读不到
function fundDocId(book) { return book && require('./orgunits.js').isConsignUnit(book) ? 'CONFIG#' + book : 'CONFIG'; }
async function config(book) {
  const id = fundDocId(book);
  try { const r = await db().collection('millstock').doc(id).get(); return (r && r.data) || {}; }
  catch (err) {
    console.log('[76b] ' + id + ' 读出错', JSON.stringify({ errCode: err && err.errCode, errMsg: String((err && (err.errMsg || err.message)) || '') }));   // 2026-09-26 审核 76b：只打错误原话（真机走查 H.26 核对），不带业务数据
    return /document.*(not exist|does not exist)|文档不存在/i.test(String((err && (err.errMsg || err.message)) || err || '')) ? {} : { fundDown: true };
  }
}
// 提问人这一问所在的账：自营＝''，集采、本部＝单位名（运维、公司领导点名挂 _lv 的同走），与 ledgerUnit 同一判据
function fundBookOf(me) { return ledgerUnit(me); }
// 问1298-03：寄存账（book 非空）没配过额度＝0，不套自营的期初 480 万（同 api 口径）；读失败 fundDown 仍回 null
function fundLimitOf(cfg, book) {
  if (book && require('./orgunits.js').isConsignUnit(book) && cfg && !cfg.fundDown && cfg.fundBatches === undefined && cfg.fundLimit === undefined) return 0;
  return require('./fundbatch.js').fundLimitOf(cfg);
}   // 2026-10-16 算法挪进 fundbatch.js（utils 正本＋api/ai/aitrade 副本），智能体可用现金同走这一份

// ---------- 客户可见（与 api 的 GUEST_ALLOW 只读接口同口径，一个成本字段都不带）----------
// qGuestStock：入库 − 出库 − 占用（已锁 + 出单中；提了没批的不扣，直发不算）
// 2026-09-26 返修 70：原来还是 09-06 老口径（待批、待确认也扣），和客户现货页对不上；口径同 api 的 occupiesStock
function guestStockFrom(os, ps) {
  const inW = {}, outW = {}, inP = {}, outP = {};
  os.forEach(o => {
    if (o.mode !== 'in' && o.mode !== 'out') return;
    (o.items || []).forEach(it => {
      const k = it.spec;
      const w = Number(it.weight || 0), p = Number(it.pieces || 0);
      if (o.mode === 'in') { inW[k] = (inW[k] || 0) + w; inP[k] = (inP[k] || 0) + p; }
      else { outW[k] = (outW[k] || 0) + w; outP[k] = (outP[k] || 0) + p; }
    });
  });
  const rv = {}, lk = {};
  ps.forEach(pl => {
    if (pl.mode === 'direct') return;
    const occ = pl.status === 'locked' || (pl.issuing === true && !pl.orderId && (pl.status === 'pending' || pl.status === 'approved'));
    if (!occ) return;
    (pl.rows || []).forEach(r => {
      const add = m => { if (!m[r.spec]) m[r.spec] = { w: 0, p: 0 }; m[r.spec].w = Number((m[r.spec].w + Number(r.weight || 0)).toFixed(3)); m[r.spec].p += require('./speckey.js').isCoil(r.spec) ? 0 : Math.max(0, Math.round(Number(r.pieces) || 0)); };
      add(rv); add(lk);
    });
  });
  const specs = Object.keys(inW).concat(Object.keys(outW)).filter((k, i, a) => a.indexOf(k) === i).map(k => {
    const r = rv[k] || { w: 0, p: 0 };
    const SK = require('./speckey.js'), coil = SK.isCoil(k);   // 2026-10-25 问139：盘螺结存走 coilNet（出多于入归 0），不设件数
    return { spec: k, left: Number((SK.coilNet(k, inW[k], outW[k]) - r.w).toFixed(3)), pieces: coil ? null : Math.max(0, ((inP[k] || 0) - (outP[k] || 0)) - r.p) };
  }).filter(s => s.left > 0.0005);
  const locked = Object.keys(lk).map(k => ({ spec: k, weight: lk[k].w, pieces: require('./speckey.js').isCoil(k) ? null : lk[k].p })).filter(x => x.weight > 0.0005 || x.pieces > 0);
  return { specs, locked };
}
// qGuestQuotes：**只给涨跌差值**（chg/dir），不含绝对价 mill、不含吨数。
// （2026-09-20 改注释：原写「只给挂牌价与涨跌」，那是 09-19 撤 mill 之前的口径——
//   陈旧注释＝下个人的错前提，照它去把 mill 补回来，就是把入库价锚交给客户。）
function guestQuotesFrom(os, docs) {
  const pk = {};
  docs.slice().sort((a, b) => String(b.date).localeCompare(String(a.date))).forEach(doc => {
    const dt = String(doc.date || ''); if (!dt || doc.mirrorOf) return;
    const list = (doc.items && doc.items.length) ? doc.items : (doc.diameter !== undefined ? [doc] : []);
    list.forEach(it => {
      const mill = Number(it.mill || 0); if (!(mill > 0)) return;
      const key = String(it.category || '') + '|' + Number(it.diameter);
      if (!pk[key]) pk[key] = {};
      if (pk[key][dt] === undefined) pk[key][dt] = mill;
    });
  });
  const mi = {};
  Object.keys(pk).forEach(key => {
    const ds = Object.keys(pk[key]).sort(); const last = pk[key][ds[ds.length - 1]]; const prev = ds.length >= 2 ? pk[key][ds[ds.length - 2]] : last;
    mi[key] = { mill: Math.round(last), chg: Math.round(last - prev), dir: last > prev ? 'up' : (last < prev ? 'down' : 'flat') };
  });
  const st = guestStockFrom(os, []);
  const diaOf = s => Number((String(s).match(/(\d+(?:\.\d+)?)/) || [])[1] || 0);
  const catOf = s => /盘螺/.test(s) ? '盘螺' : (/高线|线材/.test(s) ? '高线' : '螺纹钢');
  // 2026-09-19 用户定：绝对价(mill=建龙报价、减价差=我方入库价)不给客户；只返回涨跌 chg/dir(公开行情、差值推不回绝对价)。
  // mill 仍在上面内部用来算 chg，但不进返回对象。
  return st.specs.map(x => { const m = mi[catOf(x.spec) + '|' + diaOf(x.spec)] || { chg: 0, dir: 'flat' }; return { spec: x.spec, chg: m.chg, dir: m.dir }; });
}
// 2026-09-24 AI 开放：客户本公司的计划（原 guestPlansFrom 里的那段筛选抽出来，车辆趟次也用）
function guestOwnPlans(ps, me) {
  // 2026-09-26 审核 5cu 53b ① / 5dq 53d：换绑退役的旧微信（retiredOpenids）也算本人；解除 / 纠正作废的（revokedOpenids）不认
  const ids = (me._coIds && me._coIds.length) ? me._coIds : [me._openid, me.uid, me.oldOpenid].concat((Array.isArray(me.retiredOpenids) ? me.retiredOpenids : [])).filter(Boolean);
  const key = String(me._coKey || me.companyKey || '');
  const INTERNAL = ['sales', 'boss', 'keeper', 'admin', 'purchase', 'wenxi'];
  if (key.charAt(0) === '#') return [];
  return ps.filter(p => (p.companyKey && typeof p.companyKey === 'object') ? false
    : p.companyKey ? (!!key && p.companyKey === key) : (INTERNAL.indexOf(String(p.byRole || '')) < 0 && ids.indexOf(p._openid) >= 0));
}
function guestPlansFrom(ps, me) {
  // 2026-09-23 待办 1.4：客户按公司看（ai/index.js 入口算好 me._coIds）；没算的退回本人
  // 2026-09-26 审核 5cu 53b ① / 5dq 53d：换绑退役的旧微信（retiredOpenids）也算本人；解除 / 纠正作废的（revokedOpenids）不认
  const ids = (me._coIds && me._coIds.length) ? me._coIds : [me._openid, me.uid, me.oldOpenid].concat((Array.isArray(me.retiredOpenids) ? me.retiredOpenids : [])).filter(Boolean);
  // 2026-09-23 I8 根治（同 api coDocOk）：单上有 companyKey 的只认它（提交当时的公司）；老单没有的照旧按提交人认
  const key = String(me._coKey || me.companyKey || '');
  // 2026-09-24 I8 返修 3：老单按人认时排除内部岗建的（byRole 是内部岗）；业务经理录的写哨兵 '#internal'，永远对不上客户的 key
  const INTERNAL = ['sales', 'boss', 'keeper', 'admin', 'purchase', 'wenxi'];
  // 2026-09-24 隔离返修（r95_hash）：哨兵是对象 { internal:true }，显式排除；客户 key 以 # 打头的不认
  if (key.charAt(0) === '#') return [];
  return guestOwnPlans(ps, me)
    .sort((a, b) => new Date(b.createTime || 0) - new Date(a.createTime || 0)).slice(0, 20)
    .map(p => ({ code: p.schemeCode || p.code || '', status: p.status, exported: p.exported === true,
      totalWeight: p.totalWeight, planDate: p.planDate || '', lockExpired: p.lockExpired === true,
      rows: (p.rows || []).map(r => ({ spec: r.spec, weight: r.weight, pieces: r.pieces })) }));
}

// 2026-09-24 AI 开放 ⑧：建龙厂库存（和 api actMillStock 读同一份 millstock/LATEST）
async function millStock() { const r = await db().collection('millstock').doc('LATEST').get().catch(() => null); return (r && r.data) || null; }
// 2026-09-24 AI 开放 ⑦：车辆趟次，口径照 api vehicleTrips（§120 / D9）：库管、运维、物采（只入库）、公司领导看全部单；
// 分公司领导只本单位的出库；业务经理只自己名下；客户只本公司计划下的单。客户存货趟次只给库管、运维和客户本公司——领导一律不给
// 2026-10-16：盖章出库单齐没齐，逐字照 api wbPlates／wbTrucksOf／wbBillsOf／wbKeys／wbMissing／wbAllDone（ST12.of('order') 要这个 ctx，不传会按 wxStatus 兜底，状态可能说错）
const WB_PLATE_RE = /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼]\s*[A-Z](?:\s*[A-Z0-9]){4}(?:\s*挂|\s*[A-Z0-9][A-Z0-9]?)/g;
function wbPlates(s) {
  const out = []; let m; WB_PLATE_RE.lastIndex = 0;
  while ((m = WB_PLATE_RE.exec(String(s || '').toUpperCase())) !== null) { const p = m[0].replace(/\s+/g, ''); if (out.indexOf(p) < 0) out.push(p); }
  return out;
}
function wbTrucksOf(order) {
  const out = [];
  (order.items || []).forEach(function (it) { wbPlates(it && it.truck).forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); }); });
  const head = String(order.truck || '');
  wbPlates(head).forEach(function (p) { if (out.indexOf(p) < 0) out.push(p); });
  const m = /等\s*(\d+)\s*车/.exec(head), n = m ? Number(m[1]) : 0;
  for (let i = out.length; i < n; i++) out.push('第 ' + (i + 1) + ' 辆（车号未记）');
  return out;
}
function wbBillsOf(order) {
  const arr = Array.isArray(order.warehouseBills) ? order.warehouseBills.slice() : [];
  if (arr.length) return arr;
  const w = order.warehouseBill;
  if (w && w.at) return [Object.assign({}, w, { truck: String(w.truck || order.truck || '') })];
  return [];
}
function wbKeys(s) { const ps = wbPlates(s); if (ps.length) return ps; const t = String(s || '').trim(); return t ? [t] : []; }
function wbMissing(order) {
  const want = wbTrucksOf(order), got = {};
  wbBillsOf(order).forEach(function (b) { wbKeys(b && b.truck).forEach(function (p) { got[p] = 1; }); });
  if (!want.length) return wbBillsOf(order).length ? [] : ['（车号未知）'];
  return want.filter(function (p) { return !got[p]; });
}
function wbAllDone(order) {
  const bills = wbBillsOf(order).filter(function (b) { return b && b.at && (b.rows || []).length; });
  if (!bills.length) return false;
  return wbMissing(order).length === 0;
}
// 2026-10-16：全角字母／数字／「．」先半角化（同 core.normPlate）；完整车牌（7 位以上）按整牌相等（挂车尾字「挂」不计），只给后几位才按包含
function plateIn(s, k) {
  const core = require('./core.js'), x = core.normPlate(s), q = core.normPlate(k);
  if (!x || !q) return false;
  const strip = v => v.replace(/挂$/, '');
  return q.length >= 7 ? strip(x) === strip(q) : x.indexOf(q) >= 0;
}
// 问1018 补：库管按注册单位碰账——单位为空的共用库管三本账都能碰；注册到集采／本部的只碰本家（走 ledgerUnit）；注册到贸易等自营单位的碰自营和本部，不碰集采
function keeperMay(me, owner) {
  const o = String(owner || ''), OUX = require('./orgunits.js');
  if (!me || me.role !== 'keeper') return true;
  if (OUX.isConsignUnit(me.orgUnit)) return o === String(me.orgUnit);
  if (String(me.orgUnit || '') === '') return true;
  if (require('./bookgate.js').tradeAlias(me.orgUnit) !== '贸易分公司') return !OUX.isConsignUnit(o);   // 问1085：已撤单位的库管只碰自营，集采、本部都不碰（没有「仓储物流＝共用库管」）
  return !OUX.isConsignUnit(o) || o === '物资贸易总部';
}
async function vehicleTrips(me, k, a, b) {
  const role = me.role, unit = unitScope(me), out = [];
  const allScope = role === 'keeper' || role === 'admin' || role === 'purchase' || (role === 'boss' && !unit);
  const myPlanIds = role === 'guest' ? guestOwnPlans(await plans(), me).map(p => String(p._id)) : null;
  // 问452 漏洞3：先按人定账本再看车——两单位（集采、本部）的人（含挂 _lv 点名问的）只在本单位寄存账里找；
  //   自营岗位里只有运维、公司领导（三本账）和库管（问452-6 用户定「库管用的一个」，库房共用）看三家的车，其余自营岗位不见两单位寄存单
  const lu = role === 'admin' ? '' : ledgerUnit(me), OUX = require('./orgunits.js');   // 问454：运维三家的车都看（点名问也不收窄）
  const threeBooks = role === 'admin' || role === 'keeper' || (role === 'boss' && !unit && String(me.orgUnit || '') !== '');   // 问527：没填单位的领导不看三家
  const book = (await ordersAll()).filter(o => (lu ? String(o.stockOwner || '') === lu : ((threeBooks && keeperMay(me, o.stockOwner)) || !OUX.isConsignUnit(o.stockOwner))));
  book.forEach(o => {
    const dt = String(o.date || ''); if (dt < a || dt > b) return;
    if (o.correctsCode) return;   // 2026-10-16：更正单（负吨）不是一趟
    const its = (o.items || []).filter(it => plateIn(it.truck, k));
    if (!its.length && !plateIn(o.truck, k)) return;
    let see = allScope;
    if (role === 'boss' && unit) see = (o.mode === 'out' || o.mode === 'direct') && inUnit(me, o);
    if (role === 'purchase') see = o.mode === 'in';
    if (role === 'sales') see = ownSales(me, o);
    if (role === 'guest') see = !!o.planId && myPlanIds.indexOf(String(o.planId)) >= 0;
    if (!see) return;
    const rows = its.length ? its : (o.items || []);
    const t = String(o.ticketNo || '').trim();
    const st = ST12.of('order', o, { wbDone: wbAllDone(o) });
    out.push({ date: dt, dir: o.mode === 'in' ? 'in' : 'out', code: ((o.mode === 'out' || o.mode === 'direct') && /^SJTH-\d{6}-\d{3}$/.test(t)) ? t : String(o.code || ''),
      spec: rows.map(it => normSpec(it.spec)).filter((x, i, a) => a.indexOf(x) === i).join('、'), state: st ? st.label : '',
      w: Math.round(rows.reduce((x, it) => x + Number(it.weight || 0), 0) * 1000) / 1000 });
  });
  if (!lu && (role === 'keeper' || role === 'admin' || role === 'guest')) {   // 问452：客户存货趟次是自营库的，两单位账里不出
    const key = String(me._coKey || me.companyKey || ''), ids = (me._coIds && me._coIds.length) ? me._coIds : [me._openid];
    (await all('customer_stock_jobs', {})).forEach(j => {
      const dt = String(j.date || ''); if (dt < a || dt > b || !plateIn(j.truck, k)) return;
      if (role === 'guest' && !(j.companyKey ? (!!key && j.companyKey === key) : ids.indexOf(j.customerOpenid) >= 0)) return;
      if (role !== 'guest' && (j.status === 'applying' || (j.status === 'canceled' && j.neverAccepted === true))) return;   // 2026-09-26 审核 5ct 56b / 5dk 56d：从没受理过的车（含撤掉的）内部岗不出
      const st = ST12.of('custstock', j);
      out.push({ date: dt, dir: j.direction === 'in' ? 'in' : 'out', code: String(j.code || ''), spec: (j.rows || []).map(r => normSpec(r.spec)).filter((x, i, a) => a.indexOf(x) === i).join('、'),
        state: st ? st.label : '', w: Math.round((j.rows || []).reduce((x, r) => x + Number(r.weight || 0), 0) * 1000) / 1000, custStock: true });
    });
  }
  return out.sort((x, y) => y.date.localeCompare(x.date));
}

// 2026-09-24 返修 30（审核 5e-30）：交接转走的单——同 api handedAway 一个口径（handover 里的原人是我、单子现在不归我名下），AI「我的计划」「我名下待办」都不再列
function handedAway(me, d) {
  if (!me || !d || !Array.isArray(d.handover) || !d.handover.length) return false;
  const ids = [me._openid, me.uid, me.oldOpenid].concat((Array.isArray(me.retiredOpenids) ? me.retiredOpenids : [])).filter(Boolean).map(String);   // 2026-09-26 审核 5cu 53b ①：换绑退役的旧微信（retiredOpenids）也算本人，旧单仍是他的；解除记的 revokedOpenids 不认
  const mineNow = !!d.salesOpenid && ids.indexOf(String(d.salesOpenid)) >= 0;
  return d.handover.some(function (h) { return h && (h.fromIds || []).some(function (x) { return ids.indexOf(String(x)) >= 0; }); }) && !mineNow;
}
// 2026-09-25 审核 5f F10：休假代办——同 api awayOn / coverOwner 口径（被代办人休假期间内、代办人是我、只管在途计划）。
// 只回认单要的几样（单号、状态、吨数、日期、替谁办），不带价格、金额、操作记录（同 api coverPlanView 白名单）
async function coverPlans(me, today) {
  if (!isSales(me) || !me._openid) return [];
  // 2026-10-16 B7：翻页读完（原 limit(50) 超了静默少），读不完整次抛，不拿读到的那部分当全量
  const r = { data: await all('users', { 'away.cover': String(me._openid), status: 'active' }, null, true) };   // 2026-09-27 71：读失败照抛（原来当没代办，代办的计划答不出）
  const owners = (r.data || []).filter(u => { const a = u && u.away; return !!(a && a.cover && a.from && a.to && today >= a.from && today <= a.to); });
  if (!owners.length) return [];
  const rows = await plans(['customer_submitted', 'pending', 'locked', 'approved']);
  const out = [];
  rows.forEach(p => {
    if (!p || (p.status === 'approved' && p.exported === true)) return;
    // 2026-09-26 审核 5cu 53b ① / 5dq 53d：换绑退役的旧微信（retiredOpenids）也算本人；解除 / 纠正作废的（revokedOpenids）不认
    const u = owners.filter(x => [x._openid, x.oldOpenid].concat(Array.isArray(x.retiredOpenids) ? x.retiredOpenids : []).filter(Boolean).map(String).indexOf(String(p.salesOpenid || '')) >= 0)[0];
    if (u) out.push({ schemeCode: String(p.schemeCode || ''), status: String(p.status || ''), exported: p.exported === true, totalWeight: Number(p.totalWeight || 0), planDate: String(p.planDate || ''), coverFor: require('./custname.js').whoLabel(u.name, u.role, u.company, u.orgUnit) });   // 2026-09-25 5m D28：称呼「单位 · 姓名」
  });
  return out;
}
// 问166：内部员工名册（在职、内部岗位；只取名字、岗位、单位、账号标识，不取手机号等）。读失败给空名册，工具层就按原样走客户名
async function staff() {
  try { return require('./staffq.js').build(await all('users', { status: 'active', demo: db().command.neq(true) }, { name: true, role: true, orgUnit: true, status: true, _openid: true, oldOpenid: true, retiredOpenids: true }, true)); }
  catch (e) { return []; }
}
module.exports = { sealedWeekBook, ledgerUnit, keeperMay, ledgerOrders, staff, READ_COLLS, wbAllDone, sealedWeekBoss, ucWeekSnap, ucLastFullWeek, guestStockStrict, coverPlans, handedAway, ownSales, db, all, orders, ordersAll, ordersAllFrom, ordersFrom, scopedOrders, prices, plans, scopedPlans, config, fundLimitOf, fundDocId, fundBookOf, guestStockFrom, guestQuotesFrom, guestPlansFrom, guestOwnPlans, normSpec, unitScope, inUnit, planUnit, inPlanUnit, canApprove, millStock, vehicleTrips };   // unitScope：每日批量按单位裁（4.7）
