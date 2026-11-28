// AI 贸易前端口（T07；10-04 待办 T07：换身份 reset／epochOf、读写入口）：只调新云函数 aitrade，不碰原 AI。
// 规矩：读失败如实说（不回空列表）；写动作带提交编号，结果未明用 tradeRequestStatus 查首次结果，不重复提交。
const api = require('./api.js');

function raw(action, data) {
  return new Promise(function (resolve) {
    let done = false;
    const timer = setTimeout(function () { if (!done) { done = true; resolve({ ok: false, code: 'TIMEOUT', msg: '网络较慢，请稍后再试', completion: 'unknown' }); } }, 20000);
    wx.cloud.callFunction({ name: 'aitrade', data: Object.assign({ action: action }, data || {}) })
      .then(function (r) { if (done) return; done = true; clearTimeout(timer); resolve((r && r.result) || { ok: false, code: 'EMPTY', msg: '没有收到结果', completion: 'unknown' }); })
      .catch(function () { if (done) return; done = true; clearTimeout(timer); resolve({ ok: false, code: 'NET', msg: '网络不通，请稍后再试', completion: 'unknown' }); });
  });
}
// 读：{ ok, data } 或 { ok:false, code, msg }；调用方必须区分「没有」和「读不到」
function read(action, data) { return raw(action, data); }
// 写：补 reqId（同一次点击复用同一个，结果未明时再点复用）
const kept = {};
let epoch = 0;   // 身份变了（换岗／换单位／退出）加一：页面据此清掉上一个身份读来的东西
function write(action, data, keyHint) {
  const k = action + '|' + (keyHint || JSON.stringify(data || {}));
  return (kept[k] ? Promise.resolve(kept[k]) : api.newReqId()).then(function (id) {
    if (!id) return { ok: false, code: 'NO_REQID', msg: '没有生成提交编号，请重试', completion: 'unknown' };
    kept[k] = id;
    return raw(action, Object.assign({}, data || {}, { reqId: id })).then(function (r) {
      if (r && r.ok) delete kept[k];
      else if (r && r.completion !== 'unknown') delete kept[k];     // 明确没成：下次换新编号
      return r;
    });
  });
}
const reqOf = function (action, keyHint) { return kept[action + '|' + keyHint] || ''; };   // 结果未明时取本次提交编号，供查首次结果
const reset = function () { Object.keys(kept).forEach(function (k) { delete kept[k]; }); epoch++; };
const epochOf = function () { return epoch; };
const status = function (writeAction, reqId) { return raw('tradeRequestStatus', { writeAction: writeAction, reqId: reqId }); };
const reqVerify = function (writeAction, reqId, taskId) { return raw('tradeReqVerifyOpen', { writeAction: writeAction, reqId: reqId, taskId: taskId || '' }); };   // 2026-10-09 §三：结果未明转运维核实

const TYPE_NAME = { OLD_STOCK_SALE: '老库存找销路', DEMAND_STOCK_MATCH: '需求匹配现货', QUICK_TRADE: '快卖采购', REPLENISH_GAP: '补货缺口', HOLD_OPPORTUNITY: '囤货观察',
  PLAN_CHANGE: '计划变化', STOCK_CHECK: '库存核实', MATERIALS_CHECK: '资料核实', CUSTOMER_PLAN_HELP: '计划需补信息', CASH_REVIEW: '资金组合', SYSTEM_FAILURE: '系统故障' };
const STATE_NAME = { open: '待处理', read: '已读', unassigned: '待分派', waiting: '等他人', decided: '已决定', done: '已完成', transferred: '已转交', superseded: '已被取代', invalid: '已失效' };
const PRIO_NAME = { important: '重要', ordinary: '一般', watch: '观察' };
module.exports = { read: read, write: write, status: status, reqVerify: reqVerify, reqOf: reqOf, reset: reset, epochOf: epochOf, TYPE_NAME: TYPE_NAME, STATE_NAME: STATE_NAME, PRIO_NAME: PRIO_NAME };
