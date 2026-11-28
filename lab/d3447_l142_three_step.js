// -*- coding: utf-8 -*-
// d3447 · 问088 L142 长稿三步：草稿 → 按清单自查 → 改写，每步留日志。（写好未跑）
// 成本：开关 m23.draft3 开且是周报研判时，首答之后再多 2 次混元调用（自查 1 次；自查有问题才改写 1 次），连首答最多约 3 倍；默认关。
// 反证：badnum 改写稿不核数就换、noaccept 自查没问题也改写、nolog 不留日志、always 不看开关、keepboth 同开 draft2 时还多调评估、errkill 出错丢稿。
const L = require('./lib_d313x');
const LD = 'cloudfunctions/ai/longdraft.js';
const MUTS = {
  badnum: [LD, 'const ok = !!t && !bad.length;', 'const ok = !!t;'],
  noaccept: [LD, "if (v === 'fail') {\n        const r = await", "if (true) {\n        const r = await"],
  nolog: [LD, "log({ step: 'selfcheck',", "void ({ step: 'selfcheck',"],
  always: [LD, "if (m.draft3 === true && sid === 'weekly')", "if (sid === 'weekly')"],
  keepboth: [LD, "} else if (m.draft2 === true && sid === 'weekly') {", "}\n  if (m.draft2 === true && sid === 'weekly') {"],
  errkill: [LD, "log({ step: 'draft3-error',", "out.text = ''; log({ step: 'draft3-error',"]
};
L.mutate(MUTS);
const D = require('../cloudfunctions/ai/longdraft.js');
const mk = replies => { const st = { n: 0, prompts: [] }; st.callModel = async u => { const r = replies[Math.min(st.n, replies.length - 1)]; st.n++; st.prompts.push(u); if (r instanceof Error) throw r; return { text: r, usage: { total_tokens: 100 } }; }; return st; };
const base = { m23: { draft3: true }, skillId: 'weekly', allowed: [], q: '本周怎么样', text: '草稿原文。', outs: [] };
(async () => {
  let st = mk(['无问题']), logs = [];
  let r = await D.finish(Object.assign({}, base, { callModel: st.callModel, log: x => logs.push(x), check: () => [] }));
  L.ok(st.n === 1 && r.text === '草稿原文。' && logs.map(x => x.step).join() === 'draft,selfcheck', '1 自查没问题：只多 1 次调用、不改写、日志两步');
  st = mk(['有问题\n毛利口径没写先进先出', '改写后的最终稿。']); logs = [];
  r = await D.finish(Object.assign({}, base, { callModel: st.callModel, log: x => logs.push(x), check: () => [] }));
  L.ok(st.n === 2 && r.text === '改写后的最终稿。' && logs.map(x => x.step).join() === 'draft,selfcheck,rewrite' && logs[2].accepted === true, '2 自查有问题：改写一次，换成改写稿，日志三步');
  L.ok(/毛利口径没写先进先出/.test(st.prompts[1]) && /草稿原文/.test(st.prompts[1]) && /不加新数/.test(st.prompts[1]), '3 改写提示带上自查问题和草稿，且不许加新数');
  st = mk(['有问题\n补一句', '改写稿里有新数 12345。']); logs = [];
  r = await D.finish(Object.assign({}, base, { callModel: st.callModel, log: x => logs.push(x), check: t => /12345/.test(t) ? ['12345'] : [] }));
  L.ok(r.text === '草稿原文。' && logs[2].accepted === false, '4 改写稿核数不过：保留原稿');
  st = mk(['无问题']);
  await D.finish(Object.assign({}, base, { m23: {}, callModel: st.callModel }));
  L.ok(st.n === 0, '5 开关关：不多调用');
  st = mk(['无问题']);
  await D.finish(Object.assign({}, base, { m23: { draft3: true, draft2: true }, callModel: st.callModel, check: () => [] }));
  L.ok(st.n === 1, '6 draft2 与 draft3 同开：只走三步，不再多评估一次');
  st = mk([new Error('超时')]);
  r = await D.finish(Object.assign({}, base, { callModel: st.callModel, log: x => logs.push(x), check: () => [] }));
  L.ok(r.text === '草稿原文。', '7 自查调用失败：原稿不受影响');
  L.done(__filename, MUTS);
})();
