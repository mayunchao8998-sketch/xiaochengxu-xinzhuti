// 通知未读数（2026-10-05 乙组 E14 前端，五页预览「通知-2入口角标」）：
// 「我的」页通知行角标、「我的」页签红点、客户「我的计划」页顶通知行共用这一份；8 秒内复用，读失败保留上次的数。
// 闻喜库不出通知入口（不问服务端）。
const { call } = require('./api.js');
const GAP = 8000;
let at = 0, val = 0, who = '', pend = null;

function acct_() { try { const m = require('./user.js').peekMe(); return m ? String(m._id || '') : ''; } catch (e) { return ''; } }
function role_() { try { return require('./role.js').getRole(); } catch (e) { return ''; } }

function unread(force) {
  const role = role_(), w = acct_() + '|' + role;
  if (!role || role === 'wenxi') return Promise.resolve(0);
  if (w !== who) { who = w; at = 0; val = 0; }
  if (!force && at && Date.now() - at < GAP) return Promise.resolve(val);
  if (pend) return pend;
  pend = call('qNoticeCount', {}).then(function (d) {
    pend = null;
    if (w !== acct_() + '|' + role_()) return 0;   // 迟到的回包：账号 / 岗位已换，丢弃
    at = Date.now(); val = Math.max(0, Number(d && d.unread) || 0);
    return val;
  }, function () { pend = null; return val; });
  return pend;
}
// 列表页标了已读之后调：下次取数不走节流
function dirty() { at = 0; }

// 2026-10-05 E14 返修 C1（Codex 协同闭环复核第一节 3）：点通知只登记「等这一条的详情读成功」，不先标已读；
//   详情页 / 审批页把那一项真正取回来、摆上屏之后调 ack(键)，键对得上才请求 markNoticeRead，服务端回成功才记进 acked、角标作废重取；
//   标已读失败、详情没读成（无权 / 失效 / 断网）都不动未读。只在本进程内存里（同一次打开），10 分钟作废。
const WANT_TTL = 600000;
let want_ = null, acked = [];
function expect(nid, keys) {
  want_ = nid && Array.isArray(keys) && keys.length ? { nid: String(nid), keys: keys.map(String), at: Date.now() } : null;
}
function wanted(key) {
  if (want_ && Date.now() - want_.at > WANT_TTL) want_ = null;
  return !!want_ && want_.keys.indexOf(String(key)) >= 0;
}
function cancel() { want_ = null; }
function ack(keys) {
  const w = want_;
  if (!w || !(Array.isArray(keys) ? keys : [keys]).some(wanted)) return Promise.resolve(false);
  want_ = null;
  return call('markNoticeRead', { ids: [w.nid] }).then(function () { acked.push(w.nid); dirty(); return true; }, function () { return false; });
}
function takeAcked() { const a = acked; acked = []; return a; }

module.exports = { unread: unread, dirty: dirty, expect: expect, wanted: wanted, cancel: cancel, ack: ack, takeAcked: takeAcked };
