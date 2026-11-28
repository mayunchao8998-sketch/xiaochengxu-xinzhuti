// 2026-10-31 问156 去敏样本库：把问答留痕（ailogs）变成可以长期留存、可以拿去训练的样本。纯函数，不读库不写库、不调模型。
// 与 aimask.js 的区别：aimask 是「送模型前／写留痕前」的打码（留末四位、留首字符，给人排障看），这里是「入样本库」的彻底去敏——
//   电话、证件、银行卡、统一社会信用代码、邮箱、openid、车牌整串换占位词，不留任何片段；人名、客户、单位换成同一条里前后一致的代号。
// 业务数（吨数、规格、元/吨单价）保留，答案靠它们成立；金额（元、万元）按档位写区间，不留精确数（档位见 MONEY_BANDS，是否保留精确金额待审核裁）。
// 入库的人工答案才进训练集，模型原答只作对比，不进训练集（混元条款，见 docs/问156-去敏样本库方案-20261031.md）。
'use strict';
const MASK = require('./aimask.js');
const PHONE = /(?<![0-9A-Za-z])1[3-9]\d[\d*\s-]{4,6}\d{4}(?![0-9A-Za-z])/g;
const IDCARD = /(?<![0-9A-Za-z*])[1-9]\d{5}(?:19|20)\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{3}[\dXx*](?![0-9A-Za-z*])/g;
const PLATE = /[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼使领][A-HJ-NP-Z][\s·.-]?[A-HJ-NP-Z0-9]{4,5}[A-HJ-NP-Z0-9挂学警港澳]/g;
const OPENID = /(?<![0-9A-Za-z_-])o[A-Za-z0-9_-]{27}(?![0-9A-Za-z_-])/g;
const EMAIL = /[A-Za-z0-9._%+\-]+[@＠][A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}/g;
const BANKCARD = /(?<![0-9A-Za-z])(?:\d[ -]?){15,18}\d(?![0-9A-Za-z])/g;
const USCC = /(?<![0-9A-Za-z])[159Y][1-9A-GY]\d{6}[0-9A-HJ-NP-RTUW-Y]{10}(?![0-9A-Za-z])/g;
// 金额（元／万元）；「元/吨」是单价，保留
const MONEY = /(\d[\d,]*(?:\.\d+)?)\s*(万元|元)(?!\s*[/／]\s*吨)/g;
const MONEY_BANDS = [[0, 10000, '1 万元以下'], [10000, 100000, '1～10 万元'], [100000, 1000000, '10～100 万元'], [1000000, 10000000, '100～1000 万元'], [10000000, Infinity, '1000 万元以上']];
function bandOf(yuan) { for (const b of MONEY_BANDS) if (yuan >= b[0] && yuan < b[1]) return b[2]; return MONEY_BANDS[0][2]; }
const NAMES = { person: ['人员', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']], customer: ['客户', ['甲', '乙', '丙', '丁', '戊', '己', '庚', '辛']], unit: ['单位', ['甲', '乙', '丙', '丁', '戊', '己']] };
// 一条样本一个别名表：同一个名字在这一条里永远是同一个代号；代号用完了就按序号续
function aliaser() {
  const seen = { person: {}, customer: {}, unit: {} }, cnt = { person: 0, customer: 0, unit: 0 };
  return function (kind, name) {
    const m = seen[kind]; if (m[name]) return m[name];
    const n = cnt[kind]++, d = NAMES[kind];
    return (m[name] = d[0] + (n < d[1].length ? d[1][n] : String(n + 1)));
  };
}
// names：{ person:[...], customer:[...], unit:[...] }，调用方从这一条涉及的账号、客户、单位里取；长名字先换，免得短名字切碎长名字
function replaceNames(t, names, alias) {
  const all = [];
  ['person', 'customer', 'unit'].forEach(k => (names && Array.isArray(names[k]) ? names[k] : []).forEach(n => { n = String(n || '').trim(); if (n.length >= 2) all.push({ k: k, n: n }); }));
  all.sort((a, b) => b.n.length - a.n.length);
  all.forEach(x => { t = t.split(x.n).join('〔' + alias(x.k, x.n) + '〕'); });
  return t;
}
function desensText(text, names, alias) {
  let t = String(text == null ? '' : text);
  alias = alias || aliaser();
  t = replaceNames(t, names, alias);
  t = t.replace(OPENID, '〔账号〕').replace(EMAIL, '〔邮箱〕').replace(IDCARD, '〔证件号〕').replace(USCC, '〔信用代码〕');
  t = t.replace(PHONE, '〔电话〕').replace(PLATE, '〔车牌〕');
  t = t.replace(BANKCARD, m => (/^[\d ]*$/.test(m) || /^[\d -]*$/.test(m)) && m.replace(/\D/g, '').length >= 16 ? '〔卡号〕' : m);
  t = t.replace(MONEY, (m, n, u) => { const v = Number(String(n).replace(/,/g, '')) * (u === '万元' ? 10000 : 1); return Number.isFinite(v) ? bandOf(v) : m; });
  return MASK.maskMore(t);   // 兜底：aimask 认得的形态再过一遍（只会更严）
}
function deepDesens(v, names, alias) {
  if (typeof v === 'string') return desensText(v, names, alias);
  if (Array.isArray(v)) return v.map(x => deepDesens(x, names, alias));
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).forEach(k => { o[k] = deepDesens(v[k], names, alias); }); return o; }
  return v;
}
// 工具名只留通用名，不带小程序页面路径
const toolName = s => String(s || '').split('/').pop().replace(/[^A-Za-z0-9_]/g, '').slice(0, 40);   // 带路径的只取最后一段
// 入样本库：log 取自留痕的已有字段；names 见 replaceNames；只留规定的字段，别的（openid、user、_id、at）一概不带
function toSample(log, names) {
  const l = log || {}, alias = aliaser(), d = x => deepDesens(x, names, alias);
  return {
    q: d(l.q), role: String(l.role || '').slice(0, 20),
    facts: d(l.facts === undefined ? null : l.facts),
    tools: (Array.isArray(l.tools) ? l.tools : []).slice(0, 12).map(t => ({ name: toolName(t && t.name), args: d(t && t.args === undefined ? null : t && t.args) })),
    modelAnswer: d(l.modelAnswer),
    humanAnswer: l.humanAnswer == null ? '' : d(l.humanAnswer),
    verdict: ['对', '错', '部分对'].indexOf(l.verdict) >= 0 ? l.verdict : '',
    errKind: ['数错', '口径错', '越权', '口吻'].indexOf(l.errKind) >= 0 ? l.errKind : '',
    tags: (Array.isArray(l.tags) ? l.tags : []).slice(0, 6).map(x => String(x || '').slice(0, 12)),
    holdout: l.holdout === true,
    src: { day: String(l.day || '').slice(0, 10), guardVer: String(l.guardVer || '').slice(0, 16), model: String(l.model || '').slice(0, 24) }
  };
}
// 残留检查：样本里还能找到的敏感形态或已知名字（返回命中描述数组，空＝干净）
function residue(sample, names) {
  const s = JSON.stringify(sample), hits = [];
  [['电话', PHONE], ['证件号', IDCARD], ['车牌', PLATE], ['openid', OPENID], ['邮箱', EMAIL], ['信用代码', USCC]].forEach(p => { p[1].lastIndex = 0; if (p[1].test(s)) hits.push(p[0]); });
  let nb = s; MONEY_BANDS.forEach(b => { nb = nb.split(b[2]).join(''); });   // 档位文字本身带「万元」，先去掉再查
  if (/\d\s*(?:万元|元)(?!\s*[/／]\s*吨)/.test(nb)) hits.push('精确金额');
  if (/\*{3,}/.test(s)) hits.push('半截打码');   // 兜底的 aimask 只留首尾片段，样本库里不许有
  ['person', 'customer', 'unit'].forEach(k => (names && names[k] || []).forEach(n => { n = String(n || '').trim(); if (n.length >= 2 && s.indexOf(n) >= 0) hits.push('名字:' + k); }));
  return hits;
}
// 导出 JSONL（问157 开源 LoRA）：只导判对／部分对且有人工答案的，不导留出卷，不导模型原答；每行一条 { messages, meta }
function toJsonl(samples, system) {
  return (samples || []).filter(x => x && x.humanAnswer && (x.verdict === '对' || x.verdict === '部分对') && !x.holdout && residue(x, null).length === 0)
    .map(x => JSON.stringify({ messages: [{ role: 'system', content: String(system || '') }, { role: 'user', content: x.q }, { role: 'assistant', content: x.humanAnswer }], meta: { role: x.role, tools: x.tools.map(t => t.name), tags: x.tags, src: x.src } })).join('\n');
}
module.exports = { desensText, deepDesens, toSample, residue, toJsonl, aliaser, bandOf, MONEY_BANDS };
