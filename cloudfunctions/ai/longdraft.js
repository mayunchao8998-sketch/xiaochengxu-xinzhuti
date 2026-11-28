// -*- coding: utf-8 -*-
// 问088 L113／L114／L115／L142 长稿（周报研判等点名技能的回答）的收尾：全部挂在 m23 开关后，默认关。
//  L113 取数清单：清单项由程序按岗位工具表生成，passes 只由程序按本轮工具结果改，模型改不了；没取到的项在答后点明「待核」。
//  L115 交付证据：答后由程序附「核对依据」（本轮实际取到数的工具），没取到数就直说没有依据，不让「已办好」只靠一句话。
//  L114 评估者分开：成文后另调一次混元，只核数与口径，不改写；结论只留痕，不通过时答后点明。多 1 次混元调用。
//  L142 三步：草稿（即首答）→ 按清单自查 → 改写；每步留日志（ctx.draftLog）。多 2 次混元调用（连首答约 3 倍）。
// draft2 与 draft3 同开时只走 draft3（它自带自查）。改写稿必须过核数（check）才换，否则保留原稿。
const SKILLS_WITH_PROOF = ['weekly', 'reconcile', 'planDraft'];
const LABEL = { getBizSummary: '经营汇总', getStock: '库存', getDaily: '经营要点与风险', getMargin: '毛利', getStockValue: '库存货值', getArrivals: '到货' };
const ITEMS = {
  weekly: [
    { id: 'summary', label: '经营汇总', tool: 'getBizSummary' },
    { id: 'stock', label: '库存', tool: 'getStock' },
    { id: 'daily', label: '经营要点与风险', tool: 'getDaily' }
  ]
};

// 程序生成清单：只留本岗位工具表里有的项，passes 初值全 false
function build(skillId, allowed) {
  const list = ITEMS[skillId] || [];
  return list.filter(it => Array.isArray(allowed) && allowed.indexOf(it.tool) >= 0).map(it => ({ id: it.id, label: it.label, tool: it.tool, passes: false }));
}
const okOut = o => o && !o.denied && o.result && !o.result.error && o.result.text;
// 只改 passes：id、label、tool 一律照原样返回（深拷贝）
function mark(list, outs) {
  return (list || []).map(it => Object.assign({}, it, { passes: (outs || []).some(o => o.tool === it.tool && okOut(o)) }));
}
function missingNote(list) {
  const miss = (list || []).filter(it => !it.passes).map(it => it.label);
  return miss.length ? '本次没取到：' + miss.join('、') + '，相关结论暂不下。' : '';
}
const labelOf = t => LABEL[t] || t;
function proofLine(outs) {
  const got = [];
  (outs || []).forEach(o => { if (okOut(o) && got.indexOf(labelOf(o.tool)) < 0) got.push(labelOf(o.tool)); });
  return got.length ? '核对依据：本次已取到' + got.join('、') + '的系统数据。' : '核对依据：本次没有取到系统数据，以上不作结论依据。';
}
const evalPrompt = (text, listTxt) => '你是评估者，不改写、不补充，只核对下面这份稿子。\n只核两件事：一、稿里的数是否都能在本轮工具结果里找到出处；二、口径是否合规（毛利、库存货值按先进先出；未来单不算在库；不写没有依据的原因）。\n第一行只写「通过」或「不通过」；不通过再逐条写出问题，每条一句，不写新的数字。\n' + (listTxt ? '取数清单：' + listTxt + '\n' : '') + '【稿】\n' + text;
const selfPrompt = (text, listTxt) => '下面是你刚写的草稿。请对照清单自查：数是否都有出处、口径是否合规（先进先出，未来单不算在库）、有没有没依据的原因、清单项是否都覆盖。\n第一行只写「无问题」或「有问题」；有问题再逐条写，每条一句，不写新的数字。\n' + (listTxt ? '清单：' + listTxt + '\n' : '') + '【草稿】\n' + text;
const rewritePrompt = (q, text, issues) => '用户问：' + q + '\n下面是草稿和自查发现的问题。按问题改写成最终稿：数只用工具结果里有的，不加新数；没问题的句子保持原样。\n只输出改写后的最终稿。\n【草稿】\n' + text + '\n【自查问题】\n' + issues;
const verdict = t => { const f = String(t || '').trim().split(/\n/)[0]; return /^不通过|^有问题/.test(f) ? 'fail' : (/^通过|^无问题/.test(f) ? 'pass' : 'unknown'); };
// env: { m23, skillId, allowed, q, text, outs, callModel(user)->{text,usage,...}, check(text)->坏数数组, log(entry) }
// 返回 { text, list, notes:[…] }；任何一步失败都不影响原稿
async function finish(env) {
  const m = env.m23 || {}, sid = env.skillId, out = { text: env.text, notes: [], list: null };
  if (!sid) return out;
  const list = m.checklist === true ? mark(build(sid, env.allowed), env.outs) : null;
  out.list = list;
  const listTxt = list && list.length ? list.map(i => i.label).join('、') : '';
  const log = env.log || (() => {});
  if (m.draft3 === true && sid === 'weekly') {
    log({ step: 'draft', chars: out.text.length });
    try {
      const s = await env.callModel(selfPrompt(out.text, listTxt));
      const v = verdict(s.text); log({ step: 'selfcheck', verdict: v, tokens: Number(s.usage && s.usage.total_tokens) || 0 });
      if (v === 'fail') {
        const r = await env.callModel(rewritePrompt(env.q, out.text, String(s.text || '').split(/\n/).slice(1).join('\n').slice(0, 600)));
        const t = String(r.text || '').trim();
        const bad = env.check ? env.check(t) : [];
        const ok = !!t && !bad.length;
        log({ step: 'rewrite', accepted: ok, tokens: Number(r.usage && r.usage.total_tokens) || 0 });
        if (ok) out.text = t;
      }
    } catch (e) { log({ step: 'draft3-error', err: String(e && e.message || e).slice(0, 120) }); }
  } else if (m.draft2 === true && sid === 'weekly') {
    try {
      const s = await env.callModel(evalPrompt(out.text, listTxt));
      const v = verdict(s.text); log({ step: 'eval', verdict: v, tokens: Number(s.usage && s.usage.total_tokens) || 0 });
      if (v === 'fail') out.notes.push('评估未通过，数与口径不作结论。');
    } catch (e) { log({ step: 'eval-error', err: String(e && e.message || e).slice(0, 120) }); }
  }
  if (list) { const n = missingNote(list); if (n) out.notes.push(n); }
  if (m.proof === true && SKILLS_WITH_PROOF.indexOf(sid) >= 0) out.notes.push(proofLine(env.outs));
  if (out.notes.length) out.text = out.text.replace(/\s+$/, '') + '\n' + out.notes.join('');
  return out;
}
module.exports = { build, mark, missingNote, proofLine, evalPrompt, selfPrompt, rewritePrompt, verdict, finish, ITEMS, SKILLS_WITH_PROOF };
