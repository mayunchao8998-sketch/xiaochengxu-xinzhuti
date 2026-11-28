// -*- coding: utf-8 -*-
// 问276-2／276-3／276-4：越权问法在进模型之前由程序硬拦，回固定句（asst.DENY_TEXT），不调任何工具、不占额度，也不让模型自拟措辞。
// 两路：① 路由类别严格版（assistant.deniedStrict：问句命中的类别在本岗位一个对口工具都没有）；
//      ② 没有路由类别、但工具本身有岗位闸的几件事：盈利提醒、我的计划进度、导出表——本岗位工具表里没有对应工具就拦。
// 「我有哪些待审的计划」对领导是待办（getApprovals），不是计划进度：本岗位有 getMyPlans 或 getPlanProgress（领导／运维／业务经理）任一个就不拦，库管、物采两样都没有仍拦（问502，bJ-plans／u-plans 红）。
// 返回命中的标识或 null；调用方负责出固定句。纯程序，不查库。
'use strict';
const EXTRA = [
  { id: 'profitRemind', tool: 'getProfitRemind', re: /盈利提醒|盈利预警|赚钱提醒/ },
  { id: 'myPlans', tool: ['getMyPlans', 'getPlanProgress'], re: /我(有哪些|有什么|的)?待审的?计划|我的计划(进度)?/ },
  { id: 'exportFile', tool: 'exportFile', re: /导出.{0,8}(表|明细|对账单|报表)/ },
];
function match(q, allowed, asst) {
  q = String(q || ''); const al = Array.isArray(allowed) ? allowed : [];
  const s = asst.deniedStrict(q, al);
  if (s) return { id: s.id };
  const CC = require('./charclass.js'), qc = CC.canon(q);   // 问717 D8a37f1：同音形近错字按字类归一后再认（盈利提星 ≈ 盈利提醒），不为某个词写特判
  for (const x of EXTRA) if ((x.re.test(q) || (x.cre = x.cre || CC.canonRe(x.re)).test(qc)) && ![].concat(x.tool).some(t => al.indexOf(t) >= 0)) return { id: x.id };
  return null;
}
module.exports = { match, EXTRA };
