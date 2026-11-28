// -*- coding: utf-8 -*-
// 问1180：明细表只在问明细、要导出、点了分组时下发；问总数只答数。
// 程序层统一闸（问197「数对说错→工具侧统一输出格式」层），不为某题、某句式特判：
//   只看「这个工具的表是不是逐单逐车的流水」「这一问有没有要明细／分组」两件事。
const LINE_TOOLS = { getOutbound: 1, getSales: 1, getArrivals: 1 };   // 表是逐单／逐车流水的工具（库存、毛利、客户等的表本身就是答案，不在此列）
const DETAIL_RE = /明细|逐车|逐单|每车|每单|哪几车|哪些车|哪几单|哪些单|列出|列一下|清单|流水|详情|导出|表格|出个表|做个表|发给谁|发给了谁|都有谁|都有哪些|分别|车牌|单号|记录/;
// 这一问的表该不该丢：true＝丢
function drop(last, qs, exported) {
  if (!last || !last.result || !Array.isArray(last.result.table) || !last.result.table.length) return false;
  if (!LINE_TOOLS[last.tool]) return false;
  const a = last.args || {};
  if (a.groupBy || a.detail === true || a.view || exported) return false;
  if (last.result.refused) return false;
  return !(qs || []).some(q => DETAIL_RE.test(String(q || '')));
}
module.exports = { drop, DETAIL_RE, LINE_TOOLS };
