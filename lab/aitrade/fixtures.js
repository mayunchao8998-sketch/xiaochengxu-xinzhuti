// AI 贸易专项 · 合成样本与加载（2026-10-03 AI 手册 T01；04 §2）
// 六岗＋两客户公司＋两经理＋两组织领导＋运维＋闻喜库，每岗有在职／停用／旧身份／撤销身份样本。openid、手机号全是合成串，不是真人。
// 加载新云函数用真本：把 wx-server-sdk 解析到 lab/stubs 的内存桩，不经 lab/load.js 的「默认已核手机号／默认单位」——
// 身份门槛要测的正是这些字段，样本里一律显式写。
'use strict';
const path = require('path'), Module = require('module');
const ROOT = path.join(__dirname, '..', '..');
const STUB = path.join(__dirname, '..', 'stubs', 'wx-server-sdk.js');
const FN_DIR = path.join(ROOT, 'cloudfunctions', 'aitrade') + path.sep;

const _resolve = Module._resolveFilename;
Module._resolveFilename = function (req, parent) {
  if (req === 'wx-server-sdk') return STUB;
  return _resolve.apply(this, arguments);
};
const sdk = require(STUB);
const S = sdk.__STORE;
sdk.__FLATTEN = true;   // 2026-10-12：update 按真机拍平嵌套对象、父字段为 null 时抛错（桩 opt-in，仅 aitrade 夹具打开）

// 固定时钟（04 §2）：2026-10-03T01:00:00Z＝北京 09:00
const CLOCK = Date.parse('2026-10-03T01:00:00Z');
const _now = Date.now;
function setClock(ms) { Date.now = function () { return ms; }; }
function realClock() { Date.now = _now; }

const INTERNAL_COMPANY = '山西建投物资贸易有限公司';
function u(id, role, over) {
  return Object.assign({ _id: 'U-' + id, _openid: 'oT-' + id, name: '合成' + id, role: role, status: 'active', phoneVerified: true,
    company: role === 'guest' ? undefined : INTERNAL_COMPANY, orgUnit: role === 'guest' || role === 'admin' || role === 'wenxi' ? undefined : '仓储物流分公司' }, over || {});
}
function clean(o) { Object.keys(o).forEach(function (k) { if (o[k] === undefined) delete o[k]; }); return o; }
function people() {
  return [
    u('B0', 'boss', { orgUnit: '公司领导' }),
    // 2026-10-03 审核返修④ 夹具改（口径变化）：决定类任务只给公司领导——当决策人用的 B1、B2 改成公司领导；分公司领导另设 B3（电商）、B4（贸易）做反证
    u('B1', 'boss', { orgUnit: '公司领导' }),
    u('B2', 'boss', { orgUnit: '公司领导' }),
    u('B3', 'boss', { orgUnit: '集采分公司' }),
    u('B4', 'boss', { orgUnit: '贸易分公司' }),
    u('S1', 'sales', { oldOpenid: 'oT-S1-old', retiredOpenids: ['oT-S1-retired'], revokedOpenids: ['oT-S1-revoked'] }),
    u('S2', 'sales', { orgUnit: '集采分公司' }),
    u('G1a', 'guest', { company: '合成客户一', companyKey: 'co-g1', companyRole: 'owner' }),
    u('G1b', 'guest', { company: '合成客户一', companyKey: 'co-g1', companyRole: 'staff' }),
    u('G2a', 'guest', { company: '合成客户二', companyKey: 'co-g2', companyRole: 'owner' }),
    u('G2b', 'guest', { company: '合成客户二', companyKey: 'co-g2', companyRole: 'staff', status: 'removed' }),
    u('P1', 'purchase'),
    u('K1', 'keeper'),
    u('A1', 'admin'),
    u('W1', 'wenxi'),
    // 停用 / 搬家（uid）/ 老结算岗
    u('S3off', 'sales', { status: 'disabled' }),
    u('K2mig', 'keeper', { _openid: '', uid: 'oT-K2mig-new', oldOpenid: 'oT-K2mig-old' }),
    u('K3set', 'settle')
  ].map(clean);
}

// 夹具里有三位库管岗（K1、K2mig、K3set）。询价/核实改按岗位派后三位都收；多数演练测的不是派发，调用它把 K2mig、K3set 停用，回到只有 K1
function singleKeeper() { S.users.forEach(function (x) { if (x._id === 'U-K2mig' || x._id === 'U-K3set') x.status = 'disabled'; }); }

