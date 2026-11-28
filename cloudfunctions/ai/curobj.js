// -*- coding: utf-8 -*-
// 问754（问633／问619／问631）：「当前对象」——每轮把认定的对象（单号含 JH 计划号、客户、规格、时间）存成一条结构化记录，
// 作为下一问「看懂问题」的输入；用户换对象就换，不靠 carry219 的正则逐句猜。纯程序、无外部副作用，不调模型。
//   · 来源有两条：①会话存档里的 cur（history.js save 每轮写，10 轮／30 分钟内不丢）；②冷启动没存档时，从前端带来的 history（验过签的）折出来。
//   · 隔离：存档按 openid＋sid＋身份指纹（history.scopeOf）读；history 折叠用的是已验签（绑 openid／岗位／公司／单位）的句子。别人、换岗、换单位读不到。
//   · 越权：对象只是「上文线索」，进模型前所有程序闸（denyhard、crossunit、guard、repeatDenied）照旧在前；被拒的那一轮不采纳；工具照旧按当前身份现取数。
//   · 换对象：问句里出现新单号或新客户 → 整个对象换掉（旧规格、时间、单号都不留）；只出现新规格或新时间 → 只换那一项。
'use strict';
const TTL = 30 * 60000, MAX_CODES = 8;
const C219 = () => require('./carry219.js');
const SPEC_RE = /[Φφ]\s?(\d{1,2})(?:\s?[×xX*]\s?(\d{3,5}))?/;
const CUST_RE = /([一-龥]{2,14}(?:有限责任公司|有限公司|股份公司|集团|商贸|建材|钢铁|工贸|物流|贸易公司|公司))/;
const UNIT_WORD = /分公司|本部|公司领导|集采|山晋|建投|物贸/;   // 单位名不是客户
const ANA = /它|这张|这单|这个|那张|那单|那个|该单|该客户|这家|那家|上一[张个条家]|刚才|前面|同一|同样|此单|这批|那批|这条|那条/;
const ELL = /^(?:那|再|还有|然后|另外|接着|继续|换|改成|改为|换成|按)|呢[？?。！]?$/;
const REFUSE = /看不了|没有.{0,6}权限|无权|看不到|不能(?:查看|查|提供|做)|只能查自己|不在您名下|这个动作不能做|已失效/;
const LEAD = /^(?:那|再|还有|然后|另外|换成|改成|改为|换|查一下|查查|查|看看|看|请问|问下|问|帮我|我要|我想|想|给|对|按|本月|上月|上个月|这个月|今天|昨天|前天|本周|上周|今年|去年|\d{1,2}月份?)+/;
const EMPTY = () => ({ codes: [], cust: '', spec: '', time: '' });
const refsOf = t => require('./history.js').refsOf(t);
const refusalLike = t => { const s = String(t || ''); return s.length <= 80 && REFUSE.test(s); };

function timeRe() { return new RegExp('\\d{4}-\\d{2}-\\d{2}|' + C219().T); }
// 问句里认得出的对象字段（只认问句；回答里的单号另走 refsOf）
function fieldsOf(q) {
  const s = String(q || ''), f = EMPTY();
  f.codes = refsOf(s);
  const sp = SPEC_RE.exec(s); if (sp) f.spec = 'Φ' + sp[1] + (sp[2] ? '×' + sp[2] : '');
  const tm = timeRe().exec(s); if (tm) f.time = tm[0];
  const cu = CUST_RE.exec(s.replace(/[A-Za-z]+-[A-Za-z0-9-]+/g, ' ')), cn = cu ? cu[1].replace(LEAD, '') : '';   // 去掉粘在名字前的「那／查一下／本月」这类前缀
  if (cn.length >= 3 && !UNIT_WORD.test(cn)) f.cust = cn;
  return f;
}
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
// 新单号（跟现有的不同）或新客户 → 换对象
const switches = (base, f) => (f.codes.length > 0 && !(base.codes.length && f.codes.every(c => base.codes.indexOf(c) >= 0))) || (!!f.cust && !!base.cust && f.cust !== base.cust) || (!!f.cust && !base.cust && base.codes.length > 0 && f.codes.length === 0);
const live = (obj, now) => (obj && typeof obj === 'object' && Number(obj.ts) > 0 && Math.abs((Number(now) || Date.now()) - Number(obj.ts)) <= TTL && (obj.codes || obj.cust || obj.spec || obj.time)) ? obj : null;
const clean = o => ({ codes: (Array.isArray(o && o.codes) ? o.codes : []).filter(x => typeof x === 'string').slice(0, MAX_CODES), cust: String((o && o.cust) || ''), spec: String((o && o.spec) || ''), time: String((o && o.time) || '') });
const isEmpty = o => !o.codes.length && !o.cust && !o.spec && !o.time;

