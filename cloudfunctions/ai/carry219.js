// -*- coding: utf-8 -*-
// 问219-4／217-1：追问沿用上文的人、范围。「十月份」「为什么搜不到」「那上个月呢」这类只补时段或质疑结果的短句，接上上一条用户问句再问，人名、范围不丢。
// 纯程序。只用同一用户上一条问句（前端带来的 history 本人句），换时段词；换了名字／带了新对象的句子不动。
'use strict';
const T = '(?:本月|这个月|这月|上个?月|本周|这周|上周|今年|去年|昨天|今天|前天|明天|后天|大前天|大后天|上季度|\\d{1,2}月份?|[一二三四五六七八九十]{1,2}月份?)';
const PERIOD_ONLY = new RegExp('^(?:那|再|还有|换成|改成|看看|查查)?\\s*' + T + '\\s*(?:的|呢|吧)*\\s*[？?。！]?$');
const DOUBT = /^(?:那|可是|但是)?\s*(?:为什么|为啥|怎么|咋)(?:会)?(?:搜不到|查不到|没有|是0|是零|没数|没查到|少了|不对)[^，。？?]{0,6}[？?。！]?$|^(?:不对|不是吧|再查一下|再查查|查错了)[？?。！]?$/;
const TIME_G = new RegExp(T, 'g');
// 问953 轮3：上一问是点选送来的「2026-11-01 到 2026-11-11毛利按规格看」时，换时段词也要把显式日期区间一并换掉，不然折出「…区间…，上个月」两个时段并存，模型按日期报了本月数
const D1 = '\\d{4}[-/.年]\\d{1,2}[-/.月]\\d{1,2}日?';
const DATE_RANGE = new RegExp(D1 + '\\s*(?:到|至|~|～|—|-|－)\\s*' + D1, 'g');
const DATE_ISO = new RegExp(D1, 'g');
// 问792：展开类追问（「给我具体详情」「详细点」「展开讲讲」）——没有对象词，只要上一问的细节。接上上一条本人问句再问，不让它断成一句没头的话
const ELAB = /^(?:请|麻烦)?(?:你)?(?:给我|帮我|给|再|多|能不能|可以|能)*(?:具体|详细|详尽|展开|细说|细讲|详情)(?:的)?(?:说说|讲讲|说|讲|点|一点|一些|些|详情|情况|内容|数据|信息|看看|吧|呢|吗|下)*[，。？?！!]*$/;
const lastUserRaw = h => { for (let i = (h || []).length - 1; i >= 0; i--) { const m = h[i]; if (m && m.role === 'user' && typeof m.content === 'string' && m.content.trim()) return m.content.trim(); } return ''; };
// 问904：连续短追问（「今天出库情况」→「明天呢」→「昨天的呢」→「那 Φ16 呢」）——上一条本人话是个省略句时，不把省略句当上一问，
// 而是回到最近一条完整问句，再把后面的省略句（补时段／补对象／换规格）按顺序折进去，得到「当前已确认的完整问句」。
// 展开类、质疑类（给我具体详情／为什么搜不到）不折进去；折不动的、没有完整问句的退回原来的「上一条本人话」。
function isFold(m) { m = String(m || '').trim(); return m.length <= 16 && (PERIOD_ONLY.test(m) || OBJ_ONLY.test(m) || AXIS_ONLY.test(m) || SPEC_ONLY.test(m) || (SPEC_BARE.test(m) && /^(?:那|再|还有)|[呢的吧]/.test(m.replace(SPEC_G, '')))); }
function lastUser(h) {
  const users = (h || []).filter(m => m && m.role === 'user' && typeof m.content === 'string' && m.content.trim()).map(m => m.content.trim());
  if (!users.length) return '';
  let a = users.length - 1;
  while (a >= 0 && (isFold(users[a]) || ELAB.test(users[a]) || DOUBT.test(users[a]))) a--;
  if (a < 0 || a === users.length - 1) return users[users.length - 1];
  let q = users[a];
  for (let k = a + 1; k < users.length; k++) {
    if (!isFold(users[k])) continue;
    const r = rewriteStep(users[k], q);
    if (r && r !== users[k]) q = r;
  }
  return q;
}
function rewriteStep(cur, prevQ) { return rewrite(cur, [{ role: 'user', content: prevQ }]); }
// 问235-④：只说一个对象词（「入库」「进货」「库存」「出库」）——接上一条问句的仓库、单位、时间词，对象换成现在这个
const OBJ_ONLY = /^(?:那|再|还有|看看|查查|我问的是)?\s*(入库|进货|到货|库存|出库|发货|出货)\s*(?:呢|吧|的)?\s*[？?。！]?$/;
// 问953 轮6：只换看数维度的短追问（「那客户呢」「按规格看」「再按客户看看」）——没有对象词，接上一条完整问句，把原来的「按…看」换成这一个。
//  不接就断成没头的话，模型反问「哪家客户」（真调 20 轮里 11 轮有这类问句）
const AXIS_ONLY = /^(?:那|再|还有|看看|查查|换成|改成)?\s*(?:按|看)?\s*(客户|规格|业务经理|业务员|仓库)\s*(?:来)?(?:看看|看一下|看下|看|呢|吧|的)*\s*[？?。！]?$/;
const AXIS_TAIL = /[，,、\s]*按?(?:客户|规格|业务经理|业务员|仓库)(?:来)?看(?:看|一下|下)?/g;
function objCarry(cur, prev, today) {
  const m = OBJ_ONLY.exec(cur); if (!m) return cur;
  if (!prev || prev.length < 4 || OBJ_ONLY.test(prev)) return cur;
  try {
    const S = require('./solve239.js'), sol = S.solve(prev, { today: today || new Date().toISOString().slice(0, 10), rangeOf: () => null });
    const sc = sol.范围 || {}, tm = sol.时间 || {};
    const parts = [sc.单位 && sc.单位 !== '*' ? sc.单位 : (sc.单位 === '*' ? '全公司' : ''), sc.仓库 || '', tm.words || ''].filter(Boolean);
    if (!parts.length) return cur;
    return (parts.join('') + m[1] + (/库存/.test(m[1]) ? '' : '多少')).slice(0, 200);
  } catch (e) { return cur; }
}
// 返回改写后的问句；不需要改写返回原句
// 问368：整句就是一个时段（「今年至今（2026-01 至 2026-10-31）」，常是点了 AI 给的选项），没有对象、仓库、单位：按时段只补、不当新问句
function periodReply(cur) {
  if (cur.length > 40) return false;
  try {
    const S = require('./solve239.js'), WH = require('./whfilter.js');
    if (S.objsOf(cur).length || WH.warehouseFrom(cur) || WH.unitFrom(cur)) return false;
    return !!require('./period234.js').resolve(cur, new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10));
  } catch (e) { return false; }
}
// 问754：只换规格的省略句（「改成Φ20×12000」「换成Φ25」）——上一问带规格就把规格换掉再问，不让模型凭空接话不取数
const SPEC_ONLY = /^(?:那|再|还有)?\s*(?:改成|换成|改为|换为|改看|换看)\s*([Φφ]\s?\d{1,2}(?:\s?[×xX*]\s?\d{3,5})?)\s*(?:的|吧|呢)?\s*[？?。！]?$/;
// 问904：「那 Φ16 呢」「Φ16 的呢」——光说规格、带「那」或「呢／的」的省略句，同样换掉上一问的规格（不带这些语气词的裸规格不接，免得误改）
const SPEC_BARE = /^(?:那|再|还有)?\s*([Φφ]\s?\d{1,2}(?:\s?[×xX*]\s?\d{3,5})?)\s*(?:的|吧|呢)*\s*[？?。！]?$/;
function specSwap(cur, history) {
  let m = SPEC_ONLY.exec(cur);
  if (!m) { const b = SPEC_BARE.exec(cur); if (b && /^(?:那|再|还有)|[呢的吧]/.test(cur.replace(b[1], ''))) m = b; }
  if (!m) return null;
  const prev = lastUser(history); if (!prev || prev.length < 4) return null;
  if (!SPEC_G.test(prev)) return SPEC_BARE.test(cur) ? (prev.replace(/[？?。！]+$/, '') + '，' + m[1].replace(/\s/g, '')).slice(0, 200) : null;   // 问904：上一问没带规格＝把规格当筛选补上，不丢上一问的对象和时段
  return prev.replace(/[？?。！]+$/, '').replace(SPEC_G, m[1].replace(/\s/g, '')).slice(0, 200);
}
// 返回 { q 接上文后的整句, base 上一问原句 } 或 null；上一问太短、本身也是追问的不接
function elab(q, history) {
  const cur = String(q || '').trim();
  if (!cur || cur.length > 12 || !ELAB.test(cur)) return null;
  const prev = lastUser(history);
  if (!prev || prev.length < 4 || ELAB.test(prev) || DOUBT.test(prev) || PERIOD_ONLY.test(prev)) return null;
  const base = prev.replace(/[？?。！]+$/, '');
  return { q: (base + '，' + cur.replace(/[？?。！!，]+$/, '')).slice(0, 200), base: prev };
}
function rewrite(q, history) {
  const cur = String(q || '').trim();
  if (!cur) return cur;
  const sw = specSwap(cur, history); if (sw) return sw;
  const el = elab(cur, history); if (el) return el.q;
  if (cur.length > 16 && !periodReply(cur)) return cur;
  const per = PERIOD_ONLY.test(cur) || periodReply(cur), dbt = DOUBT.test(cur);
  if (OBJ_ONLY.test(cur)) return objCarry(cur, lastUser(history));
  const ax = AXIS_ONLY.exec(cur);
  if (ax && !per && !dbt) {
    const pv = lastUser(history);
    if (!pv || pv.length < 4 || PERIOD_ONLY.test(pv) || DOUBT.test(pv) || AXIS_ONLY.test(pv)) return cur;
    return (pv.replace(AXIS_TAIL, '').replace(/[？?。！]+$/, '').replace(/[，,、\s]+$/, '') + '，按' + ax[1] + '看').slice(0, 200);
  }
  if (!per && !dbt) return cur;
  const prev = lastUser(history);
  if (!prev || prev.length < 4 || PERIOD_ONLY.test(prev) || DOUBT.test(prev)) return cur;
  if (per) return (prev.replace(DATE_RANGE, '').replace(DATE_ISO, '').replace(TIME_G, '').replace(/[？?。！]+$/, '').replace(/[，,、\s]+$/, '').replace(/[，,、]{2,}/g, '，') + '，' + cur.replace(/^(?:那|再|还有|换成|改成|看看|查查)\s*/, '').replace(/[的呢吧？?。！]+$/, '')).slice(0, 200);
  return (prev.replace(/[？?。！]+$/, '') + '，' + cur.replace(/[？?。！]+$/, '')).slice(0, 200);
}

