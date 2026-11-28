'use strict';
// 2026-10-19 问088 CD 组（g1）：问 AI 页输入栏与额度的云端纯函数。
//  L323 混元限流与额度用完分开说，限流不扣次数；L338 额度重置时刻；L322 回答带剩余次数；L340 下一问（规则生成，不调模型）；
//  L324 @ 引用候选（只取本人名下的计划，客户岗不给客户页）；L357 直查（规则直答，不调混元）。
const llm = require('./llm.js');

const RESET_TEXT = '明早 0:00';

// 混元限流：模型调用本身 429／限流字样，且不是额度、欠费类（那类重试也没用，按额度处理）
function isHyRate(err) {
  const c = err && err.cause ? err.cause : err;
  if (!c) return false;
  const tx = String(c.message || c.msg || '');
  if (/quota|余额|欠费|额度|insufficient|exhaust|arrear|balance/i.test(tx)) return false;
  if (Number(c.status) === 429 || Number(c.statusCode) === 429) return true;
  return llm.retryable(c) === true;
}
function rateInfo(left) { return { hyRate: true, deducted: 0, leftCalls: typeof left === 'number' ? Math.max(0, left) : null }; }

function quotaInfo(lim, usedN) {
  const cap = lim && Number(lim.calls) > 0 ? Number(lim.calls) : 0;
  return { quota: { used: Math.min(Number(usedN) || 0, cap), cap, resetText: RESET_TEXT } };
}
function leftOf(lim, usedN, refunded) {
  if (!lim || typeof usedN !== 'number') return null;
  return Math.max(0, Number(lim.calls) - usedN + (refunded ? 1 : 0));
}

// 下一问：回答下面只给一个。客户岗只出「帮我提个计划」；其他岗取规则生成的追问里第一个能直接问的；草稿、拒答、步骤卡不出
function nextQ(me, d) {
  if (!d || d.draft || d.refused || d.stepcard) return null;
  if (me && me.role === 'guest') return { t: '帮我提个计划', go: 'plan' };
  const f = (Array.isArray(d.fups) ? d.fups : []).find(x => x && typeof x.q === 'string' && x.q.trim());
  return f ? { t: String(f.t || f.q).slice(0, 16), q: String(f.q).slice(0, 60) } : null;
}

// 回答出口统一补字段：剩余次数、下一问、直查标
function decorate(d, o) {
  if (!d || typeof d !== 'object') return d;
  const l = leftOf(o.lim, o.usedN, o.refunded);
  if (l !== null) d.leftCalls = l;
  const nq = nextQ(o.me, d);
  if (nq) d.nextQ = nq;
  if (o.direct === true && o.noModel === true) d.direct = true;
  return d;
}

// 直查：只走程序路由，没有对应查询就不碰模型
function directRoute(e, q, allowed, asst, today, typo) {
  if (!e || e.direct !== true) return null;
  try { return asst.routeFor(q, allowed, [], { today, typo }) || null; } catch (x) { return null; }
}
const DIRECT_MISS = '直查没认出要查什么，带上规格再试一次。';

// 2026-11-07 问634：计划候选按岗位可见范围取——领导（boss、运维）取待批的，库管（运维也算）取已批待出库的，其余岗位仍取本人提的。
//   scoped＝data.scopedPlans 的结果（已按人、按单位、按三本账隔开：分公司领导只见本单位，集采／本部只见本单位寄存计划），这里不再放宽；mine＝本人名下计划
function planPool(me, mine, scoped) {
  const role = me && me.role, sc = Array.isArray(scoped) ? scoped : [];
  const out = [];
  if (role === 'boss' || role === 'admin') sc.forEach(p => { if (p && p.status === 'pending') out.push(p); });
  if (role === 'keeper' || role === 'admin') sc.forEach(p => { if (p && p.status === 'approved' && p.exported !== true) out.push(p); });
  return role === 'boss' || role === 'admin' || role === 'keeper' ? out : (Array.isArray(mine) ? mine : []);
}

// @ 引用候选：kind＝plan／cust／spec；客户页只取本人名下计划，计划页按 planPool（客户岗只有单号和规格）
function refCands(kind, plans, specs, me, scoped) {
  const ps = Array.isArray(plans) ? plans : [];
  const rowsOf = p => (Array.isArray(p.rows) ? p.rows : Array.isArray(p.items) ? p.items : []);
  const t3 = n => (Math.round((Number(n) || 0) * 1000) / 1000).toFixed(3);
  if (kind === 'plan') {
    return planPool(me, ps, scoped).filter(p => p && p.schemeCode).slice(0, 8).map(p => ({ id: String(p.schemeCode), label: String(p.schemeCode), sub: String((rowsOf(p)[0] || {}).spec || '').slice(0, 16) }));
  }
  if (kind === 'cust') {
    if (me && me.role === 'guest') return [];
    const m = {};
    ps.forEach(p => { const n = String(p && p.customerName || '').trim(); if (!n) return; m[n] = (m[n] || 0) + (Number(p.totalWeight) || 0); });
    return Object.keys(m).slice(0, 8).map(n => ({ id: n, label: n, sub: m[n] > 0 ? t3(m[n]) + ' 吨在途' : '无在途' }));
  }
  if (kind === 'spec') return (Array.isArray(specs) ? specs : []).slice(0, 12).map(s => ({ id: String(s), label: String(s), sub: '' }));
  return [];
}

module.exports = { RESET_TEXT, isHyRate, rateInfo, quotaInfo, leftOf, nextQ, decorate, directRoute, DIRECT_MISS, refCands, planPool };
