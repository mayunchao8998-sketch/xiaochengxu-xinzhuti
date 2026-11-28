// -*- coding: utf-8 -*-
// d4053 · 2026-10-31 问205-03 qOprReportAI：岗位、单位领导零模型、缓存按 (范围,期间,sourceHash,模板版本)、坏文字不缓存不算用 AI、取数失败零模型。
const path = require('path');
const W = require('../cloudfunctions/api/weeklyreport');
const OT = require('../cloudfunctions/ai/oprtext.js');
const { input } = require('./d600_weeklyreport_math.js');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const per = { kind: 'custom', start: '2026-09-01', end: '2026-09-30' };
const doc = W.build(Object.assign({}, input, { period: per })), ext = W.reportExt({ sources: input.sources, period: per, today: input.today });
const f = OT.facts(doc, ext), prog = OT.program(f);
const GOOD = JSON.stringify({ overall: prog.overall, problems: prog.problems.map(p => ({ id: p.id, text: p.t })), steps: prog.steps.map(p => ({ id: p.id, text: p.t })) });
// d2050_common 会把时钟拨到 09-20，d600 的夹具要真时钟，所以先把数据算好、再装 AI 云函数
const { ai, S, as, seed } = require('./d2050_common');
const llm = require('../cloudfunctions/ai/llm.js');
const WL = require('../cloudfunctions/ai/weeklive.js');
let modelCalls = 0, reply = GOOD, docOut = { doc, ext };
llm._setModel(async () => { modelCalls++; return { text: reply, usage: { total_tokens: 1 } }; });
WL.oprDoc = async () => docOut;
(async () => {
  console.log('\n【d4053】qOprReportAI');
  seed(s => { s.users.push({ _id: 'bU', _openid: 'o-bU', name: '分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }, { _id: 'adm', _openid: 'o-adm', name: '运维', role: 'admin', status: 'active', phoneVerified: true }); s.aichecks = []; });
  const oprChecks = () => (S.aichecks || []).filter(c => c.type === 'oprai');
  as('o-bU'); modelCalls = 0; let r = await ai.main({ action: 'qOprReportAI', period: { kind: 'lastWeek' } });
  ok(r.ok === false && modelCalls === 0, '1 单位领导拒，模型零调用');
  for (const w of ['o-sA', 'o-k']) { as(w); r = await ai.main({ action: 'qOprReportAI', period: { kind: 'lastWeek' } }); ok(r.ok === false && modelCalls === 0, '2 岗位 ' + w + ' 拒，模型零调用'); }
  as('o-bT'); r = await ai.main({ action: 'qOprReportAI', period: { kind: 'lastWeek' } });
  ok(r.ok && r.data.ready && r.data.raw && r.data.cached === false && modelCalls === 1 && oprChecks().length === 1, '3 公司领导：调 1 次模型、返回带占位的文字、写缓存');
  ok(!/\d/.test(String(r.data.raw.overall).replace(/\{\{slot:\w+\}\}/g, '')), '3b 返回文字里没有裸数字（数字全是占位）');
  r = await ai.main({ action: 'qOprReportAI', period: { kind: 'lastWeek' } });
  ok(r.ok && r.data.cached === true && modelCalls === 1, '4 同一份数据再点：命中缓存，模型不再调');
  const k0 = oprChecks()[0]._id; docOut = { doc: Object.assign({}, doc, { sourceHash: 'other' }), ext };
  r = await ai.main({ action: 'qOprReportAI', period: { kind: 'lastWeek' } });
  ok(r.data.cached === false && modelCalls === 2 && oprChecks().length === 2 && oprChecks().some(c => c._id !== k0), '5 数据指纹变了：重新调模型、另存一条缓存');
  docOut = { doc, ext }; S.aichecks = []; reply = '{"overall":"本期销量99吨","problems":[],"steps":[]}'; modelCalls = 0;
  r = await ai.main({ action: 'qOprReportAI', period: { kind: 'lastWeek' } });
  ok(r.ok && r.data.ready && !r.data.raw && modelCalls === 1 && oprChecks().length === 0, '6 模型回裸数字：raw=null，不写缓存');
  docOut = null; modelCalls = 0; r = await ai.main({ action: 'qOprReportAI', period: { kind: 'lastWeek' } });
  ok(r.ok && r.data.ready === false && modelCalls === 0, '7 取不到数据：ready:false，模型零调用');
  console.log('d4053：通过 ' + (n - bad) + '、失败 ' + bad); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
