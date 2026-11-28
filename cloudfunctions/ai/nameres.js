// -*- coding: utf-8 -*-
// 问219-2／218-1：统一认名字。问句里或工具参数里的一个「名字」，先后对：员工名册（业务经理、库管等）→ 客户 → 供应商；规格、仓库复用 alias.js。
// 铁规矩：对不上或重名一律返回 ask（需追问一句，带选项），不许猜；是业务经理就按业务员查（走 staffq 的 sales 路径），不当客户名。
// 纯函数，不读库、不调模型；名册、客户名单由调用方读好传入（ctx.staff＝staffq.build 的结果，ctx.custNames、ctx.suppliers＝名字数组）。
'use strict';
const SQ = require('./staffq.js');
const CC = require('./custcand.js');
const AL = require('./alias.js');

const clean = s => String(s == null ? '' : s).replace(/\s+/g, '').trim();
const GENERIC = /(有限责任公司|股份有限公司|有限公司|集团|公司|分公司)/g;
const core = s => clean(s).replace(GENERIC, '').replace(/[（）()·｜|]/g, '');
const uniq = a => Array.from(new Set(a));
const ROLE_CN = { sales: '业务经理', boss: '公司领导', admin: '运维', keeper: '库管', purchase: '物采' };

// 问652-②：「甲家客户」「某某这家客户」是「名字＋客户」的口语说法，剥掉末尾的「客户」再去认名；客户册里真有叫这个全名的不剥；剥完不足两个字不剥
const KEHU_TAIL = /^(.{2,}?)(?:这家|那家|这个|那个|的)?客户$/;
function stripKehu(raw, custNames) {
  const s = clean(raw), m = KEHU_TAIL.exec(s);
  if (!m) return s === String(raw == null ? '' : raw) ? raw : s;
  if ((custNames || []).some(x => clean(x) === s)) return raw;
  return m[1];
}

const ask = (reason, opts, name) => ({ kind: 'ask', reason: reason, name: name, opts: opts.slice(0, 4) });
const staffOpt = p => ({ t: p.name + '（' + (p.orgUnit ? p.orgUnit + '·' : '') + (ROLE_CN[p.role] || p.role) + '）', kind: 'staff', name: p.name, role: p.role, orgUnit: p.orgUnit });
const custOpt = c => ({ t: c, kind: 'cust', name: c });

// 一个名字 → 是谁。返回：
//   { kind:'staff', person } 内部员工（sales 以外的岗位 person.role 照实给，调用方决定怎么说）
//   { kind:'cust', name } 客户；{ kind:'supplier', name } 供应商
//   { kind:'ask', reason, opts } 重名或对不上，要追问一句
//   { kind:'none', near:[] } 哪边都没有（near＝相近的客户名，可能为空）
function resolve(raw, ctx) {
  const c = ctx || {};
  const n = clean(raw);
  if (!n) return { kind: 'none', near: [] };
  const staff = c.staff || [], cust = uniq((c.custNames || []).map(String).filter(Boolean)), sup = uniq((c.suppliers || []).map(String).filter(Boolean));
  const sEx = staff.filter(p => p.name === n);
  const cEx = cust.filter(x => clean(x) === n || core(x) === core(n));
  if (sEx.length > 1) return ask('重名', sEx.map(staffOpt), n);          // 同名不同人：不猜
  if (sEx.length === 1 && cEx.length) return ask('人名与客户名相同', [staffOpt(sEx[0])].concat(cEx.slice(0, 2).map(custOpt)), n);
  if (sEx.length === 1) return { kind: 'staff', person: sEx[0] };
  const nk = /^[小老](.)$/.exec(n);                                         // 问276：老X／小X 同姓业务经理不止一位 → 追问带选项
  if (nk && !cEx.length) {   // 业务经理册和客户册一起按姓找：合起来只有一位直接用，多位出选项卡（标明业务经理／客户）
    const sl = staff.filter(p => p.role === 'sales' && p.name.charAt(0) === nk[1]);
    const cl = cust.filter(x => core(x).charAt(0) === nk[1] && core(x).length <= 4);
    if (sl.length + cl.length > 1) return ask('同姓有多位', sl.map(staffOpt).concat(cl.map(x => ({ t: x + '（客户）', kind: 'cust', name: x }))), n);
    if (!sl.length && cl.length === 1) return { kind: 'cust', name: cl[0] };
  }
  const sf = SQ.find(staff, n);                                             // 小X、X经理、X总：只在业务经理里唯一时认
  if (sf && !cEx.length) return { kind: 'staff', person: sf };
  if (cEx.length === 1) return { kind: 'cust', name: cEx[0] };
  if (cEx.length > 1) return ask('客户重名', cEx.map(custOpt), n);
  const q = core(n);
  if (q.length >= 2) {
    const cc = cust.filter(x => core(x).indexOf(q) >= 0);
    if (cc.length === 1) return { kind: 'cust', name: cc[0] };
    if (cc.length > 1) return ask('客户有多个', cc.map(custOpt), n);
    const ss = sup.filter(x => core(x).indexOf(q) >= 0 || clean(x) === n);
    if (ss.length === 1) return { kind: 'supplier', name: ss[0] };
    if (ss.length > 1) return ask('供应商有多个', ss.map(x => ({ t: x, kind: 'supplier', name: x })), n);
  }
  return { kind: 'none', near: CC.rank(n, cust.concat(sup)).slice(0, 3) };
}

