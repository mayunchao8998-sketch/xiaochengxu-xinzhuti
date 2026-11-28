// -*- coding: utf-8 -*-
// d3446 · 问088 L114 生成者与评估者分开：成文后另调一次，只核数与口径，不改写。（写好未跑）
// 成本：开关 m23.draft2 开且是周报研判时，每次多 1 次混元调用（输入≈稿子＋提示，输出≈几行）；默认关。
// 反证：rewrite 评估者的话换掉稿子、nofail 不通过也不点明、always 每次都调（不看开关）、anyskill 非周报也调、errkill 评估出错就丢稿。
const L = require('./lib_d313x');
const LD = 'cloudfunctions/ai/longdraft.js';
const MUTS = {
  rewrite: [LD, "if (v === 'fail') out.notes.push('评估未通过，数与口径不作结论。');", "if (v === 'fail') out.text = s.text;"],
  nofail: [LD, "if (v === 'fail') out.notes.push", "if (false) out.notes.push"],
  always: [LD, "if (m.draft2 === true && sid === 'weekly')", "if (sid === 'weekly')"],
  anyskill: [LD, "if (m.draft2 === true && sid === 'weekly')", "if (m.draft2 === true)"],
  errkill: [LD, "log({ step: 'eval-error',", "out.text = ''; log({ step: 'eval-error',"]
};
L.mutate(MUTS);
const D = require('../cloudfunctions/ai/longdraft.js');
const mk = reply => { const st = { n: 0, prompts: [] }; st.callModel = async u => { st.n++; st.prompts.push(u); if (reply instanceof Error) throw reply; return { text: reply, usage: { total_tokens: 100 } }; }; return st; };
(async () => {
  let st = mk('通过'), logs = [];
  let r = await D.finish({ m23: { draft2: true }, skillId: 'weekly', allowed: [], q: 'q', text: '稿子原文。', outs: [], callModel: st.callModel, log: x => logs.push(x) });
  L.ok(st.n === 1 && r.text === '稿子原文。' && logs[0].verdict === 'pass', '1 通过：只多 1 次调用、稿子原样');
  st = mk('不通过\n毛利口径不对');
  r = await D.finish({ m23: { draft2: true }, skillId: 'weekly', allowed: [], q: 'q', text: '稿子原文。', outs: [], callModel: st.callModel });
  L.ok(r.text.indexOf('稿子原文。') === 0 && /评估未通过，数与口径不作结论/.test(r.text) && r.text.indexOf('待核') < 0 && r.text.indexOf('毛利口径不对') < 0, '2 不通过：稿子不改写，只点明不作结论（不出待核）');
  L.ok(/不改写/.test(st.prompts[0]) && /先进先出/.test(st.prompts[0]) && /未来单不算在库/.test(st.prompts[0]), '3 评估提示只核数与口径，且带业务口径');
  st = mk('通过');
  await D.finish({ m23: {}, skillId: 'weekly', allowed: [], q: 'q', text: 'x', outs: [], callModel: st.callModel });
  L.ok(st.n === 0, '4 开关关：不多调用');
  await D.finish({ m23: { draft2: true }, skillId: 'reconcile', allowed: [], q: 'q', text: 'x', outs: [], callModel: st.callModel });
  L.ok(st.n === 0, '5 非周报研判：不调用');
  st = mk(new Error('超时'));
  r = await D.finish({ m23: { draft2: true }, skillId: 'weekly', allowed: [], q: 'q', text: '稿子原文。', outs: [], callModel: st.callModel });
  L.ok(r.text === '稿子原文。', '6 评估调用失败：原稿不受影响');
  L.ok(D.verdict('通过') === 'pass' && D.verdict('不通过\n问题') === 'fail' && D.verdict('') === 'unknown', '7 结论解析：不通过不会被当成通过');
  L.done(__filename, MUTS);
})();