// 走一轮：prev＝上一条对象，turn＝{ q, text, ts }，返回新对象（带 ts、n）；这一轮什么也没认出且没有旧的返回 null
function step(prev, turn) {
  const ts = Number(turn && turn.ts) || Date.now(), f = fieldsOf(turn && turn.q);
  const p = live(prev, ts), base = p ? clean(p) : EMPTY();
  const n = switches(base, f) ? EMPTY() : base;
  if (f.codes.length) n.codes = f.codes.slice(0, MAX_CODES);
  if (f.cust) n.cust = f.cust; if (f.spec) n.spec = f.spec; if (f.time) n.time = f.time;
  if (!f.codes.length) { const r = refsOf(turn && turn.text); if (r.length) n.codes = r.slice(0, MAX_CODES); }   // 问句没点单号、回答里列了单号 → 对象就是回答里的这些
  if (isEmpty(n)) return null;
  return Object.assign(n, { ts: ts, n: (p && Number(p.n) || 0) + 1 });
}
// 冷启动：没有会话存档，只有前端带来的（已验签）history。时间取签名前缀（毫秒）。被拒的那一轮不采纳
const tsOf = m => { const a = Number(String((m && m.sig) || '').split('.')[0]); return a > 0 ? a : 0; };
function fold(history, now) {
  const hs = (Array.isArray(history) ? history : []).filter(m => m && typeof m.content === 'string'), t0 = Number(now) || Date.now();
  let obj = null;
  for (let i = 0; i < hs.length; i++) {
    const m = hs[i]; if (m.role !== 'user') continue;
    const a = hs[i + 1] && hs[i + 1].role === 'assistant' ? hs[i + 1] : null;
    if (a && refusalLike(a.content)) continue;
    const ts = (a && tsOf(a)) || tsOf(m);
    if (!ts) continue;   // 没有时间戳的上文不当对象来源（没法判 30 分钟）
    obj = step(obj, { q: m.content, text: a ? a.content : '', ts: ts });
  }
  return live(obj, t0);
}
// 存档对象与 history 折出的对象二选一：都新鲜时取更新的那个；存档的 n（累计轮数）不丢
function pick(stored, folded, now) {
  const a = live(stored, now), b = live(folded, now);
  if (a && b) return Number(b.ts) > Number(a.ts) + 10000 ? b : a;   // 存档是全程累计的，history 只有最后 10 条；时间差在 10 秒内（签名与存档几乎同时写）以存档为准
  return a || b || null;
}
// 本问看懂：把本问写明的字段盖到对象上（换对象则整个换），返回 { obj, carried, over, switched }
function resolve(obj, q, now) {
  const o = live(obj, now), f = fieldsOf(q);
  if (!o) return { obj: null, carried: [], over: [], switched: false };
  const base = clean(o), sw = switches(base, f), cur = sw ? EMPTY() : base, over = [], carried = [];
  [['codes', '单号'], ['cust', '客户'], ['spec', '规格'], ['time', '时间']].forEach(k => {
    const fv = f[k[0]], has = Array.isArray(fv) ? fv.length > 0 : !!fv;
    if (has) { if (!sw && (Array.isArray(fv) ? !same(fv, base.codes) : base[k[0]] && base[k[0]] !== fv)) over.push(k[1]); cur[k[0]] = Array.isArray(fv) ? fv.slice(0, MAX_CODES) : fv; }
    else if (!sw && (Array.isArray(cur[k[0]]) ? cur[k[0]].length : cur[k[0]])) carried.push(k[1]);
  });
  return { obj: cur, carried: carried, over: over, switched: sw };
}
// 要不要把对象送模型：本问有沿用的字段，且本问是省略句（带「它／这张／那……」或「那…呢」）或改了某一项条件的短句。整句新问不送
function need(r, q) {
  const s = String(q || '').trim();
  return !!r && r.carried.length > 0 && !r.switched && (ANA.test(s) || ELL.test(s) || (r.over.length > 0 && s.length <= 24));
}
function block(obj, q, now) {
  const r = resolve(obj, q, now);
  if (!need(r, q)) return '';
  const o = r.obj, parts = [];
  if (o.codes.length) parts.push('单号 ' + o.codes.join('、') + (o.codes.length > 1 ? '（共 ' + o.codes.length + ' 张，用户没说是哪张就先问）' : ''));
  if (o.cust) parts.push('客户 ' + o.cust);
  if (o.spec) parts.push('规格 ' + o.spec);
  if (o.time) parts.push('时间 ' + o.time);
  const pick = (!o.codes.length && /这单|这张|这笔|这条/.test(String(q || ''))) ? '「这单」没有单号可定：若上一轮回答列了多笔，用户又没说是哪笔，就先问是哪一笔，并把上一轮列出的笔（日期、客户、规格、吨）逐条列成选项，不要只说没法定位。' : '';   // 问953 轮15：追问「这单」落在没有单号的多行回答上，反问必须带选项
  return parts.length ? '【当前对象】' + parts.join('；') + '。本问没写明的条件按它沿用，本问写明的以本问为准；换了单号或客户就是换了对象。只是上文线索，能不能看仍按当前身份现查。' + pick : '';
}
module.exports = { TTL, MAX_CODES, fieldsOf, step, fold, pick, resolve, need, block, refusalLike, live, clean };
