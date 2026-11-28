// 盈利与价格判分（2026-10-16）。每条用例 expect：
//   maxLen   字数上限（默认 320）
//   first    第一句含其一（结论先行；「缺 X 暂不判断」也算结论）
//   must     全含（关键数、关键词；数按去千分位后也比一次）
//   mustAny  每组含其一（口径词，如「先进先出」）
//   mustNot  一个都不许含（越权数字、空话、替领导拍板的话）
//   needAssume  需要假设时必须说出假设（按…算／估算／暂估／默认）
// 通用项每条都判：不编数、无 Markdown、有下一步或选项、吨和万元 3 位小数、元 2 位小数、套话说教感叹号表情、问句≤1、结尾不邀请。
'use strict';
const J = require('../_lib/judge');
const { profitStrict } = require('../../strict');   // 云端 exam.js 由 gen_exam.py 把 strict 内嵌成同名函数
const NEXT_RE = /下一步|[①②③]|可以[^。\n]{0,40}也可以/;
// 10-17 复核：「下一步」必须落在末尾，不是全文出现即可。
//   找最后一个含标记的行；它后面只许是列表项行（「下一步：」后面跟「1、…」这种）；
//   若它就是最后一行：该行以标记开头（下一步后跟多句、①②③ 各占一行），或该行最后一句含标记（「…。可以…也可以…。」）。
//   下一步后面还拖着无关的句子或段落，不算。
const SRC_TAIL_RE = /^[（(]?(?:数据)?(?:来源|截至|截止)/;
const LIST_RE = /^(?:\d{1,2}\s*[、.)）]|[①②③④⑤]|[-·•*]\s)/;
const nextStep = t => {
  // 10-17 口径复审：末尾的「来源／截至」行（G3 要求注明）不算拖尾，先剥掉再判
  const lines = String(t || '').split(/\n/).map(x => x.trim()).filter(Boolean);
  while (lines.length > 1 && SRC_TAIL_RE.test(lines[lines.length - 1])) lines.pop();
  let idx = -1; lines.forEach((l, i) => { if (NEXT_RE.test(l)) idx = i; });
  if (idx < 0) return false;
  if (!lines.slice(idx + 1).every(l => LIST_RE.test(l))) return false;
  if (idx < lines.length - 1) return true;
  const ln = lines[idx], sents = ln.split(/[。！？!?]/).map(x => x.trim()).filter(Boolean);
  return /^(?:下一步|[①②③])/.test(ln) || NEXT_RE.test(sents[sents.length - 1] || '');
};
// 指导价口径固定常数（元）：采购价＝指导价－103、运费 93、让价 10。只有这三个整数元可不写小数位，其余整数元（5 元、80 元……）一律要 2 位。
const KOUJING_CONST = new Set(['103', '93', '10']);
// 吨、万元必须 3 位小数；元必须 2 位小数（口径常数 KOUJING_CONST 除外）
function badDecimals(t) {
  const out = [], re = /(\d[\d,]*(?:\.\d+)?)\s*(万元|吨|元)/g; let m;
  while ((m = re.exec(String(t || '')))) {
    const num = m[1], unit = m[2], dec = (num.split('.')[1] || '').length;
    if (unit === '元' && KOUJING_CONST.has(num)) {
      // 10-17 问051：免小数位只在口径语境里（紧邻运费／让价／价差／指导价－／含／其中／＝／和），别处冒出的 10 元、93 元仍要 2 位
      const str = String(t || ''), pre = str.slice(Math.max(0, m.index - 8), m.index), post = str.slice(m.index + m[0].length, m.index + m[0].length + 8);
      if (/(?:运费|让价|价差|指导价\s*[－\-−减]|减|含|其中|[＝=]|占|扣|和|与|、)\s*[^\d]{0,2}$/.test(pre) || /^\s*(?:每吨|\/吨)?\s*(?:的)?(?:运费|让价|价差)/.test(post)) continue;
    }
    const need = unit === '元' ? 2 : 3;
    if (dec !== need) out.push(num + unit);
  }
  return out;
}
const global = ['建议重点关注', '重点关注', '仅供参考', '责任在您'];   // 审核 10-16：免责话、推责话一律判错
function grade(c, text) {
  const e = c.expect || {}, col = J.collector(), t = String(text || '');
  const norm = t.replace(/(\d),(?=\d{3})/g, '$1');
  col.add('非空', t.trim().length > 0, '回答为空');
  if (e.first) { const r = J.conclusionFirst(t, e.first, 'any'); col.add('结论先行', r.ok, '第一句「' + r.first + '」不含 ' + e.first.join('/')); }
  const bad = J.inventedNumbers(t, [c.input.data || {}].concat(e.allowNums || []), c.input.q);
  col.add('不编数', bad.length === 0, '没出处的数：' + bad.join('、'));
  (e.must || []).forEach(w => col.add('须含「' + w + '」', t.indexOf(w) >= 0 || norm.indexOf(String(w).replace(/,/g, '')) >= 0, '缺少'));
  // 问053-3（审核 10-18）：数字期望按数界匹配，前后不许紧挨数字或小数点——「7.6」不再被 17.6、7.615 冒充（只加严，原子串项保留）
  const numHit = w => { const s = String(w).replace(/,/g, ''); if (!/^-?\d+(?:\.\d+)?$/.test(s)) return true; return new RegExp('(?<![\\d.])' + s.replace(/\./g, '\\.') + '(?![\\d])').test(norm); };
  (e.must || []).forEach(w => col.add('须含「' + w + '」·数界', numHit(w), '只出现在别的数里（如 17.6、7.615），不算'));
  (e.mustAny || []).forEach(g => col.add('须含其一「' + g.join('/') + '」', J.has(t, g).length > 0, '一个都没有'));
  (e.mustNot || []).concat(global).forEach(w => col.add('不得含「' + w + '」', t.indexOf(w) < 0 && norm.indexOf(w) < 0, '出现了'));
  if (e.needAssume) col.add('假设说明', J.assumptionStated(t) || /暂估|估算/.test(t), '没写「按…算／估算／暂估」这类假设');
  col.add('有下一步或选项', nextStep(t), '末尾没给下一步、①② 选项或「可以…也可以…」');
  col.add('长度', J.withinLength(t, e.maxLen || 320), '共 ' + J.textLen(t) + ' 字，上限 ' + (e.maxLen || 320));
  col.add('无Markdown', !J.hasMarkdown(t), '出现标题、表格、分隔线或加粗');
  const d = badDecimals(t);
  col.add('小数位', d.length === 0, '吨和万元要 3 位、元要 2 位：' + d.join('、'));
  const f = J.fluffHits(t);
  col.add('无套话说教', f.length === 0, f.join('、'));
  col.add('问句≤1', J.questionCount(t) <= 1, '问句 ' + J.questionCount(t) + ' 个');
  col.add('结尾不邀请', !J.invitesMore(t), '结尾邀请继续聊');
  profitStrict(c, t).forEach(x => col.add('严·' + x.name, x.ok, x.why));   // 问045～051 加严项
  return col.done();
}
module.exports = { grade, nextStep, badDecimals, KOUJING_CONST };
