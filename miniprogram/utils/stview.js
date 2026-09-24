// 列表 / 详情显示「现在是什么 · 等谁」的唯一一份（2026-09-24 C6，清单-C6状态文字 改法 1、2；审核定 C6 与 C2 同批）
// ★ 状态文字一律读服务端 stateView 下发的 st（st.label 来自 utils/state12.js 13 态），页面不许再自己写状态表（preflight【四十七】）。
// ★ 「等谁」和详情页状态行同一个拼法：客户看时服务端已把 st.user 置空，只剩岗位名（D13）。
// ★ 只有前端用，不镜像到云函数。
const TONE = {
  draft: 'gray', to_submit: 'amber', pending_approval: 'amber', approved: 'green', rejected: 'red',
  keeper_export: 'amber', wenxi_pending: 'amber', keeper_confirm: 'amber', settle_pending: 'amber', purchase_settle: 'amber',
  completed: 'green', canceled: 'gray', exception: 'red'
};
// 主状态文字：没有 st（老服务端 / 取数失败）时给空，不猜
function label(st) { return st && st.label ? String(st.label) : ''; }
// 颜色档：amber 进行中 ｜ green 已批准 / 已完成 ｜ red 驳回 / 异常 ｜ gray 取消 / 草稿
function tone(st) { return (st && TONE[st.code]) || 'amber'; }
// 详情状态行的点：bad 异常 ｜ ok 已完成 ｜ off 终态或驳回 ｜ run 进行中
function dot(st) {
  if (!st) return 'off';
  return st.code === 'exception' ? 'bad' : (st.code === 'completed' ? 'ok' : ((st.done || st.code === 'rejected') ? 'off' : 'run'));
}
// 等谁：终态 / 没人要处理 → 空；轮到看的这个人 →「轮到你了」；否则「等 岗位 人」
function wait(st) {
  if (!st || st.done || !st.role) return '';
  return st.mine ? '轮到你了' : ('等 ' + st.roleName + (st.user ? ' ' + st.user : ''));
}
// 列表卡一行：「待审批 · 等 领导」
function line(st) {
  const l = label(st), w = wait(st);
  return l && w ? l + ' · ' + w : l;
}
module.exports = { TONE: TONE, label: label, tone: tone, dot: dot, wait: wait, line: line };
