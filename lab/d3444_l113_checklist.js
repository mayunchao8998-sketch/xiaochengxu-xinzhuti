// -*- coding: utf-8 -*-
// d3444 · 问088 L113 周报取数清单（程序生成、只改 passes）。（写好未跑）
// 反证：allpass 初值直接标通过、noallow 不看岗位工具表、denied 把被拒的算通过、relabel 标记时改了清单文字、nomiss 没取到也不点明、noflag 入口不看开关。
const L = require('./lib_d313x');
const LD = 'cloudfunctions/ai/longdraft.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  allpass: [LD, 'label: it.label, tool: it.tool, passes: false', 'label: it.label, tool: it.tool, passes: true'],
  noallow: [LD, 'allowed.indexOf(it.tool) >= 0', 'true'],
  denied: [LD, 'o => o && !o.denied && o.result', 'o => o && o.result'],
  relabel: [LD, 'Object.assign({}, it, { passes:', 'Object.assign({}, it, { label: it.label + "x", passes:'],
  nomiss: [LD, "if (list) { const n = missingNote(list); if (n) out.notes.push(n); }", ''],
  noflag: [LD, "m.checklist === true ? mark", "true ? mark"]
};
L.mutate(MUTS);
const D = require('../cloudfunctions/ai/longdraft.js');
const AL = ['getBizSummary', 'getStock', 'getDaily'];
const l0 = D.build('weekly', AL);
L.ok(l0.length === 3 && l0.every(i => i.passes === false), '1 清单由程序生成，初值全未通过');
L.ok(D.build('weekly', ['getStock']).length === 1 && D.build('reconcile', AL).length === 0, '2 只留本岗位工具表里有的项，别的技能无清单');
const okR = t => ({ tool: t, result: { text: '有数' } });
const l1 = D.mark(l0, [okR('getBizSummary'), { tool: 'getStock', denied: true, result: { text: '拒' } }, { tool: 'getDaily', result: { error: 'x' } }]);
L.ok(l1[0].passes === true && l1[1].passes === false && l1[2].passes === false, '3 取到数的才通过；被拒、报错的不算');
L.ok(l1.every((it, i) => it.id === l0[i].id && it.label === l0[i].label && it.tool === l0[i].tool), '4 标记只改 passes，其余字段原样');
L.ok(l0.every(i => i.passes === false), '5 标记不改原清单');
L.ok(/本次没取到：库存、经营要点与风险/.test(D.missingNote(l1)), '6 没取到的项点明待核');
L.ok(D.missingNote(D.mark(l0, AL.map(okR))) === '', '7 全取到不加话');
(async () => {
  const r = await D.finish({ m23: { checklist: true }, skillId: 'weekly', allowed: AL, q: 'q', text: '结论。', outs: [okR('getBizSummary')] });
  L.ok(/本次没取到：库存/.test(r.text) && r.list.length === 3, '8 开关开：答后点明没取到的项并带出清单');
  const r2 = await D.finish({ m23: { checklist: false }, skillId: 'weekly', allowed: AL, q: 'q', text: '结论。', outs: [] });
  L.ok(r2.text === '结论。' && r2.list === null, '9 开关关：原样不动');
  const ix = L.src(IX);
  L.ok(ix.indexOf("require('./longdraft.js').finish(") > 0 && ix.indexOf('ctx.m23.checklist || ctx.m23.proof || ctx.m23.draft2 || ctx.m23.draft3') > 0, '10 入口只在任一开关开时接');
  L.done(__filename, MUTS);
})();
