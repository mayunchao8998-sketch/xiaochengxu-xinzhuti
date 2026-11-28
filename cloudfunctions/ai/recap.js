// 2026-10-19 问088 L418 离线回顾：隔了一个日历日以上再进 AI 页，首句给「回来先看」三格，数由程序从计划单和计划日志里数，不调模型。
//   计划走统一权限：data.scopedPlans(me, true)——领导按货主单位裁、业务经理只认自己名下（交接转走的不算），不含他人的单。
//   领导：待审（张）＝本范围待审批；已批（张）＝上次来过以后批准且没被退回的；变化（条）＝上次来过以后别人在这些单上留的其它日志
//   业务经理：审批中（张）＝自己名下待审批；已批、变化同上，只数自己名下的单
'use strict';
const ROLES = ['boss', 'admin', 'sales'];   // 2026-10-31 问349：运维全开
const APPROVE = '批准计划';
function tms(x) { const t = x instanceof Date ? x.getTime() : new Date(x).getTime(); return isNaN(t) ? 0 : t; }
function part(now) {
  const h = new Date(now.getTime() + 8 * 3600000).getUTCHours();
  return h >= 19 || h < 5 ? '晚上好' : h < 11 ? '上午好' : h < 14 ? '中午好' : '下午好';
}
// plans：已按统一权限裁好的计划；lastAt：此人上次来 AI 页（最后一条本人留痕）的时刻；gapDays：隔了几个日历日
function build(me, plans, lastAt, gapDays, now, hon) {
  if (!me || ROLES.indexOf(me.role) < 0) return null;
  if (!(Number(gapDays) >= 1)) return null;
  const since = tms(lastAt);
  if (!since) return null;
  const myName = String(me.name || '');
  let pend = 0, appr = 0, chg = 0;
  (plans || []).forEach(p => {
    if (!p) return;
    const st = String(p.status || '');
    if (st === 'pending') pend++;
    const lg = (Array.isArray(p.logs) ? p.logs : []).filter(x => x && tms(x.t) > since);
    const ok = lg.some(x => x.act === APPROVE) && st !== 'pending' && st !== 'rejected' && st !== 'canceled';
    if (ok) appr++;
    chg += lg.filter(x => x.act !== APPROVE && String(x.by || '') !== myName).length;
  });
  if (!pend && !appr && !chg) return null;
  const n = now instanceof Date ? now : new Date();
  return {
    text: part(n) + (hon ? '，' + hon : '') + '。回来先看：',
    cells: [
      { k: me.role === 'sales' ? '审批中（张）' : '待审（张）', v: String(pend) },
      { k: '已批（张）', v: String(appr) },
      { k: '变化（条）', v: String(chg) }
    ]
  };
}
module.exports = { ROLES, build };
