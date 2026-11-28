// 列表 / 详情显示「现在是什么 · 等谁」的唯一一份（2026-09-24 C6，清单-C6状态文字 改法 1、2；审核定 C6 与 C2 同批）
// ★ 状态文字一律读服务端 stateView 下发的 st（st.label 来自 utils/state12.js 13 态），页面不许再自己写状态表（preflight【四十七】）。
// ★ 「等谁」和详情页状态行同一个拼法：客户看时服务端已把 st.user 置空，只剩岗位名（D13）。
// ★ 只有前端用，不镜像到云函数。
const TONE = {
  draft: 'gray', to_submit: 'amber', pending_approval: 'amber', approved: 'green', rejected: 'red',
  keeper_export: 'amber', wenxi_pending: 'amber', keeper_confirm: 'amber', settle_pending: 'amber', purchase_settle: 'amber',
  completed: 'green', canceled: 'gray', exception: 'red', unknown: 'red'   // unknown：认不出的状态（E1）
};
// 主状态文字：没有 st（老服务端 / 取数失败）时给空，不猜
function label(st) { return st && st.label ? String(st.label) : ''; }
// 颜色档：amber 进行中 ｜ green 已批准 / 已完成 ｜ red 驳回 / 异常 ｜ gray 取消 / 草稿
function tone(st) { return (st && TONE[st.code]) || 'amber'; }
// 详情状态行的点：bad 异常 ｜ ok 已完成 ｜ off 终态或驳回 ｜ run 进行中
function dot(st) {
  if (!st) return 'off';
  return (st.code === 'exception' || st.code === 'unknown') ? 'bad' : (st.code === 'completed' ? 'ok' : ((st.done || st.code === 'rejected') ? 'off' : 'run'));
}
// 等谁：终态 / 没人要处理 → 空；轮到看的这个人 → 空（2026-10-01 用户令：「轮到你了」不要，状态行只剩「待审批」）；否则「待岗位处理」/「待岗位 人 处理」
function wait(st) {
  if (!st || st.done || !st.role || st.mine) return '';
  return '待' + st.roleName + (st.user ? ' ' + st.user + ' ' : '') + '处理';
}
// 列表卡一行：「待审批 · 待领导处理」
function line(st) {
  const l = label(st), w = wait(st);
  return l && w ? l + '　' + w : l;
}
// 2026-09-24 C13-1（地图 §4.0）：标题里的短状态——只管「到哪一步」，谁在状态行写。客户存货出库的现场一环叫「执行中」
const SHORT = { to_submit: '待提交', pending_approval: '待审批', approved: '已批准', rejected: '已驳回', keeper_export: '待导出',
  wenxi_pending: '核实中', keeper_confirm: '待确认', settle_pending: '待结算', purchase_settle: '待结算',
  completed: '已完成', canceled: '已取消', exception: '异常' };
function short(st, dir) {
  if (!st) return '';
  if (st.label === '待业务经理确认') return '待确认';
  if (st.code === 'wenxi_pending' && dir === 'out') return '执行中';
  return SHORT[st.code] || label(st) || '';
}
// 2026-09-24 F11 话术④（审核定）：办成了的那句一律带单号 + 下一岗位——「已确认 · SJTH-202609-012 · 等 业务经理」；办完了的写状态（「已完成」）。
// 按本地单据推下一态（state12 同一份），不猜
const ROLE_NAME = { boss: '领导', admin: '运维', keeper: '库管', purchase: '物采', sales: '业务经理', guest: '客户', wenxi: '闻喜库' };
function doneLine(verb, code, kind, doc) {
  let st = null; try { st = require('./state12.js').of(kind, doc); } catch (e) { st = null; }
  const tail = !st ? '' : ((st.done || !st.role) ? st.label : '等 ' + (ROLE_NAME[st.role] || st.role));
  return [verb, code, tail].filter(Boolean).join('　');
}
module.exports = { TONE: TONE, label: label, tone: tone, dot: dot, wait: wait, line: line, short: short, doneLine: doneLine };
