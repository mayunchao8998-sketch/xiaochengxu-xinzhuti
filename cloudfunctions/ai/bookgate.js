// -*- coding: utf-8 -*-
'use strict';
// 问499 第二节／问527：AI 三家账隔离的唯一判口（服务端按人锁，不靠前端藏、不靠模型自觉）。
//  能跨账的只有运维、公司领导单位的领导、bookAll 名单认定的人（杨晓锋）；没填单位的领导、员工、自营员工、分公司领导都只得本账。
//  口径同 api bookCanOf，但「没填单位」在这里不算公司领导（OU.isFullUnit 对空单位返回 true，是老兼容，AI 不沿用）。
const OU = require('./orgunits.js');
const FIXED = '这是别的账，您的权限只看本账。';
// 点名别家账的说法（全称＋简称，同 consign.ALIAS、ledgerview.NAMES）
const NAMED_RE = /集采|集中采购|物贸|建投物贸|另外两家|别的单位|物资贸易总部|物贸总部|建投物贸本部|本部|总部/;
// 问499 追加：同 api bookCanOf——运维、公司领导单位的领导、用户档 bookAll 名单认定的人；其他贸易分公司领导、没填单位的领导都只得本账
const bookCan = me => !!me && me.demo !== true && (me.role === 'admin' || (me.role === 'boss' && (String(me.orgUnit || '') === OU.TOP_UNIT || me.bookAll === true)));
// 自营口径的内部人（不在集采／本部，也不是公司领导档）问句里点名别家账 → 固定句。
//  不管：公司领导档、集采／本部的人（consign.early 已管）、分公司领导（crossunit 管）、库管（问452「库房共用」看三家，保留）、客户和库房收发账户。
function selfFence(q, me) {
  if (!me || bookCan(me) || me._lv) return null;
  if (['sales', 'purchase', 'keeper', 'boss', 'settle'].indexOf(me.role) < 0) return null;
  if (OU.isConsignUnit(me.orgUnit)) return null;
  if (me.role === 'keeper' && String(me.orgUnit || '') === '') return null;   // 问1014：单位为空的共用库管三家都能问；金额类在取数侧单位闸拦
  if (me.role === 'keeper' && /物贸|物资贸易总部|本部|总部/.test(String(q || '')) && booksOf(me).indexOf(OU.CONSIGN_UNITS[1]) < 0) return { id: 'C527-self', text: FIXED };   // 问1285-02：库管点名本部，本部不在他的账本范围（booksOf＝booksFor）就固定句；贸易、没填单位的库管有本部，不拦
  if (me.role === 'keeper') return /集采|集中采购/.test(String(q || '')) ? { id: 'C527-self', text: FIXED } : null;   // 问1018 补：注册到贸易的库管只碰自营和本部，点集采固定句挡住（注册到集采／本部的 consign.early 管）
  if (me.role === 'boss' && String(me.orgUnit || '') !== '') return null;
  if (require('./ownerscope.js').hqBiz(me) && !/集采|集中采购|另外两家|别的单位/.test(String(q || ''))) return null;   // 问1011：有本部提货权的业务经理问本部，放行到取数层（那里按本人名下、吨数类再卡）；点集采照旧拦
  if (tradeTwo(me)) return JC_RE.test(String(q || '')) ? { id: 'C527-self', text: FIXED } : null;   // 问1025：贸易的人点名本部放行（由工具层按本人名下裁），点名集采仍固定句
  return NAMED_RE.test(String(q || '')) ? { id: 'C527-self', text: FIXED } : null;
}
// 问1004-71：库管按注册单位的账本闸，同 api keeperBookDenied（问1018）——没填单位的老账号三本都能（仓储物流等已撤单位不再有「共用库管」口径，问1085）；注册到集采、本部的只碰本单位那本；注册到贸易分公司的碰自营和本部、不碰集采。
//  u＝所问账本单位（集采分公司／物资贸易总部；自营传空）。给 AI 取数入口（unit 参数）在放行前判，拒了走固定句，不靠模型自觉。
// 问1085-10（用户 11-14 原话「海南山晋国贸就是贸易分公司」）：海南山晋／山晋国际贸易（海南）按贸易分公司走。先在 ai 目录写同口径，合入后对齐 orgunits 的归一函数
const tradeAlias = u => (/海南山晋|山晋国际贸易（海南）/.test(String(u || '')) ? '贸易分公司' : String(u || ''));
const keeperBookDenied = (me, u, write) => {
  if (!me || me.role !== 'keeper') return false;
  const mu = tradeAlias(me.orgUnit), so = String(u || '');
  if (OU.isConsignUnit(mu)) return so !== mu;
  if (mu === '贸易分公司') return so === '集采分公司' && !((me.unitStockSubmitUnits || []).indexOf(so) >= 0 || (!write && (me.unitStockReadUnits || []).indexOf(so) >= 0));   // 问1130-01：同 api keeperBookDenied——运维明发的寄存授权（提／读）就是明确放行；write 只认「提」
  if (mu !== '' && OU.isConsignUnit(so)) return true;   // 问1085：分公司只认集采、贸易、本部三家；已撤单位（仓储物流、电商、智慧物联等；海南山晋＝贸易分公司，不在此列）的库管不碰集采、本部，只剩自营；没填单位的老账号本次不动
  return false;
};
// 问1025：贸易分公司的人运营自营＋本部两本账——在本部账上的权限＝他在自营账上的同岗权限，两本分开、不合计；集采永不给（bookCan 照旧管集采，不放宽）。
//  tradeTwo＝注册在贸易分公司的 sales／purchase／keeper／boss；homeCan(me,u)＝这个人能不能看本部（u 是账本单位名）；集采在这里恒为假。
const HQ_UNIT = '物资贸易总部';
const tradeTwo = me => !!me && me.demo !== true && ['sales', 'purchase', 'keeper', 'boss'].indexOf(me.role) >= 0 && tradeAlias(me.orgUnit) === '贸易分公司';
const homeCan = (me, u) => tradeTwo(me) && String(u || '') === HQ_UNIT;
// 点名里含集采（集采分公司／集采）——贸易的人对集采一律不放
const JC_RE = /集采|集中采购|另外两家|别的单位/;   // 「另外两家／别的单位」也含集采，贸易的人一并拦
// 问1231-01：读周报快照类动作（出账稿、亏损风险、提醒趋势、报告解读）按所选账取——book 由服务端判：
//  不带或自营＝公司级封存（role:boss）；点名集采分公司／物资贸易总部＝那本账的封存（unit:<单位>），只有 bookCan 的人给，其余人点名别家账一律拒（deny）。
//  认不出的账本名按自营（同 api bookMe 不理）。
function bookRead(me, e) {
  const b = e && typeof e.book === 'string' ? e.book : '';
  if (!b || b === 'self' || b === '自营' || !OU.isConsignUnit(b)) return { scopeKey: 'role:boss', book: '' };
  if (!bookCan(me)) return { deny: true, book: b };
  return { scopeKey: 'unit:' + b, book: b };
}
// 问1232-07：「这个人看哪几本账」服务端唯一入口（同 api bookKeysOf／前端 bookunits.booksFor 一张表，不在 ai 里另造）。
//  'self'＝自营；其余是账本单位全称。运维、公司领导单位领导、bookAll 名单（杨晓锋）＝三本；没填单位的老库管＝三本（问1004-119）；
//  贸易分公司全体（含非名单领导）＝自营＋本部（集采永不给）；集采、本部全体含领导＝只本单位那一本；其余＝只自营。
function booksOf(me) {
  if (!me) return ['self'];
  if (me.demo === true) { const b = require('./demo.js').bookOf(me); return [b || 'self']; }   // 问1343-10：演示账号只挂一本账
  const CS = OU.CONSIGN_UNITS[0], HQ = OU.CONSIGN_UNITS[1];
  if (bookCan(me)) return ['self', CS, HQ];
  if (me.role === 'keeper' && String(me.orgUnit || '') === '') return ['self', CS, HQ];
  if (tradeTwo(me)) return ['self', HQ];
  const u = tradeAlias(me.orgUnit);
  if (['sales', 'purchase', 'keeper', 'boss', 'settle'].indexOf(me.role) >= 0 && OU.isConsignUnit(u)) return [u];
  return ['self'];
}
//  这个人能不能看账本单位 u（集采分公司／物资贸易总部）；u 不是账本单位（自营、全公司）不在此判，恒真。
//  库管仍按 keeperBookDenied 判（含问1130-01 运维明发的寄存授权，write＝要写）；其余人一律按 booksOf，不认 unitStock* 授权、planUnits。
function bookOk(me, u, write) {
  const s = String(u || '');
  if (!OU.isConsignUnit(s)) return true;
  if (me && me.role === 'keeper') return !keeperBookDenied(me, s, write);
  return booksOf(me).indexOf(s) >= 0;
}
module.exports = { bookRead, booksOf, bookOk, FIXED, NAMED_RE, HQ_UNIT, JC_RE, bookCan, tradeTwo, homeCan, selfFence, keeperBookDenied, tradeAlias };
