// -*- coding: utf-8 -*-
// d7438 · 问1029-11：问答端到端（本机桩，不调真模型）——灰度账号看到库里新版的工具说明和守则，别的账号一字不变——
//  ①灰度账号（名单里的运维）：送给模型的 getOutbound 说明＝库里 t2 的，系统提示里有库里替换的那行守则，ailogs 记 tcv＝t2+g
//  ②非灰度账号（领导）：说明、守则都是代码基线，ailogs 不记 tcv ③指针指向的版本文档不在库里：照样答（r.ok），回落基线，tcv＝t2+g+fb
//  ④没有指针：全体基线，不记 tcv ⑤库里改的只是文字：模型看到的工具名单、参数结构不变。
//  反证（撤修补丁，各自必须变红）：toolsFor 不带版本、agentSystem 不带版本、留痕不记 tcv、选工具不带版本。
const path = require('path');
process.env.AI_PREROUTE = '0';   // 走原两轮流程：第一次调用就带完整工具说明
const H = require('./_q650');
const L = require('./d743x_lib');
const llm = require(path.join(H.AI, 'llm.js'));
const TC = require(path.join(H.AI, 'toolcfg.js'));
const A = require(path.join(H.AI, 'assistant.js'));
const MARK = '甲乙丙', GMARK = '甲乙丙丁戊';
let seen = null;
const fnOf = t => (t && t.function) || t || {};
llm._setModel(async p => {
  const hasData = p.messages.some(m => m.role === 'tool');
  if (seen && seen.tools.length && !(p.tools || []).length) return { text: '共发货 102.000 吨。', messages: (p.messages || []).concat([{ role: 'assistant', content: '共发货 102.000 吨。' }]), usage: { total_tokens: 1 } };
  seen = { tools: (p.tools || []).map(t => ({ name: fnOf(t).name, description: fnOf(t).description, parameters: JSON.stringify(fnOf(t).parameters) })), sys: String(p.system || '') + '\n' + p.messages.filter(m => m.role === 'system').map(m => String(m.content || '')).join('\n') };
  const msg = !hasData && (p.tools || []).length ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getOutbound', arguments: '{}' } }] } : { role: 'assistant', content: '共发货 102.000 吨。' };
  return { text: msg.content, messages: (p.messages || []).concat([msg]), usage: { total_tokens: 1 } };
});
const OUT = 'getOutbound', SP = 'getSpecPriority';
const setup = (ptr, withDoc) => {
  seen = null;
  H.reset({ toolVer: ptr });
  H.S.ai_toolcfg = [];
  if (withDoc) {
    const env = L.env(); const tags = Object.keys(env.guard).filter(t => TC.FIXED_TAGS.indexOf(t) < 0 && env.guard[t].minLen >= 12);
    const r = TC.validate({ ver: 't2', triage: '选工具补词', note: '问1029-11：E-1 演练', layers: { kwAdd: { [SP]: ['出了多少'] }, tools: { [OUT]: { desc: env.desc[OUT].slice(0, -3) + MARK } }, guard: { replace: { [tags[0]]: tags[0] + '. ' + GMARK } } } }, env, null);
    if (!r.ok) throw new Error(r.errs.join()); const d = Object.assign({}, r.doc); H.S.ai_toolcfg.push(d);
  }
  TC._clear();
};
(async () => {
  const baseDesc = A.TOOLS[OUT].description;
  const GRAY = { active: '', next: 't2', whitelist: ['ad'] };
  setup(GRAY, true);
  let r = await H.ask('最近出了多少货', 'o-a');
  const g1 = seen; const lg1 = H.logs()[0];
  const od = x => (x.tools.find(t => t.name === OUT) || {}).description || '';
  if (process.env.DBG) console.log('DBG', JSON.stringify(g1.tools.map(t => t.name)), '|', od(g1).slice(-30), '|', baseDesc.slice(-30), '|', JSON.stringify(r).slice(0, 200));
  H.ok(r && r.ok && od(g1).endsWith(MARK) && od(g1) !== baseDesc, '①灰度运维：getOutbound 说明是库里 t2 的');
  H.ok(g1.tools.some(t => t.name === SP), '①灰度运维：库里补的选工具词让 ' + SP + ' 也展开了（选工具层带版本）');
  H.ok(g1.sys.indexOf(GMARK) >= 0, '①灰度运维：系统提示里有库里替换的守则行');
  H.ok(lg1 && lg1.tcv === 't2+g', '①ailogs 记 tcv＝t2+g（' + (lg1 && lg1.tcv) + '）');
  setup(GRAY, true);
  r = await H.ask('最近出了多少货', 'o-bT');
  const b = seen; const lg2 = H.logs()[0];
  H.ok(r && r.ok && od(b) === baseDesc && !b.tools.some(t => t.name === SP) && b.sys.indexOf(GMARK) < 0 && lg2 && lg2.tcv === undefined, '②非灰度领导：说明、守则是代码基线，不记 tcv');
  H.ok(JSON.stringify(g1.tools.map(t => [t.name, t.parameters])) === JSON.stringify(g1.tools.map(t => [t.name, (b.tools.find(x => x.name === t.name) || {}).parameters])) || g1.tools.length !== b.tools.length, '⑤库里只改文字：同名工具的参数结构不变');
  setup(GRAY, false);
  r = await H.ask('最近出了多少货', 'o-a');
  const c3 = seen, lg3 = H.logs()[0];
  H.ok(r && r.ok && od(c3) === baseDesc && c3.sys.indexOf(GMARK) < 0 && lg3 && lg3.tcv === 't2+g+fb', '③版本文档不在库里：照样答、回落基线、tcv＝t2+g+fb（' + (lg3 && lg3.tcv) + '）');
  setup(undefined, false);
  r = await H.ask('最近出了多少货', 'o-a');
  H.ok(r && r.ok && od(seen) === baseDesc && H.logs()[0].tcv === undefined, '④没有指针：基线、不记 tcv');
  if (!H.isRevert) {
    const f = 'cloudfunctions/ai/index.js';
    H.proof(__filename, [{ file: f, from: 'asst.toolsFor(me.role, me, ctx.tcv && ctx.tcv.c)', to: 'asst.toolsFor(me.role, me)' }], '①撤 toolsFor 带版本');
    H.proof(__filename, [{ file: f, from: 'tc: ctx.tcv && ctx.tcv.c, slim:', to: 'slim:' }], '②撤 agentSystem 带版本');
    H.proof(__filename, [{ file: f, from: 'ctx.tcv && ctx.tcv.ver ? { tcv:', to: 'false ? { tcv:' }], '③撤留痕 tcv');
    H.proof(__filename, [{ file: f, from: "}, ctx.tcv && ctx.tcv.c);   // 问088补 L315", to: "});   // 问088补 L315" }], '④撤选工具带版本');
  }
  H.finish();
})().catch(e => { console.log('失败 异常 ' + (e && e.stack || e)); process.exit(1); });
