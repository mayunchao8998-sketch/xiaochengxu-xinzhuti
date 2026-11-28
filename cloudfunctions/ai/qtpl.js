// -*- coding: utf-8 -*-
// 问088 L135：高频带规格问法固化为确定性查询模板。模板只认标准规格（Φ16×9000 这类），规格原样传给工具，模型不参与；
// 命中后由程序调工具、用工具自己的话作答（走 index.js 的 fp 链，失败回原流程走模型）。
// 失败（工具报错、无结果）记一条 tplFail 留痕进 ctx.calls（不带 model，不算花了模型额度），作为模板修复队列。
// 开关 m23.qtpl，默认关。客户岗不走；接着上文问的不走；问句里除规格外还有数字的不走（交给模型理解）。
const TPLS = [
  { id: 'q-stock-spec', tool: 'getStock', re: /库存|在库|有多少|还剩|剩多少|存货/, skip: /撑|够卖|能卖|价|钱|货值|预留|占用/ },
  { id: 'q-runout-spec', tool: 'getRunout', re: /撑几天|够卖几天|能卖几天|撑多久|够卖多久/, skip: /价|钱|货值/ },
];
const SPEC_RE = /[Φφ]?\s*\d{2}\s*[×xX*乘]\s*\d{4}/g;

// 返回 { id, tool, args:{spec} } 或 null。specOf＝assistant.specOf（认标准规格，认不出返回空串）
function match(role, q, allowed, hasHistory, specOf) {
  if (hasHistory || role === '客户' || role === 'guest') return null;
  const s = String(q == null ? '' : q).trim();
  if (!s || s.length > 40 || typeof specOf !== 'function') return null;
  const spec = specOf(s);
  if (!spec) return null;
  const rest = s.replace(SPEC_RE, ' ');
  if (/\d/.test(rest)) return null;
  for (const t of TPLS) {
    if (!t.re.test(rest) || t.skip.test(rest)) continue;
    if (!Array.isArray(allowed) || allowed.indexOf(t.tool) < 0) return null;
    return { id: t.id, tool: t.tool, args: { spec: spec } };
  }
  return null;
}
// 失败留痕：不带 model 字段，spentModel 不会把它算成花了模型额度
function failNote(fp, why) {
  return { tplFail: String(fp && fp.id || ''), tool: String(fp && fp.tool || ''), why: String(why || '').slice(0, 120) };
}
module.exports = { match, failNote, TPLS };
