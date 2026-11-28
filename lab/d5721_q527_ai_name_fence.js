// -*- coding: utf-8 -*-
// 演练 d5721（问499 第六节／问527）：问句点名别家账的程序层闸 + 简称 + 两家库管导本单位逐单
//   ① 自营员工、没填单位的领导／员工点名问别家（本部、集采、总部）→ 进模型之前固定句「这是别的账，您的权限只看本账。」，不过模型；
//      公司领导档、运维、自营库管（问452「库房共用」）、集采／本部的人（另有 consign 闸）不受这条影响；
//   ② crossunit 补简称：分公司领导说「集采」「本部」「总部」也按别的单位拦；本单位简称不拦；
//   ③ 两家库管（集采、本部）问 AI 导本单位逐单：勾选单列得出本单位的单（env 已是本单位账、货主字段已抹，不能再按货主筛）。
// 反证：撤闸 → ①变红；撤简称 → ②变红；撤 ledgerOrders 取数 → ③变红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const F = require('./q452_ai_fixture');
const { H, J, reset, meOf, fresh, ok, as, S, U, TOK } = F;
const L = require('./load');
const QS = ['本部有多少货', '集采这月利润', '总部库存多少', '物资贸易总部今天出了几车'];
function seed() { reset(); S.users.push(U('ub', 'boss', { orgUnit: '' }), U('us', 'sales', { orgUnit: '' }), U('uk', 'keeper', { orgUnit: '' })); }
(async () => {
  seed();
  console.log('══ ① 点名别家账的程序闸 ══');
  const C = fresh('cloudfunctions/ai/consign.js');
  const hit = async (id, q) => { const r = await C.early(q, meOf(id)); return r && r.id === 'C527-self' && r.text === '这是别的账，您的权限只看本账。'; };
  // 问1025：注册在贸易分公司的业务经理／物采点名本部不再固定句（同岗位权限，由工具层按本人名下裁）；点名集采仍固定句；没填单位的照旧全拦
  for (const id of ['sb', 'pb', 'ub', 'us']) for (const q of QS) {
    if ((id === 'sb' || id === 'pb') && !/集采/.test(q)) ok(!(await hit(id, q)), id + ' 问「' + q + '」→ 不拦（贸易看本部，问1025）');
    else ok(await hit(id, q), id + ' 问「' + q + '」→ 固定句');
  }
  for (const id of ['sb', 'pb']) ok(await hit(id, '集采有多少货'), id + ' 问「集采有多少货」→ 固定句（集采永不给贸易，问1025 反证）');
  ok(!(await hit('sb', '我的库存还有多少')), '自营业务经理问本账不拦');
  for (const id of ['a', 'bm']) for (const q of QS) ok(!(await hit(id, q)), id + '（运维／公司领导）问「' + q + '」不被这条拦');
  // 问1083-02 订正：kb 是注册到贸易分公司的库管，问1018／问1004-71 起只碰自营和本部、点集采固定句（同 api keeperBookDenied）；点本部、总部类不拦。原判据把 kb 混在「不拦」里，已旧；现双向都钉
  for (const q of QS) { const jc = /集采/.test(q); ok(jc ? await hit('kb', q) : !(await hit('kb', q)), 'kb（贸易库管）问「' + q + '」→ ' + (jc ? '固定句（集采不给贸易库管）' : '不拦')); }
  ok(!(await hit('bt', QS[0])), '分公司领导不归这条（crossunit 管）');
  const rj = await C.early('本部有多少货', meOf('kj'));
  ok(rj && rj.id !== 'C527-self', '集采库管点名本部走 consign 原闸（' + (rj && rj.id) + '）');
  console.log('\n══ ② crossunit 简称 ══');
  const CU = fresh('cloudfunctions/ai/crossunit.js');
  for (const q of ['集采这月利润', '本部有多少货', '总部库存', '物贸总部的车']) ok(!!CU.match(q, '天津分公司'), '天津分公司领导问「' + q + '」→ 拦');
  ok(!CU.match('今天出库多少', '天津分公司'), '不点名不拦');
  ok(!CU.match('本部有多少货', '物资贸易总部'), '本部领导说本部不拦');
  ok(!!CU.match('集采这月利润', '物资贸易总部'), '本部领导问集采 → 拦');
  console.log('\n══ ③ 两家库管导本单位逐单 ══');
  const ai = fresh('cloudfunctions/ai/index.js');
  const X = L.load('cloudfunctions/ai/exportx.js');
  const seeCodes = async id => { const me = meOf(id); as(me._openid); const r = await X.answer(me, { kind: 'outbill' }, '2026-11-02', ai._t.envLazy(me)); return ((r && r.pick && r.pick.items) || []).map(x => x.code).join(','); };
  const kh = await seeCodes('kh'), kj = await seeCodes('kj'), kb = await seeCodes('kb');
  ok(kh.indexOf('CK' + TOK[H]) >= 0 && kh.indexOf(TOK[J]) < 0 && kh.indexOf(TOK['']) < 0, '本部库管列出本部出库单、不带别家（' + kh + '）');
  ok(kj.indexOf('CK' + TOK[J]) >= 0 && kj.indexOf(TOK[H]) < 0 && kj.indexOf(TOK['']) < 0, '集采库管列出集采出库单、不带别家（' + kj + '）');
  ok(['', J, H].every(o => kb.indexOf(TOK[o]) >= 0), '贸易库管仍三家都列（问452 保留）（' + kb + '）');
  console.log('\n══ 反证 ══');
  seed();
  const C0 = fresh('cloudfunctions/ai/consign.js', { 'cloudfunctions/ai/bookgate.js': { replace: [{ from: 'return NAMED_RE.test(String(q || \'\'))', to: 'return false && NAMED_RE.test(String(q || \'\'))' }] } });
  ok(!(await C0.early('本部有多少货', meOf('sb'))), '撤闸：自营业务经理点名本部不再被拦（变红）');
  // 问1083-02（审核裁）：问「集采这月利润」——运维放、公司领导放、自营库管拦，闸在程序层；三种身份各一条反证
  const C1 = fresh('cloudfunctions/ai/consign.js', { 'cloudfunctions/ai/bookgate.js': { replace: [{ from: "const bookCan = me => !!me && (", to: "const bookCan = me => false && (" }, { from: "['sales', 'purchase', 'keeper', 'boss', 'settle'].indexOf(me.role) < 0", to: "false" }, { from: "if (me.role === 'boss' && String(me.orgUnit || '') !== '') return null;", to: "" }] } });
  const r1a = await C1.early('集采这月利润', meOf('a')), r1b = await C1.early('集采这月利润', meOf('bm'));
  ok((r1a && r1a.id === 'C527-self') || (r1b && r1b.id === 'C527-self'), '反证：撤掉运维／公司领导的放行 → 他们问「集采这月利润」被拦（变红）');
  const C2 = fresh('cloudfunctions/ai/consign.js', { 'cloudfunctions/ai/bookgate.js': { replace: [{ from: "if (me.role === 'keeper') return /集采|集中采购/", to: "if (me.role === 'keeper') return false && /集采|集中采购/" }] } });
  ok(!(await C2.early('集采这月利润', meOf('kb'))), '反证：撤掉自营库管点集采的固定句 → 不再被拦（变红）');
  const CU0 = fresh('cloudfunctions/ai/crossunit.js', { 'cloudfunctions/ai/crossunit.js': { replace: [{ from: '|| shortNamed(t, own)', to: '' }] } });
  ok(!CU0.match('集采这月利润', '天津分公司'), '撤简称：天津分公司领导说「集采」不再被拦（变红）');
  fresh('cloudfunctions/ai/index.js');
  const ai0 = fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/exportx.js': { replace: [{ from: "(typeof env.ledgerOrders === 'function' ? await env.ledgerOrders() : os.filter(o => o && String(o.stockOwner || '') === csuK))", to: 'os.filter(o => o && String(o.stockOwner || \'\') === csuK)' }] } });
  const X0 = L.load('cloudfunctions/ai/exportx.js', { replace: [{ from: "(typeof env.ledgerOrders === 'function' ? await env.ledgerOrders() : os.filter(o => o && String(o.stockOwner || '') === csuK))", to: "os.filter(o => o && String(o.stockOwner || '') === csuK)" }] });
  const me = meOf('kh'); as(me._openid);
  const r0 = await X0.answer(me, { kind: 'outbill' }, '2026-11-02', ai0._t.envLazy(me));
  ok(!((r0 && r0.pick && r0.pick.items) || []).length, '撤 ledgerOrders 取数：本部库管勾选单又为空（变红）');
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d5721 有 ' + bad + ' 处不对') : '✅ d5721 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5721 异常'); process.exit(1); });
