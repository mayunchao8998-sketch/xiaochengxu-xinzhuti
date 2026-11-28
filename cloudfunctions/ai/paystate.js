// 2026-10-31 问088补 L413：提货计划草稿的「款到没到」，只认台账里真实的预付字段（cust_credit_ledger 汇总出的 state／availableFen），
// 不再靠前端假设的 payState／paid 凭空出标。先款后货：可用预付为 0（含已被占完）＝标「待款到」，前端据此不放行提交；
// 可用预付有余额但本单应付算不出时不标（降级：不出标，提交时仍由 submitPlan／审批的预付闸按应付金额判）。
// 台账没有这家公司的记录（none）或读不出（unknown）是「没数据」，不当预付不足（与 api planPrepayGate 取事实的口径一致）。
'use strict';
const CC = require('./custcredit.js');
// sum：custcredit.summarize 的结果；返回 'wait' 或 null
function payStateOf(sum) {
  if (!sum || sum.state !== 'ok') return null;
  return Number.isSafeInteger(sum.availableFen) && sum.availableFen <= 0 ? 'wait' : null;
}
// 只给客户本人；rows 是本公司全部流水（调用处按 companyKey 取）
function stateFor(rows, companyKey) {
  const key = String(companyKey || '');
  if (!key || key.charAt(0) === '#' || !Array.isArray(rows)) return null;
  try { return payStateOf(CC.summarize(rows, key)); } catch (e) { return null; }
}
module.exports = { payStateOf, stateFor };
