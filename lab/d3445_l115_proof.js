// -*- coding: utf-8 -*-
// d3445 · 问088 L115 交付附核对证据。（写好未跑）
// 反证：nodenied 被拒的工具也算依据、noempty 没取到数也不说没依据、allskill 任何技能都附、noflag 不看开关、dup 同一工具重复列。
const L = require('./lib_d313x');
const LD = 'cloudfunctions/ai/longdraft.js';
const MUTS = {
  nodenied: [LD, 'o => o && !o.denied && o.result', 'o => o && o.result'],
  noempty: [LD, "'核对依据：本次没有取到系统数据，以上不作结论依据。'", "''"],
  allskill: [LD, 'SKILLS_WITH_PROOF.indexOf(sid) >= 0)', 'true)'],
  noflag: [LD, 'm.proof === true && SKILLS', 'true && SKILLS'],
  dup: [LD, 'got.indexOf(labelOf(o.tool)) < 0', 'true']
};
L.mutate(MUTS);
const D = require('../cloudfunctions/ai/longdraft.js');
const okR = t => ({ tool: t, result: { text: '有数' } });
L.ok(D.proofLine([okR('getBizSummary'), okR('getStock')]) === '核对依据：本次已取到经营汇总、库存的系统数据。', '1 列出本轮真取到数的工具');
L.ok(/没有取到系统数据，以上不作结论依据/.test(D.proofLine([])), '2 一个都没取到：直说没有依据');
L.ok(/没有取到/.test(D.proofLine([{ tool: 'getStock', denied: true, result: { text: 'x' } }])), '3 被拒的不算依据');
L.ok(D.proofLine([okR('getStock'), okR('getStock')]).split('库存').length === 2, '4 同一工具只列一次');
(async () => {
  const base = { skillId: 'weekly', allowed: [], q: 'q', text: '结论。', outs: [okR('getBizSummary')] };
  const r = await D.finish(Object.assign({ m23: { proof: true } }, base));
  L.ok(/核对依据：本次已取到经营汇总/.test(r.text), '5 开关开：周报答后附核对依据');
  L.ok((await D.finish(Object.assign({ m23: { proof: true } }, base, { skillId: 'help' }))).text === '结论。', '6 不在周报、对账、提计划技能里的不附');
  L.ok((await D.finish(Object.assign({ m23: {} }, base))).text === '结论。', '7 开关关：原样不动');
  L.done(__filename, MUTS);
})();