// 问句里的名字：先找员工（重名、错别字一人差一字照 staffq 口径），再找客户全名（或去公司字样后 ≥3 字的核心名），最后规格、仓库。
// 返回数组（问句里可能不止一个），元素同 resolve 的返回再加 from 字段说明来源；规格 {kind:'spec',spec}，仓库 {kind:'warehouse',wh}
function fromQuestion(q, ctx) {
  const c = ctx || {}, s = clean(q), out = [];
  if (!s) return out;
  const staff = c.staff || [];
  // 员工：全名出现（重名的整组算一个 ask）
  const seen = {};
  staff.slice().sort((a, b) => b.name.length - a.name.length).forEach(p => {
    if (seen[p.name] || s.indexOf(p.name) < 0) return;
    if (out.some(o => o.span && o.span.indexOf(p.name) >= 0)) return;   // 已被更长的名字盖住
    seen[p.name] = 1;
    const r = resolve(p.name, c); r.span = p.name; out.push(r);
  });
  if (!out.length) { const p = SQ.fromQuestion(staff, s); if (p) { const r = resolve(p.name, c); r.span = p.name; r.fuzzy = true; out.push(r); } }
  // 客户：全名或核心名出现在问句里
  uniq(c.custNames || []).forEach(x => {
    const k = core(x);
    if (k.length < 3 || out.some(o => o.kind === 'cust' && o.name === x)) return;
    if (s.indexOf(clean(x)) >= 0 || s.indexOf(k) >= 0) { if (out.some(o => o.kind === 'staff' && o.span && k.indexOf(o.span) >= 0)) return; out.push({ kind: 'cust', name: x, span: k }); }
  });
  uniq(c.suppliers || []).forEach(x => { const k = core(x); if (k.length >= 3 && s.indexOf(k) >= 0) out.push({ kind: 'supplier', name: x, span: k }); });
  // 规格、仓库（别名表）
  Object.keys(AL.SPEC_ALIAS).forEach(m => { if (AL.SPEC_ALIAS[m].some(a => s.indexOf(clean(a)) >= 0) && !out.some(o => o.kind === 'spec' && o.spec === m)) out.push({ kind: 'spec', spec: m }); });
  Object.keys(AL.WAREHOUSE_ALIAS).forEach(m => { if (AL.WAREHOUSE_ALIAS[m].alias.some(a => s.indexOf(clean(a)) >= 0)) out.push({ kind: 'warehouse', wh: m, name: AL.WAREHOUSE_ALIAS[m].name }); });
  return out;
}

// 追问一句的话和候选（候选形状同 custcand.cands：字符串数组，index.js 已有的「点一下按这个重问」那套直接用）
function askText(r) {
  const n = r && r.name ? '「' + r.name + '」' : '这个名字';
  const lead = r.reason === '重名' ? n + '有不止一位，你问的是哪一位？'
    : r.reason === '同姓有多位' ? n + '对上了不止一位（业务经理或客户），你问的是哪一位？'
    : r.reason === '人名与客户名相同' ? n + '既是员工名又是客户名，你问的是哪个？'
    : n + '对上了不止一个，你问的是哪个？';
  return lead;
}
const candsOf = r => (r && r.opts ? r.opts.map(o => o.t) : []);

module.exports = { stripKehu, resolve, fromQuestion, askText, candsOf, core, ROLE_CN };
