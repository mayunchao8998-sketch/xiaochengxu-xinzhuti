// d1740～d1743 共用：加载 api / settle / export / aitrade 四个入口，造一套各岗位账号，给每个动作配最小请求
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const Module = require('module');
// 本克隆没装 xlsx-js-style（lab/vendor 里没有）：只为让 export 入口能加载，换一个空壳。停写闸在任何排版之前回话，用不到它
try { require.resolve('xlsx-js-style'); } catch (e) {
  const FAKE = '/virtual/xlsx-js-style.js';
  const orig = Module._resolveFilename;
  Module._resolveFilename = function (request) { return request === 'xlsx-js-style' ? FAKE : orig.apply(this, arguments); };
  const mod = new Module(FAKE); mod.loaded = true; mod.exports = new Proxy(function () {}, { get: (t, k) => (k === 'utils' ? new Proxy({}, { get: () => function () { return {}; } }) : function () { return {}; }) });
  require.cache[FAKE] = mod;
}
const { load, S, as } = require('./load');
const WG = require('../shared/writegate.js');
const api = load('cloudfunctions/api/index.js');
const settle = load('cloudfunctions/settle/index.js');
const exp = load('cloudfunctions/export/index.js');
const aitrade = load('cloudfunctions/aitrade/index.js');
const M = '系统维护中，稍后再试';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('b', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('s', 'sales', { orgUnit: '公司领导' }), U('p', 'purchase'), U('w', 'wenxi'),
    U('g', 'guest', { company: '甲公司有限', companyKey: '甲公司有限', companyName: '甲公司有限' })];
  ['orders', 'plans', 'customer_stock_jobs', 'customer_stock_ledger', 'counters', 'oplogs', 'requests', 'prices', 'fundbatches', 'settlements', 'reqResults'].forEach(k => { S[k] = []; });
  S.switches = [];
}
// 演练外壳 load.js 在每个入口第一次被调用时替账号补默认字段（公司、手机号已核验）；先各发一次必拒的请求让它补完，之后的前后对比才干净
async function warm() { as('o-a'); await api.main({ action: 'me' }); await settle.main({ action: 'zz' }); await exp.main({ type: 'report' }); await aitrade.main({ action: 'zz' }); }
// 库里除 switches 和 bizIntents（演练外壳 load.js 替新前端先开的业务意图，不是产品写的）外的全部内容；停写后必须和停写前一字不差
const snap = () => JSON.stringify(Object.keys(S).filter(k => k !== 'switches' && k !== 'bizIntents' && !/^__/.test(k)).sort().map(k => [k, S[k]]));
const AIT_WHO = { tradeDecide: 'o-b', tradeAssign: 'o-a', tradeFeedback: 'o-b', tradeLinkBusiness: 'o-s', tradeSaveDemand: 'o-s', tradeSaveQuote: 'o-p', tradeVerifyOpen: 'o-b', tradeRunScan: 'o-a',
  tradeConfig: 'o-b', tradeList: 'o-b', tradeDetail: 'o-b', tradeRequestStatus: 'o-b', tradeResults: 'o-b', tradeAsk: 'o-b', tradeMarkRead: 'o-b', tradeSavePreference: 'o-b', tradeSaveConfig: 'o-a', tradeReqVerifyOpen: 'o-b' };
const API_WHO = { register: 'o-new', bindPhone: 'o-new', bindTicket: 'o-new', uploadWenxiBill: 'o-w', applyRetake: 'o-w', cancelRetake: 'o-w', qWenxiTasks: 'o-w', qWenxiStock: 'o-w' };
const EXP_TYPES = { arrival: 1, custstocknotice: 1, flow: 1 };
function entries() {
  const out = [];
  for (const fn of ['api', 'settle', 'aitrade', 'export']) {
    for (const a of Object.keys(WG.TABLE[fn])) {
      const cls = WG.classOf(fn, a);
      const e = { fn: fn, action: a, cls: cls };
      if (fn === 'api') { e.call = async () => { as(API_WHO[a] || 'o-a'); return await api.main({ action: a }); }; e.probe = !WG.sensitive('api', a) && ['carMedia', 'uploadWenxiBill', 'applyRetake', 'cancelRetake', 'reqVerifyOpen', 'markNoticeRead', 'confirmCustStock', 'reportDiff', 'verifyOrder', 'noteCustMismatch', 'uploadWarehouseBill', 'keeperConfirmBill', 'me', 'getConfig', 'seenIntent', 'logout'].indexOf(a) >= 0; }
      else if (fn === 'settle') { e.call = async () => { as('o-a'); return await settle.main({ action: a, reqId: 'rq-' + a }); }; e.probe = ['sniff', 'lookupStock'].indexOf(a) >= 0; }
      else if (fn === 'aitrade') { if (a === 'aiTradeTick') continue; e.call = async () => { as(AIT_WHO[a] || 'o-a'); return await aitrade.main({ action: a }); }; e.probe = ['tradeConfig', 'tradeMarkRead', 'tradeSavePreference', 'tradeSaveConfig', 'tradeReqVerifyOpen', 'tradeList'].indexOf(a) >= 0; }
      else { if (!EXP_TYPES[a]) continue; e.call = async () => { as('o-a'); return await exp.main({ type: a }); }; e.probe = a === 'flow'; }
      out.push(e);
    }
  }
  return out;
}
const keyOf = c => WG.keyOf(c.fn, c.action);
const pauseOf = c => { const o = {}; o[keyOf(c)] = true; return o; };
module.exports = { warm, api, settle, exp, aitrade, S, as, WG, M, U, seed, snap, entries, keyOf, pauseOf, readsSwitchesAnyway: () => false };
