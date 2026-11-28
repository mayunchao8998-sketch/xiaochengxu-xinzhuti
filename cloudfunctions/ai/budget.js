// -*- coding: utf-8 -*-
// 2026-10-19 问088 L131：全局熔断线内再分三个池——线上问答、评测、夜批。纯函数，不读库。
//   线上问答不受评测和夜批挤占：评测和夜批各自最多用熔断线的 15%，两池合计最多 30%，线上保底 70% 天然留得住；
//   线上问答本身仍按全局熔断线停（不比原来松）。池按留痕的 action 归：exam* 归评测，daily／runDaily／夜批预生成归夜批，其余归线上。
'use strict';
const SHARE = { online: 0.7, eval: 0.15, night: 0.15 };
const EVAL_ACTIONS = ['examStart', 'examStep', 'examWrong', 'examItem', 'examStatus'];
const NIGHT_ACTIONS = ['daily', 'runDaily', 'nightGen', 'nightBatch'];
function poolOf(action) {
  const a = String(action || '');
  if (EVAL_ACTIONS.indexOf(a) >= 0) return 'eval';
  if (NIGHT_ACTIONS.indexOf(a) >= 0) return 'night';
  return 'online';
}
// rows: [{action, tokens}] → { online, eval, night }
function usedBy(rows) {
  const u = { online: 0, eval: 0, night: 0 };
  (Array.isArray(rows) ? rows : []).forEach(r => { u[poolOf(r && r.action)] += Number(r && r.tokens) || 0; });
  return u;
}
// 这个池现在还能不能再调模型。cap＝全局熔断线
function allow(pool, used, cap) {
  const u = Object.assign({ online: 0, eval: 0, night: 0 }, used || {});
  const total = u.online + u.eval + u.night;
  if (!(cap > 0) || total >= cap) return { ok: false, why: '全公司今日用量到上限' };
  if (pool === 'online' || !SHARE[pool]) return { ok: true };
  if (u[pool] >= cap * SHARE[pool]) return { ok: false, why: (pool === 'eval' ? '评测' : '夜批') + '池今日用量到上限' };
  return { ok: true };
}
module.exports = { SHARE, poolOf, usedBy, allow };
