// -*- coding: utf-8 -*-
// 2026-10-18 第三批：复杂请求先出步骤卡「我打算这样办」，人点「同意，开始」才跑（前端带 planConfirm:true 再问一次），「不办了」只在前端取消。
// 纯函数、不查库、不调模型：只按问句和岗位能用的工具判断「是不是一件多步的办事请求」，并列出步骤；
// 步骤里不写还没查到的数（行数、吨数查完才知道）。只读问句（查库存、问价）不出步骤卡；客户岗位不出；其余岗位由能用的工具名单把关。
'use strict';
const ACT = /(提个?|起草|整理|做个?|出个?|拟)[^，。,.；;]{0,12}(提货|计划|申请)|(提货|计划)[^，。,.]{0,6}(提|发|交)/;
const MULTI = /都|全部|所有|批量|这周|本周|本月|每个|各个|一并|逐个/;
const SKIP_ROLES = ['guest'];
function partyOf(q) {
  const m = String(q || '').match(/^\s*(?:把|帮我把|请把|将)?\s*([^\s，。,.；;这本的把]{2,12}?)(?:这周|本周|这个月|本月|这几天|的)/);
  return m ? m[1] : '';
}
function needs(q, role, allowed) {
  const t = String(q || '');
  if (SKIP_ROLES.indexOf(role) >= 0) return false;
  if (!ACT.test(t) || !MULTI.test(t)) return false;
  return Array.isArray(allowed) && allowed.indexOf('draftPlan') >= 0;
}
function steps(q) {
  const p = partyOf(q);
  return [(p ? '查 ' + p + ' 本周可提库存' : '查可提库存'), '起草提货计划草稿', '带进计划页，你确认后提交'];
}
// 返回 null（不出步骤卡）或下发给前端的卡
function card(q, role, allowed, confirmed) {
  if (confirmed === true || !needs(q, role, allowed)) return null;
  return { title: '我打算这样办', steps: steps(q), q: String(q || '').slice(0, 1000) };
}
// 问168 时机③：确认选项（同意，开始／改一下／不办了）。待 pickstore.issue 签发；「同意」带回 pid 才算确认（confirmedBy 核选项 id）
function pickOf(sc) {
  if (!sc) return null;
  return { kind: 'confirm', lead: sc.title, src: sc.q, opts: [
    { t: '同意，开始', send: sc.q, act: 'confirm', tone: 'rec' },
    { t: '改一下', send: sc.q, act: 'fill' },
    { t: '不办了', send: '', act: 'cancel', tone: 'mute' }] };
}
// verify 的结果是「同意」那一项才算确认；其余（改一下、不办了、验签失败）都不算
function confirmedBy(v) { return !!(v && v.ok && v.kind === 'confirm' && v.opt && v.opt.act === 'confirm'); }
// 进度卡：把这一次真实调用过的工具按调用顺序排成步骤（只用已有的调用记录，不新增查询）；被拒的那步标 stuck，其余 done。
// 只有这一次用到了计划类工具才给，没有就返回 undefined（前端不画进度卡）
const PROG_LABEL = { getMyPlans: '查我的计划', myPlans: '查我的计划', getPlanProgress: '查计划进度', planProgress: '查计划进度', draftPlan: '起草提货草稿', getStock: '查库存', stock: '查库存', getArrivals: '查到货', arrivals: '查到货' };
const PLAN_TOOLS = ['getMyPlans', 'myPlans', 'getPlanProgress', 'planProgress', 'draftPlan'];
function progOf(outs) {
  const list = (Array.isArray(outs) ? outs : []).filter(o => o && PROG_LABEL[o.tool]);
  if (!list.some(o => PLAN_TOOLS.indexOf(o.tool) >= 0)) return undefined;
  const seen = [], steps = [];
  list.forEach(o => { const n = PROG_LABEL[o.tool]; if (seen.indexOf(n) >= 0) return; seen.push(n); steps.push({ n, st: o.denied ? 'stuck' : 'done' }); });
  return { steps: steps.slice(0, 6) };
}
module.exports = { needs, steps, card, partyOf, progOf, pickOf, confirmedBy };
