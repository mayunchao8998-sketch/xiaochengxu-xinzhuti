// -*- coding: utf-8 -*-
// 问1020-03：专名写法核对。单号、客户名、天数只许照工具结果的写法写；成文后程序核，对不上并入 nocall.fab 的违规项，
// 走原有「带说明重写一次 → 仍不对整句删换固定句」路径（不另起一套、不改写模型原话）。纯程序，不调模型。
// 只判三类，且尽量不误伤：
//   单号：答里的单号（XX-yymmdd-NN 一类）不在本轮工具结果／问句／用户上文里；有近似写法的在说明里点出应写哪个。
//   客户名：答里的「某某公司／钢铁／贸易…」不在工具结果里，但与工具结果里某个名字高度相似（只差字、少字）——判「写法不一致」；
//     完全不相似的外部名字（行情、常识里提到的）不判，免得误伤。
//   天数：句子在说账龄／逾期／已过几天，数字 N 不在工具结果／问句里出现过。
'use strict';
const DOC = /[A-Z]{2,6}-\d{6}-\d{2,4}/g;
const NAME = /[一-龥]{2,12}(?:有限公司|公司|钢铁|钢厂|贸易|物流|商贸|集团|实业)/g;
const AGE = /账龄|逾期|超期|已(?:经)?(?:过|超|拖|欠)|未回款|拖了/;
const SENT = /[^。！？!?；;\n]+[。！？!?；;]?/g;
const bigrams = s => { const a = String(s).replace(/(?:有限公司|公司)$/, ''), r = new Set(); for (let i = 0; i + 1 < a.length; i++) r.add(a.slice(i, i + 2)); return r; };
function sim(a, b) {
  const x = bigrams(a), y = bigrams(b); if (!x.size || !y.size) return 0;
  let n = 0; x.forEach(g => { if (y.has(g)) n++; });
  return n / Math.max(x.size, y.size);
}
const editNear = (a, b) => { if (a === b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) if (a[i] !== b[i] && ++d > 2) return false; return d > 0; };
const uniq = a => a.filter((x, i) => a.indexOf(x) === i);
// 返回 [{ kind:'spell', hit, sent, say }]
function check(text, q, outs, srcText) {
  const t = String(text == null ? '' : text), items = [];
  const oks = (outs || []).filter(o => o && !o.denied && o.result && !o.result.error && !o.result.refused);
  if (!t || !oks.length) return items;
  const toolB = oks.map(o => JSON.stringify(o.result || {}) + JSON.stringify(o.args || {})).join('\n');
  const userB = String(q == null ? '' : q) + '\n' + String(srcText || '');
  const basis = toolB + '\n' + userB;
  const toolNames = uniq(toolB.match(NAME) || []), toolDocs = uniq(toolB.match(DOC) || []);
  (t.match(SENT) || []).forEach(s => {
    const sent = s.trim(); if (!sent) return;
    const push = (hit, say) => { if (!items.some(x => x.hit === hit)) items.push({ kind: 'spell', hit, sent, say }); };
    for (const d of (s.match(DOC) || [])) {
      if (basis.indexOf(d) >= 0) continue;
      const near = toolDocs.filter(x => editNear(x, d));
      push(d, '单号「' + d + '」不在查到的结果里' + (near.length ? '，查到的写法是「' + near[0] + '」' : '') + '：单号只能照工具结果原样写，没有就说没查到。');
    }
    for (const n of uniq(s.match(NAME) || [])) {
      // 匹配会把前面的叙述字带进来（「购货单位是山西…公司」）：工具里有以它结尾的写法、或它的某个后缀就是工具里的写法，都算照写
      if (basis.indexOf(n) >= 0 || toolNames.some(x => n.endsWith(x))) continue;
      let best = '', bs = 0, bc = '';
      toolNames.forEach(x => { for (let i = 0; i + 4 <= n.length; i++) { const c = n.slice(i), v = sim(c, x); if (v > bs || (v === bs && c.length > bc.length)) { bs = v; best = x; bc = c; } } });
      if (best && bs >= 0.6) push(bc, '客户名「' + bc + '」和查到的写法不一致，应写「' + best + '」：客户名只能照工具结果原样写。');
    }
    if (AGE.test(s)) {
      const nums = new Set((basis.match(/\d+/g) || []).map(Number));
      for (const m of s.matchAll(/(\d{1,4})\s*天/g)) if (!nums.has(Number(m[1]))) push(m[0], '「' + m[0] + '」的天数在查到的结果里找不到：天数只用工具结果里给的，没有就不报。');
    }
  });
  return items;
}
module.exports = { check, sim };
