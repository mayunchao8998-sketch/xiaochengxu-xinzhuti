// -*- coding: utf-8 -*-
'use strict';
// 问1332 演示网关（含问1343-10 隔离）：ai 侧只读分支。
//  演示账号＝users 库里 demo===true 的账号（只认库里字段；event 里自报 demo／role／book 一概不看），只由 demoGate 凭互调凭条（ITK）调起。
//  ①只开问答：别的动作一律拒；请求体只留 action、question（不带历史、会话号、文件、快捷问题、所选账），不存会话。
//  ②只读：草稿、导出、指标查询三个工具不给，模型仍点也由取数出口程序拒。
//  ③单本账（问1343-10）：每个演示账号只挂一本账（demoBook），不能选别的账、不出三家合计。
//     集采、本部的演示账号必须是该单位的领导／业务经理／库管（账由服务端按单位固定，同真人）；自营的演示账号不放跨账资格（bookgate 对 demo 收窄）；
//     工具参数里的 unit 一律改回本账，回答末行带「以上数据取自：<本账>」。
const OU = require('./orgunits.js');
const SELF_UNIT = '贸易分公司';   // whfilter.SELF：自营账在工具参数里的写法
const DENY_TOOLS = ['draftPlan', 'exportFile', 'queryMetric'];
const DENY_INTENTS = ['draftPlan', 'exportFile', 'queryMetric'];
const KEEP_KEYS = ['action', 'question', '_itk'];
const LEDGER_ROLES = ['sales', 'keeper', 'boss'];   // 集采、本部演示账号可挂的岗位（data.ledgerUnit 按单位固定账）
const LIMIT = { calls: 100, tokens: 300000 };   // aiconfig 没配 limits.demo 时的兜底：每个演示账号每天 100 次
const READONLY_MSG = '演示版只能查，不能提交、导出或生成草稿。';
const isDemo = me => !!me && me.demo === true;
// 本账：'self'（自营）或寄存两单位之一；配错返回 null（入口拒）。
//  自营：运维，或注册在贸易分公司的领导／业务经理／库管（跨账资格由 bookgate 对 demo 收窄）；集采／本部：该单位的领导／业务经理／库管。
function bookOf(me) {
  if (!isDemo(me)) return null;
  const b = String(me.demoBook || ''), ou = String(me.orgUnit || '');
  if (b === 'self') return me.role === 'admin' || (LEDGER_ROLES.indexOf(me.role) >= 0 && ou === SELF_UNIT) ? 'self' : null;
  if (OU.isConsignUnit(b)) return LEDGER_ROLES.indexOf(me.role) >= 0 && ou === b ? b : null;
  return null;
}
// 入口：非演示账号返回 null（照常走）；演示账号只开问答、配错拒、请求体只留白名单键。返回拒绝话术或 null
function enter(me, action, e) {
  if (!isDemo(me)) return null;
  if (action !== 'assistant') return '演示版只开放问答。';
  if (!bookOf(me)) return '演示账号没配好，请联系运维。';
  if (e && typeof e === 'object') Object.keys(e).forEach(k => { if (KEEP_KEYS.indexOf(k) < 0) delete e[k]; });
  return null;
}
// 取数出口：草稿、导出、指标查询拒；unit、book 改回本账（自营：unit 只许贸易分公司或不写，book 不写；寄存：unit／book 都是本单位）。
//  返回 { deny } 或 { args, moved }
function lockArgs(me, intent, args) {
  if (!isDemo(me)) return { args };
  if (DENY_INTENTS.indexOf(intent) >= 0) return { deny: { text: READONLY_MSG, table: [], refused: true } };
  const b = bookOf(me);
  if (!b) return { deny: { text: '演示账号没配好，请联系运维。', table: [], refused: true } };
  const a = Object.assign({}, args || {});
  const has = k => a[k] != null && String(a[k]).trim() !== '';
  let moved = false;
  if (b === 'self') {
    if (has('unit') && String(a.unit).trim() !== SELF_UNIT) moved = true;
    if (has('book')) moved = true;
    a.unit = SELF_UNIT; delete a.book;   // 不写 unit 也钉成自营：库管三家轮询、「*」展开都跨不出本账
  } else {
    const short = b === OU.CONSIGN_UNITS[0] ? '集采' : '本部';
    if (has('unit') && String(a.unit).trim() !== b) moved = true;
    if (has('book') && String(a.book).trim() !== short && String(a.book).trim() !== b) moved = true;
    a.unit = b; a.book = short;
  }
  return { args: a, moved };
}
const bookName = me => { const b = bookOf(me); return !b || b === 'self' ? '自营账' : b + '账'; };
module.exports = { LIMIT, isDemo, bookOf, enter, lockArgs, bookName, DENY_TOOLS, DENY_INTENTS, KEEP_KEYS, READONLY_MSG };