// 问260-7（Claude 被纠正时不辩、认错、按纠正重查重答）：用户说「不对，是 Φ18 的」「不是这个，我问的是上个月」——
// 带着纠正内容改写成完整问句重走一遍（换时间词、换规格、否则把纠正内容接在上一问后面）。
// 只认「纠正词＋具体内容」，光说「不对」仍走 DOUBT；上一问本身也是纠正或太短不接。返回 { q, text, prev } 或 null
const CORR = /^(?:不对|不是这个|不是的|不是|错了|搞错了|你搞错了|答错了|说错了|算错了|查错了)[，,。！!、\s]*(?:我(?:问|要|说)的是|我是问|我是要|要的是|应该是|该是|是|按|换成|改成|看)?\s*([^？?]{2,30}?)[。！!？?]?$/;
const SPEC_G = /[Φφ]\s?\d{1,2}(?:\s?[×xX*]\s?\d{3,5})?/;
function correction(q, history) {
  const cur = String(q || '').trim();
  if (!cur || cur.length > 40) return null;
  const m = CORR.exec(cur); if (!m) return null;
  const text = m[1].trim().replace(/[的吧啊呀]+$/, '').trim();
  if (/^(?:吧|啊|呀|吗|呢|的|这个)$/.test(text) || /^(?:为什么|为啥|怎么|咋)/.test(text) || /[吗呢]$/.test(text)) return null;
  const prev = lastUser(history);
  if (!prev || prev.length < 4 || CORR.test(prev) || DOUBT.test(prev) || PERIOD_ONLY.test(prev)) return null;
  const base = prev.replace(/[？?。！]+$/, '');
  let out;
  if (new RegExp(T).test(text)) out = TIME_G.test(base) ? base.replace(TIME_G, (x, off) => off === base.search(TIME_G) ? text : '') : text + base;
  else if (SPEC_G.test(text) && SPEC_G.test(base)) out = base.replace(SPEC_G, text.match(SPEC_G)[0]);
  else out = base + '，' + text;
  return { q: out.slice(0, 200), text: text, prev: prev.slice(0, 60) };
}
// 问276 L039：无上文的裸时间追问（「那前天呢」）不许只反问——按岗位默认口径先查再答，首句写明口径。
// 默认口径表（有 AI 的岗位共 6 个）：公司领导、运维、库管、采购 → 到货（getArrivals）；业务经理 → 我的销售（getMySales）；客户 → 我的计划（getMyPlans）；闻喜库无 AI
const AXIS = { boss: ['到货', '到货多少'], admin: ['到货', '到货多少'], keeper: ['到货', '到货多少'], purchase: ['到货', '到货多少'], sales: ['我的销售', '我的销售有多少'], guest: ['我的计划', '我的提货计划有哪些'] };
function bareAxis(q, history, role) {
  const cur = String(q || '').trim(), ax = AXIS[role];
  if (!ax || !cur || cur.length > 16 || !PERIOD_ONLY.test(cur)) return null;
  const prev = lastUser(history);
  if (prev && prev.length >= 4 && !PERIOD_ONLY.test(prev) && !DOUBT.test(prev)) return null;   // 有上文走 rewrite 原路
  const tw = (cur.match(TIME_G) || [])[0];
  return tw ? { q: tw + ax[1], lead: '按' + ax[0] + '算：' } : null;
}
// 问262-2：哪些改写句可以当「整句」走程序直查（hasH 放宽）。只限补时段（PERIOD_ONLY）、只补对象词（OBJ_ONLY）并且确实被改写了的短句；
// 质疑类（DOUBT：为什么搜不到、不对）接上文只是让模型带着上文重查，不放宽成直查。放宽范围外一律仍按「有上文」处理
function directOk(orig, q0) {
  const o = String(orig == null ? '' : orig).trim();
  return !!o && o.length <= 16 && String(q0 || '') !== o && (PERIOD_ONLY.test(o) || OBJ_ONLY.test(o)) && !DOUBT.test(o);
}
module.exports = { T, elab, ELAB, correction, CORR, bareAxis, AXIS, rewrite, directOk, PERIOD_ONLY, DOUBT, OBJ_ONLY };
