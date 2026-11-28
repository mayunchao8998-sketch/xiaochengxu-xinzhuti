// 问165（2026-10-29）我的数里「智能体失败」点开看明细：只读，取外发通知（ai_trade_outbox）最近 20 条终态失败。
//   口径与 mine.js 的「智能体失败任务」一致：state 为 failed／blocked／unknown 算失败；不改任何记录。
//   重试：外发通知由后台 worker 按 RETRY_ 自动排队重发，没有人工重试接口，所以这里只列不给重试（canRetry 恒 false）。
const FAILS = ['failed', 'blocked', 'unknown'];
const LIMIT = 20;
const TYPE_LABEL = { OLD_STOCK_SALE: '老库存找销路', DEMAND_STOCK_MATCH: '需求匹配现货', QUICK_TRADE: '快卖采购', REPLENISH_GAP: '补货缺口', HOLD_OPPORTUNITY: '囤货观察', PLAN_CHANGE: '计划变化', STOCK_CHECK: '库存核实', MATERIALS_CHECK: '资料核实', CUSTOMER_PLAN_HELP: '计划需补信息', CASH_REVIEW: '资金组合', SYSTEM_FAILURE: '系统故障' };
const REASON = {
  EXTERNAL_OFF: '站外通知总开关未开', APPID_UNKNOWN: '通知应用标识对不上', ENV_UNKNOWN: '通知环境未配置', NOT_IN_ALLOWLIST: '不在测试名单内',
  COMMERCIAL_NOT_ALLOWED: '客户不能收商业建议', NOT_OPTED_IN: '本人没开站外通知', MUTED: '本人屏蔽了这类通知', DIGEST_NOT_SET: '日汇总时间未配置',
  USER_REFUSED: '用户没授权或拒收', SEND_RESULT_UNKNOWN: '发送结果未明，未自动重发', RECIPIENT_INVALID: '收件人已失效', RECIPIENT_SCOPE_CHANGED: '收件人单位变了',
  TASK_CHANGED: '任务已变化', DETAIL_PAGE_NOT_READY: '详情页还没准备好', PREF_READ_FAIL: '读不到本人通知设置', USER_REMIND_OFF: '本人关了提醒', USER_PREFERENCE: '本人偏好撤回'
};
function reasonText(code) {
  const c = String(code || '');
  if (!c) return '原因未记录';
  if (REASON[c]) return REASON[c];
  let m = /^SEND_FAILED_(\d+)$/.exec(c); if (m) return '微信发送失败（' + m[1] + '）';
  m = /^TEMPLATE_REJECTED_(\d+)$/.exec(c); if (m) return '通知模板被平台拒绝（' + m[1] + '）';
  m = /^RETRY_(\d+)$/.exec(c); if (m) return '微信发送失败（' + m[1] + '），等待重试';
  return c;
}
// ISO（UTC）→ 北京时间 MM-DD HH:mm
function bjText(iso) {
  const t = Date.parse(String(iso || ''));
  if (!Number.isFinite(t)) return '';
  const d = new Date(t + 8 * 3600 * 1000).toISOString();
  return d.slice(5, 10) + ' ' + d.slice(11, 16);
}
async function one(dbc, coll, id) {
  if (!id) return null;
  try { const r = await dbc.collection(coll).doc(String(id)).get(); return (r && r.data) || null; } catch (e) { return null; }
}
// dbc：cloud.database()；返回最近 LIMIT 条失败明细
async function list(dbc) {
  const cmd = dbc.command;
  const r = await dbc.collection('ai_trade_outbox').where({ state: cmd.in(FAILS) }).orderBy('updatedAt', 'desc').limit(LIMIT).get();
  const rows = (r && r.data) || [];
  const out = await Promise.all(rows.map(async d => {
    let task = d.remind === true ? '盈利提醒' : '', obj = '';
    if (d.remind !== true) {
      const k = await one(dbc, 'ai_trade_tasks', d.taskId);
      const c = k ? await one(dbc, 'ai_trade_cases', k.caseId || d.caseId) : null;
      task = (c && TYPE_LABEL[c.type]) || '经营任务通知';
    }
    const u = await one(dbc, 'users', d.userId);
    obj = u && u.name ? String(u.name) : '';
    return { id: String(d._id || ''), no: String(d._id || '').slice(-8).toUpperCase(), at: bjText(d.updatedAt), task: task, obj: obj, state: String(d.state || ''), reason: reasonText(d.reason), code: String(d.reason || ''), canRetry: false };
  }));
  return { rows: out, canRetry: false };
}
module.exports = { list, reasonText, bjText, FAILS, LIMIT };