// 原 AI 门槛有效值（02 §1：测试 fixture 同时提供原 AI 和客户门槛的有效配置）
function legacyOn() {
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true }];
  S.switches = [{ _id: 'guestRead', open: true }];
}
// 新服务配置：合成测试启用值（02 §1，只用于合成测试，禁止种入生产）
function tradeOn(over) {
  const c = {
    _id: 'CONFIG', rev: 1, schemaVersion: 'trade-config-v1', enabled: true,
    roles: { boss: true, sales: true, purchase: true, keeper: true, guest: true, admin: true },
    executionMode: 'rules_only', scanIntervalMinutes: 5, digestTimeBJ: '09:00', quietHoursBJ: '22:00～08:00', sourceMaxRows: 20000,
    stock: { ageDays: 30, noOutboundDays: 14, minAvailableMilli: 1000 },
    market: { lookbackDays: 90, minPriceDays: 10, minTradeRows: 5, lowPercentile: 0.25 },
    replenish: { coverDays: 14, leadDays: 3, safetyMilli: 0 },
    business: { targetContributionFenPerTon: 3000, maxCommitmentFen: 50000000, cashReserveFen: 10000000, maxSpecExposureFen: 20000000 },
    responsibility: { purchaseOwners: ['U-P1'], keeperOwners: ['U-K1'], companyDeciders: ['U-B0'] },
    budget: { dailyCalls: 20, dailyTokens: 50000, perRole: { unit: 20, boss: 20, sales: 20, purchase: 20, keeper: 20, guest: 20, admin: 20 } },
    notify: { externalEnabled: false, appid: null, templates: {}, allowUserIds: [], environment: null },
    customer: { orderHelp: true, commercialAdvice: false },
    policyVersion: 'fixture-1', approvedBy: 'fixture', approvedAt: '2026-10-03'
  };
  const out = deepMerge(c, over || {});
  S.ai_trade_config = (S.ai_trade_config || []).filter(function (d) { return d._id !== 'CONFIG'; }).concat([out]);
  return out;
}
function deepMerge(a, b) {
  const o = JSON.parse(JSON.stringify(a));
  Object.keys(b).forEach(function (k) {
    if (b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) o[k] = deepMerge(o[k], b[k]);
    else o[k] = b[k];
  });
  return o;
}

// 清空内存库、重新加载新云函数（每条测试一份干净的模块状态，热实例不串）
function fresh(opts) {
  Object.keys(S).forEach(function (k) { delete S[k]; });
  Object.keys(require.cache).forEach(function (k) { if (k.indexOf(FN_DIR) === 0) delete require.cache[k]; });
  S.users = people();
  if (!(opts && opts.bare)) { legacyOn(); tradeOn(); }
  setClock(CLOCK);
  sdk.__setOpenid(undefined);
  const fn = require(path.join(FN_DIR, 'index.js'));
  return { S: S, fn: fn, as: as, call: call };
}
function as(openid, source) { S.__openid = openid; S.__source = source; }
// 运维手动扫描令牌：当前身份必须是 admin，从 tradeConfig 取
async function scanTok() { const r = await call({ action: 'tradeConfig' }); return r && r.data && r.data.scanToken ? r.data.scanToken.actionToken : undefined; }
async function call(ev) { return require(path.join(FN_DIR, 'index.js')).main(ev, {}); }

// 2026-10-04 待办：T08（含 ai_trade_results）
const NEW_COLLS = ['ai_trade_watchnotes', 'ai_trade_config', 'ai_trade_cases', 'ai_trade_versions', 'ai_trade_tasks', 'ai_trade_feedback', 'ai_trade_requests',
  'ai_trade_outbox', 'ai_trade_runs', 'ai_trade_audit', 'ai_trade_demand', 'ai_trade_quotes', 'ai_trade_results'];
const BIZ_COLLS = ['users', 'orders', 'plans', 'prices', 'millstock', 'switches', 'aiconfig', 'requests', 'counters', 'customer_stock_jobs'];
// 业务集合快照：新服务跑完必须原样
function snapBiz() { const o = {}; BIZ_COLLS.forEach(function (k) { o[k] = JSON.stringify(S[k] || null); }); return o; }
function bizSame(a) { const b = snapBiz(); return BIZ_COLLS.filter(function (k) { return a[k] !== b[k]; }); }
function newWrites(before) {
  return NEW_COLLS.filter(function (k) { return JSON.stringify(S[k] || []) !== JSON.stringify((before && before[k]) || []); });
}
function snapNew() { const o = {}; NEW_COLLS.forEach(function (k) { o[k] = JSON.parse(JSON.stringify(S[k] || [])); }); return o; }

const ALL_ACTIONS = ['tradeConfig', 'tradeList', 'tradeDetail', 'tradeRequestStatus', 'tradeResults',
  'tradeMarkRead', 'tradeFeedback', 'tradeDecide', 'tradeAssign', 'tradeLinkBusiness', 'tradeSaveDemand', 'tradeSaveQuote',
  'tradeSavePreference', 'tradeSaveConfig', 'tradeRunScan', 'tradeAsk', 'tradeVerifyOpen', 'tradeReqVerifyOpen'];

module.exports = { ROOT: ROOT, FN_DIR: FN_DIR, S: S, sdk: sdk, CLOCK: CLOCK, setClock: setClock, realClock: realClock,
  singleKeeper: singleKeeper, people: people, legacyOn: legacyOn, tradeOn: tradeOn, fresh: fresh, as: as, call: call, scanTok: scanTok,
  NEW_COLLS: NEW_COLLS, BIZ_COLLS: BIZ_COLLS, snapBiz: snapBiz, bizSame: bizSame, snapNew: snapNew, newWrites: newWrites, ALL_ACTIONS: ALL_ACTIONS };
