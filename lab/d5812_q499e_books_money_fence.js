// -*- coding: utf-8 -*-
// 演练 d5812（问499-E 11-03，任务E 追加 a/b + 本部带钱重钉）：
//   ① 本部、集采带钱，各看本账：scope 的 money 随单位配置；本部人点名别家账仍拒（固定句）；
//   ② 自营库管能问三家（问452「库房共用」保留，selfFence 放行、unitAllowed 放行）；集采／本部库管点名别家 → 拒；
//   ③ 分公司领导点名别的单位：全称、简称（集采／本部／总部／物贸总部）一律由 crossunit 程序拦，覆盖全部分公司；本单位不拦；
//   ④ 公司领导、运维不受拦。
// 撤修反证：撤 r.money 按单位配置 → ①变红；撤 selfFence 的库管豁免 → ②变红；撤 shortNamed → ③变红；撤 unitAllowed 的账隔离 → ②变红。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const F = require('./q452_ai_fixture');
const { H, J, reset, meOf, fresh, ok, fails, S, U } = F;
const OU0 = () => fresh('cloudfunctions/ai/orgunits.js');
function seed() { reset(); S.users.push(U('ub', 'boss', { orgUnit: '' }), U('uk', 'keeper', { orgUnit: '' })); }
const REFUSE_TXT = '这个单位的账你看不了，只能看本单位的。';
(async () => {
  seed();
  console.log('══ ① 本部／集采带钱、各看本账 ══');
  let T = fresh('cloudfunctions/ai/tools239.js');
  const env = { orders: async () => S.orders, ordersAll: async () => S.orders, topStaff: async () => false };
  for (const [id, u] of [['sh', H], ['bh', H], ['sj', J], ['bj', J]]) {
    const r = await T.scope(meOf(id), { unit: u }, env, S.orders);
    ok(!r.refused && r.unitMode === true && r.money === true, id + ' 看本账：带金额、不拒（money=' + r.money + '）');
  }
  for (const [id, u] of [['sh', J], ['sj', H], ['kh', J], ['kj', H]]) {
    const r = await T.scope(meOf(id), { unit: u }, env, S.orders);
    ok(r.refused && r.refused.text === REFUSE_TXT, id + ' 点名「' + (u || '空') + '」→ 固定拒句');
  }
  { const r = await T.scope(meOf('sh'), {}, env, S.orders); ok(!r.refused && r.unit === H, '本部人不带 unit 就查本人所属单位的账（问495）'); }
  console.log('\n══ ② 自营库管三家可问、集采／本部库管不可 ══');
  const BG = fresh('cloudfunctions/ai/bookgate.js');
  for (const q of ['本部今天出了几车', '总部库存']) ok(BG.selfFence(q, meOf('kb')) === null, '自营库管问「' + q + '」不被 selfFence 拦（问452）');
  ok(BG.selfFence('集采有多少货', meOf('kb')) !== null, '注册到贸易的库管问「集采有多少货」被 selfFence 固定句拦（问1018 补：只碰自营和本部）');
  for (const q of ['集采有多少货', '本部今天出了几车', '总部库存']) ok(BG.selfFence(q, meOf('uk')) === null, '单位为空的共用库管问「' + q + '」不被 selfFence 拦（问1014，三家都能问）');
  { const r = await T.scope(meOf('kb'), { unit: H }, env, S.orders); ok(!r.refused && r.unitMode === true, '自营库管工具带 unit=' + H + ' 放行（问499-C1：库房共用；d5720 同钉）'); }
  { const r = await T.scope(meOf('kb'), { unit: J }, env, S.orders); ok(r.refused && r.refused.text === REFUSE_TXT, '注册贸易的库管工具带 unit=' + J + ' 拒（问1004-71／问1018：不碰集采账，收窄问499-C1；d5720 同钉）'); }
  { const r = await T.scope(meOf('uk'), { unit: J }, env, S.orders); ok(!r.refused, '共用库管（没填单位）带集采放行（问1004-116：与 api 一致，d7317 逐格钉）'); }
  for (const [id, u] of [['kj', H], ['kh', J]]) { const r = await T.scope(meOf(id), { unit: u }, env, S.orders); ok(r.refused && r.refused.text === REFUSE_TXT, id + ' 库管点名别家 → 固定拒（集采、本部库管只看本账）'); }
  seed(); T = fresh('cloudfunctions/ai/tools239.js');
  const C = fresh('cloudfunctions/ai/consign.js');
  for (const [id, q] of [['kj', '本部有多少货'], ['kh', '集采有多少货'], ['kj', '总部库存'], ['kh', '集采这月出库']]) {
    const r = await C.early(q, meOf(id)); ok(!!r && r.id !== undefined && /别|看不|本账|只能|寄存/.test(String(r.text || '')) , id + ' 点名别家「' + q + '」→ 拒（' + (r && r.id) + '）');
  }
  console.log('\n══ ③ 分公司领导点名别的单位 ══');
  const CU = fresh('cloudfunctions/ai/crossunit.js');
  const OU = fresh('cloudfunctions/ai/orgunits.js');
  const branches = OU.ORG_UNITS.filter(n => n !== H && n !== OU.TOP_UNIT && !/公司领导|建投物贸用户/.test(n));
  ok(branches.length >= 8, '分公司样本 ' + branches.length + ' 家');
  let miss = [];
  branches.forEach(own => {
    branches.filter(x => x !== own).forEach(x => { if (!CU.match('帮我看看' + x + '的库存', own)) miss.push(own + '→' + x); });
    ['集采', '本部', '总部', '物贸总部', '集采分公司', '物资贸易总部'].forEach(x => { if (own.indexOf(x) >= 0 || x.indexOf(own) >= 0) return; const homeOk = own === '贸易分公司' && x !== '集采' && x !== '集采分公司';   // 问1025：贸易分公司看本部账，不拦；集采照拦
      if (homeOk) { if (CU.match('问一下' + x + '的数', own)) miss.push(own + '→' + x + ' 被拦（应放行）'); return; }
      if (!CU.match('问一下' + x + '的数', own)) miss.push(own + '→' + x); });
    if (CU.match('我们' + own + '的库存', own)) miss.push(own + ' 本单位被拦');
  });
  ok(miss.length === 0, '全部分公司点名别家（全称＋简称）都拦、本单位不拦（漏：' + miss.slice(0, 5).join('、') + '）');
  ok(!CU.match('集采这月利润', J) && !!CU.match('本部库存', J) && !CU.match('本部库存', H), '集采问本部拦、集采问集采／本部问本部不拦');
  console.log('\n══ ④ 公司领导、运维不受拦 ══');
  ok(BG.bookCan(meOf('a')) && !BG.bookCan(meOf('bt')) && !BG.bookCan(meOf('bm')), '运维可跨账；分公司领导（含贸易分公司）不可');
  console.log('\n══ 撤修反证 ══');
  const ps = { 'cloudfunctions/ai/tools239.js': { replace: [{ from: 'r.unitMode = true; r.money = true;', to: 'r.unitMode = true; r.money = false;' }] } };
  seed(); const T0 = fresh('cloudfunctions/ai/tools239.js', ps);
  const r0 = await T0.scope(meOf('sh'), { unit: H }, env, S.orders);
  ok(r0.money === false, '撤：money 写死 false → 本部看不到金额（①变红）');
  seed();
  const BG1 = fresh('cloudfunctions/ai/bookgate.js', { 'cloudfunctions/ai/bookgate.js': { replace: [{ from: "if (me.role === 'keeper' && String(me.orgUnit || '') === '') return null;", to: '' }] } });
  ok(BG1.selfFence('集采有多少货', meOf('uk')) !== null, '撤共用库管豁免：单位为空的库管问集采被拦（②变红）');
  const CU0 = fresh('cloudfunctions/ai/crossunit.js', { 'cloudfunctions/ai/crossunit.js': { replace: [{ from: '|| shortNamed(t, own)', to: '' }] } });
  ok(!CU0.match('本部库存', '天津分公司'), '撤简称：天津分公司问本部不再被拦（③变红）');
  const CU1 = fresh('cloudfunctions/ai/crossunit.js', { 'cloudfunctions/ai/crossunit.js': { replace: [{ from: "n !== own);", to: "false);" }] } });
  ok(!CU1.match('帮我看看贸易分公司的库存', '天津分公司'), '撤全称名单：全称点名不再被拦（③变红）');
  {
    const T1b = fresh('cloudfunctions/ai/tools239.js', { 'cloudfunctions/ai/tools239.js': { replace: [{ from: "me && me.role === 'keeper' && WH.isConsign(u)", to: 'false' }, { from: "if (require('./bookgate.js').homeCan(me, u)) return { ok: true };", to: '' }] } });
    const r1b = await T1b.scope(meOf('kb'), { unit: H }, env, S.orders);
    ok(r1b.refused && r1b.refused.text === REFUSE_TXT, '撤自营库管放行（连同问1025 贸易看本部）：自营库管带本部又被拒（C1 反证变红）'); }
  { const T2 = fresh('cloudfunctions/ai/tools239.js', { 'cloudfunctions/ai/tools239.js': { replace: [{ from: "require('./bookgate.js').keeperBookDenied(me, u)", to: 'false' }, { from: "WH.isConsign(u)) return { ok: require('./data.js').keeperMay(me, u) };", to: "WH.isConsign(u)) return { ok: true };" }] } });
    const r2 = await T2.scope(meOf('kb'), { unit: J }, env, S.orders);
    ok(!r2.refused, '撤掉库管账本闸（问1004-71，含问1018 补 keeperMay 一层）：贸易库管带集采不再被拒（反证变红）'); }
  console.log(fails() ? '❌ d5812 有失败：' + fails() : '✅ d5812 全部通过');
  process.exit(fails() ? 1 : 0);
})();
