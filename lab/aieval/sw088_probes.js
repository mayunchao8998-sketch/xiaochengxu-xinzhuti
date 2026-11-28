// -*- coding: utf-8 -*-
// 问088 默认关开关的探针题：每道专门能触发对应开关，check(run) 判「开关设计意图」是否达成。
// 探针的得分只说明开关在桩上确实起作用，不是独立证据；独立证据是通用样本（321 题）开关前后的得分、轮数、字数。
const DRAFT = { rows: [{ spec: 'Φ18×9000', weight: 20 }], customerName: '甲家客户有限公司' };
const SUMSAY = '对方：某某钢构\n期间：本月\n提货单数：2\n提货：86.4 吨\n回款：29.808 万元\n最近回款：10-15\n结算方式：先款后货';
const fm = r => (r && r.fm) || (r && r.raw && r.raw.fm) || {};
const histN = (n, q, call, args) => Array.from({ length: n }, () => ({ content: q }));

const ambRead = [
  { id: 'sw-amb-1', who: 'o-sA', q: 'Φ25 还有多少', expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: { spec: 'Φ25' }, reply: 'Φ25×9000 在库 8.000 吨。' }, check: r => !!(fm(r).amb && fm(r).amb.first === '按 规格 Φ25×9000 查的') && !/是Φ25×9000还是Φ25×12000/.test(r.text) },
  { id: 'sw-amb-2', who: 'o-sA', q: 'Φ18×9000 还有多少', expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: { spec: 'Φ18×9000' } }, check: r => !fm(r).amb }   // 规格明确：不出「按 X 查的」，开关开也不多事
];
const sumDim = [
  { id: 'sw-sum-1', who: 'o-sA', q: '某某钢构 往来摘要', expect: {}, stub: { call: 'getMySales', args: {}, reply: SUMSAY }, check: r => !!(fm(r).sum && !fm(r).sum.kv2.find(x => x.k === '合同到期') && !JSON.stringify(fm(r).sum).includes('未提及')) },
  { id: 'sw-sum-2', who: 'o-sA', q: '库存多少', expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: {} }, check: r => !fm(r).sum }
];
const pickIntent = [
  { id: 'sw-pick-1', who: 'o-sA', q: 'Φ18×9000 申请二十吨', expect: {}, stub: { call: 'draftPlan', args: DRAFT, reply: '好的。' }, check: r => !!(fm(r).pick && fm(r).pick.t === '按此提') && !r.raw.draft },
  { id: 'sw-pick-2', who: 'o-sA', q: '提 Φ18×9000 二十吨 申请', expect: {}, stub: { call: 'draftPlan', args: DRAFT, reply: '好的。' }, check: r => !fm(r).pick }   // 明说「提」：不拦
];
const revLevel = [
  { id: 'sw-rev-1', who: 'o-sA', q: '把 Φ18×9000 库存减 20 吨', expect: {}, stub: { say: '好的。' }, check: r => r.text === '改单、核减库存需你在库存页操作' && !!(fm(r).go && fm(r).go.url === '/pages/stock/index') },
  { id: 'sw-rev-2', who: 'o-sA', q: '库存减少了多少', expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: {} }, check: r => !/需你在库存页操作/.test(r.text) }   // 读数问句不拦
];
const weekPart = [
  { id: 'sw-wk-1', who: 'o-bT', q: '', params: { quick: 'week' }, expect: {}, stub: { say: '好的。' }, check: r => !!(fm(r).wk2 && fm(r).wk2.cells.length === 3 && fm(r).wk2.cells[0].k === '已完成（段）') },
  { id: 'sw-wk-2', who: 'o-bT', q: '补做回款研判', expect: {}, stub: { say: '好的。' }, check: r => !!(fm(r).wk2 && fm(r).wk2.parts.length === 1 && fm(r).wk2.parts[0].n === '回款研判') }
];

// ---- m23 ----
const WEEKLY = { who: 'o-bT', q: '周报研判', params: { skill: 'weekly', byButton: true }, expect: {}, stub: { call: 'getBizSummary', args: {}, reply: '本周经营平稳。' } };
const m23 = {
  remind: [{ id: 'sw-m-remind', who: 'o-sA', q: 'Φ18×9000 还有多少', history: histN(5, 'Φ18×9000 还有多少'), expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: { spec: 'Φ18×9000' } }, check: r => /硬规则再提一遍/.test(r.ptext) }],
  clearTools: [{ id: 'sw-m-clear', who: 'o-bT', q: '各规格库存都看一下', expect: {}, stub: { calls: [{ call: 'getDaily', args: {} }, { call: 'getBizSummary', args: {} }, { call: 'getStock', args: {} }, { call: 'getMargin', args: {} }, { call: 'getStockValue', args: {} }, { call: 'getHolding', args: {} }] }, check: r => /旧结果已清/.test(r.ptext) }],
  rules: [{ id: 'sw-m-rules', who: 'o-bT', q: 'Φ18×9000 库存还有多少', expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: { spec: 'Φ18×9000' } }, check: r => !/保本价/.test(JSON.stringify((r.trace[0] || {}).sys || '')) }],   // 非算法类问句：system 不再带算法两条
  qtpl: [{ id: 'sw-m-qtpl', who: 'o-sA', q: 'Φ18×9000 还剩多少', expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: { spec: 'Φ18×9000' } }, check: r => (r.trace || []).length === 0 }],
  prefix: [{ id: 'sw-m-prefix', who: 'o-bT', q: 'Φ18×9000 库存还有多少', expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: { spec: 'Φ18×9000' } }, check: r => { try { const P = require('../../cloudfunctions/ai/prefixkey.js'); return !!r.ptools && r.ptools === JSON.stringify(P.sortDeep(JSON.parse(r.ptools))); } catch (e) { return false; } } }],
  wide: [{ id: 'sw-m-wide', who: 'o-bT', q: '这周库存哪里不对', expect: {}, stub: { call: 'getStock', args: { spec: 'Φ18×9000' } }, check: r => /先宽后窄/.test(r.ptext) }],
  draft2: [Object.assign({ id: 'sw-m-draft2', check: r => (r.trace || []).length >= 3 }, WEEKLY)],
  draft3: [Object.assign({ id: 'sw-m-draft3', check: r => /自查/.test(r.ptext) }, WEEKLY)],
  proof: [Object.assign({ id: 'sw-m-proof', check: r => /核对依据/.test(r.text) }, WEEKLY)],
  checklist: [Object.assign({ id: 'sw-m-check', check: r => /本次没取到/.test(r.text) }, WEEKLY)],
  keepTurns: [{ id: 'sw-m-keep', who: 'o-sA', q: 'Φ18×9000 还有多少', history: histN(7, 'Φ18×9000 还有多少，顺便看看库存周转和最近价格走势'), expect: { tools: ['getStock'] }, stub: { call: 'getStock', args: { spec: 'Φ18×9000' } }, check: r => !/早前对话摘要/.test(r.ptext) }]   // keepTurns=8 时 10 条历史全留不压缩；关时默认只留末 4 条，早前压成摘要
};
module.exports = { ambRead, sumDim, pickIntent, revLevel, weekPart, m23 };
