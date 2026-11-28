// N13 审批空状态「AI 建议」三张卡的数据（2026-10-16，N13-v4）：纯规则，不调模型。
// 输入是已按岗位 / 单位筛过的计划、申请和出库单，输出只有数字和一个客户名；页面（pages/approve/aisug）按它渲染。
//   卡 1 本周已批 / 驳回 / 计划吨数 + 周一到周五每天批了几单（已处理记录：reviewTime 落在本周的计划和申请）
//   卡 2 本周已批的类型占比：计划单 / 出库修改 / 资料修改
//   卡 3 批了最久、还没出库的那张计划：待出库吨数、已等几天、车辆数
const { bjDayNo } = require('./bjday.js');

const DAY = 86400000, BJ = 8 * 3600000;
const WAIT_DAYS_MAX = 60;   // 卡 3 只往回看 60 天，更老的计划不算「刚批的」
const r3 = function (v) { return Math.round((Number(v) || 0) * 1000) / 1000; };

// 北京时间本周一的日序号（周一 = 0）
function weekStartNo(nowMs) {
  const n = bjDayNo(nowMs);
  return n - ((n + 3) % 7);   // 1970-01-01 是周四
}
function weekStartMs(nowMs) { return weekStartNo(nowMs) * DAY - BJ; }
// 读库用：本周一 0 点和「往回 60 天」取更早的那个
function sinceMs(nowMs) { return Math.min(weekStartMs(nowMs), nowMs - WAIT_DAYS_MAX * DAY); }

function reqKind(q) { return q && q.kind === 'profile' ? 'data' : 'out'; }
function isApprovedPlan(p) { return p && (p.status === 'approved' || p.status === 'locked'); }

// 计划还在等出库：批准了、没作废，且名下没有任何一张出库单已被库管确认
function planWaiting(p, ordersById) {
  if (!p || p.status !== 'approved') return false;
  const ids = Array.isArray(p.orderIds) && p.orderIds.length ? p.orderIds : (p.orderId ? [p.orderId] : []);
  for (let i = 0; i < ids.length; i++) {
    const o = ordersById[String(ids[i])];
    if (o && (o.wbConfirmed === true || o.wxStatus === 'done')) return false;
  }
  return true;
}

function build(plans, reqs, ordersById, nowMs) {
  const w0 = weekStartNo(nowMs), today = bjDayNo(nowMs);
  const days = [0, 0, 0, 0, 0];
  const out = { approved: 0, rejected: 0, tons: 0, days: days, today: today - w0, types: { plan: 0, out: 0, data: 0 }, wait: null };
  const inWeek = function (t) { const n = bjDayNo(t); return isFinite(n) && n >= w0 && n <= today; };
  const bump = function (t) { const i = bjDayNo(t) - w0; if (i >= 0 && i < 5) days[i]++; };
  (plans || []).forEach(function (p) {
    if (!p || !inWeek(p.reviewTime)) return;
    if (isApprovedPlan(p)) { out.approved++; out.types.plan++; out.tons += Number(p.totalWeight) || 0; bump(p.reviewTime); }
    else if (p.status === 'rejected') out.rejected++;
  });
  (reqs || []).forEach(function (q) {
    if (!q || !inWeek(q.reviewTime)) return;
    if (q.status === 'approved') { out.approved++; out.types[reqKind(q)]++; bump(q.reviewTime); }
    else if (q.status === 'rejected') out.rejected++;
  });
  out.tons = r3(out.tons);
  // 卡 3：批了最久、还在等出库的那一张
  let best = null;
  (plans || []).forEach(function (p) {
    if (!planWaiting(p, ordersById || {})) return;
    const n = bjDayNo(p.reviewTime);
    if (!isFinite(n) || today - n > WAIT_DAYS_MAX) return;
    if (!best || n < best.n || (n === best.n && String(p._id) < String(best.p._id))) best = { n: n, p: p };
  });
  if (best) {
    const p = best.p;
    const cars = Array.isArray(p.trucks) && p.trucks.length ? p.trucks.length : (Array.isArray(p.orderIds) ? p.orderIds.length : 0);
    out.wait = { planId: String(p._id || ''), customer: String(p.customerName || ''), tons: r3(p.totalWeight), days: Math.max(0, today - best.n), cars: cars };
  }
  return out;
}

module.exports = { build, weekStartNo, weekStartMs, sinceMs, planWaiting, WAIT_DAYS_MAX };
