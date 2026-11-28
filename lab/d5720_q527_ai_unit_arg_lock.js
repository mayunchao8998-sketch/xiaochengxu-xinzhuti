// -*- coding: utf-8 -*-
// 演练 d5720（问499 第二节／问527）：问 AI 工具层「单位参数」同口径锁
//   带别家单位（集采、本部、全公司）的工具调用：只有公司领导档（admin，或 boss 且单位是公司领导／贸易分公司且已填单位）和名单内的人可跨账；
//   自营员工、没填单位的领导／员工、分公司领导、两单位的人一律固定拒答句，不再悄悄给自营数；
//   能跨账的人，库存等不自带单位逻辑的工具按所点单位的账取数（不再给自营数却不标）。
// 反证：撤掉 answerCore 里的单位参数闸 → 自营员工、没填单位的领导必有一行变红；撤掉没填单位不算公司领导档 → 没填单位的领导变红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const F = require('./q452_ai_fixture');
const { H, J, reset, meOf, books, fresh, ok, as, S, U } = F;
const ROOT = require('./load').ROOT;
const GATE = "if (u0 && !(u0 === '*' && ['outbound', 'arrivals', 'inboundBatches'].indexOf(intent) >= 0)) {";
const BOOKCAN = "(me.role === 'boss' && String(me.orgUnit || '') !== '' && OU.isFullUnit(me.orgUnit))";
const REFUSE = '这个单位的账你看不了，只能看本单位的。';
const KEEPER_NO = '这一项看不了，库管没有权限，只看吨数和批次。';   // 问1004-56：库管金额类（sales／margin）一律先拦，不走单位闸
const asstOf = ai => ({ ai, a: require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports });
const INTENTS = ['stock', 'sales', 'margin', 'outbound', 'arrivals', 'inboundBatches'];
const WHO = { sb: '自营业务经理', pb: '自营物采', kb: '自营库管', kj: '集采库管', kh: '本部库管', ub: '没填单位的领导', us: '没填单位的业务经理', uk: '没填单位的库管', bt: '天津分公司领导', sh: '本部业务经理', sj: '集采业务经理' };
function seed() {
  reset();
  S.users.push(U('ub', 'boss', { orgUnit: '' }), U('us', 'sales', { orgUnit: '' }), U('uk', 'keeper', { orgUnit: '' }));   // 显式空串：load 桩只给 undefined 补默认单位
}
async function run(X, id, intent, unit) {
  const me = meOf(id); as(me._openid);
  try { return await X.a.answer(me, intent, { unit }, '2026-11-02', X.ai._t.envLazy(me)); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; }
}
async function matrix(X) {
  const out = {};
  for (const id of Object.keys(WHO)) for (const it of INTENTS) for (const u of [J, H]) {
    const r = await run(X, id, it, u);
    out[id + '|' + it + '|' + u] = r;
  }
  return out;
}
(async () => {
  seed();
  console.log('══ ① 修后：不能跨账的人带别家单位参数一律拒，且不泄别家记号 ══');
  const X = asstOf(fresh('cloudfunctions/ai/index.js'));
  const m = await matrix(X);
  const deny = Object.keys(WHO);
  deny.forEach(id => INTENTS.forEach(it => [J, H].forEach(u => {
    const r = m[id + '|' + it + '|' + u], own = (id === 'sh' && u === H) || (id === 'sj' && u === J) || (id === 'kh' && u === H) || (id === 'kj' && u === J);
    if ((id === 'sb' || id === 'pb') && u === H) { ok(!(r && r.refused && r.text === REFUSE), '问1025 贸易的' + WHO[id] + ' ' + it + ' 带本部 → 放行（贸易同岗位看本部账，两账分开；实：' + String(r && r.text).slice(0, 30) + '）'); return; }
    if ((id === 'kb' || id === 'kj' || id === 'kh') && (it === 'sales' || it === 'margin')) { ok(r && r.refused === true && r.text === KEEPER_NO, '问1004-56 ' + WHO[id] + ' ' + it + ' 带 ' + (u === J ? '集采' : '本部') + ' → 库管金额类先于单位闸硬拒、原话固定（实：' + String(r && r.text).slice(0, 30) + '）'); return; }
    if (id === 'kb' && u === H) { ok(!(r && r.refused && r.text === REFUSE), '问499-C1 自营库管 ' + it + ' 带本部 → 放行（库房共用，实：' + String(r && r.text).slice(0, 30) + '）'); return; }
    if (id === 'kb') { ok(r && r.refused === true && r.text === REFUSE, '问1004-71 注册贸易的库管 ' + it + ' 带集采 → 固定拒（问1018：不碰集采账，收窄问499-C1；实：' + String(r && r.text).slice(0, 30) + '）'); return; }
    if (own) { ok(!(r && r.refused && r.text === REFUSE), WHO[id] + ' ' + it + ' 带本单位 unit 不拒'); return; }
    if (id === 'uk') { ok(!(r && r.refused && r.text === REFUSE), '问1004-116 共用库管（没填单位）' + it + ' 带 ' + (u === J ? '集采' : '本部') + ' → 与 api 一致，放行（d7317 逐格钉）'); return; }
    ok(r && r.refused === true && r.text === REFUSE, WHO[id] + ' ' + it + ' 带 ' + (u === J ? '集采' : '本部') + ' → 固定拒（实：' + String(r && r.text).slice(0, 30) + '）');
  })));
  console.log('\n══ ② 能跨账的人（运维）：库存按所点单位的账，不给自营数 ══');
  for (const [u, tok] of [[J, '集采'], [H, '本部']]) {
    const r = await run(X, 'a', 'stock', u), bs = books(r);
    ok(!r.refused && bs.length === 1 && bs[0] === tok, '运维 stock unit=' + tok + ' 只见 ' + tok + ' 账（实：' + bs.join('、') + '）');
  }
  { const r = await run(X, 'kb', 'stock', H), bs = books(r);
    ok(!r.refused && bs.length === 1 && bs[0] === '本部', '自营库管 stock unit=本部 只见本部账（实：' + bs.join('、') + '）'); }
  console.log('\n══ ③ 反证 ══');
  seed();
  const XK = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/tools239.js': { replace: [{ from: "me && me.role === 'keeper' && WH.isConsign(u)) return { ok: require('./data.js').keeperMay(me, u) };", to: 'false) return { ok: false };' }, { from: "if (require('./bookgate.js').homeCan(me, u)) return { ok: true };", to: '' }] } }));
  const rk = await run(XK, 'kb', 'stock', H);
  ok(rk.refused === true && rk.text === REFUSE, '撤掉自营库管放行：自营库管 stock 带本部又被拒（反证变红）');
  const rs = await run(XK, 'sb', 'stock', H);
  ok(rs.refused === true && rs.text === REFUSE, '撤掉贸易看本部（问1025）：自营业务经理 stock 带本部又被拒（反证变红）');
  const XG = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/tools239.js': { replace: [{ from: "require('./bookgate.js').keeperBookDenied(me, u)", to: 'false' }, { from: "WH.isConsign(u)) return { ok: require('./data.js').keeperMay(me, u) };", to: "WH.isConsign(u)) return { ok: true };" }] } }));
  const rg = await run(XG, 'kb', 'stock', J);
  ok(!rg.refused, '撤掉库管账本闸（问1004-71，含问1018 补 keeperMay 一层）：贸易库管 stock 带集采不再被拒（反证变红）');
  seed();
  const X0 = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/assistant.js': { replace: [{ from: GATE, to: 'if (false) {' }] } }));
  const r0 = await run(X0, 'sb', 'stock', J), r1 = await run(X0, 'ub', 'margin', H);
  ok(!(r0.refused && r0.text === REFUSE), '撤掉单位参数闸：自营业务经理 stock 带集采不再被拒（反证变红）');
  ok(!(r1.refused && r1.text === REFUSE), '撤掉单位参数闸：没填单位的领导 margin 带本部不再被拒（反证变红）');
  seed();
  // 2026-11-03 问499 全量新红：修补五在 assistant.js 入口另加了一道「空单位领导库存类意图固定句拒」，会盖住 bookgate 这一层；反证要单独验 bookgate，所以同时撤掉那一道，断言不动
  const XB = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/bookgate.js': { replace: [{ from: "String(me.orgUnit || '') === OU.TOP_UNIT || me.bookAll === true", to: 'OU.isFullUnit(me.orgUnit)' }] }, 'cloudfunctions/ai/assistant.js': { replace: [{ from: "['stock', 'runout', 'holding', 'priority', 'breakeven', 'guidePrice'].indexOf(intent) >= 0 && require('./orgdoc.js')", to: "false && require('./orgdoc.js')" }] } }));
  const r2 = await run(XB, 'ub', 'stock', J);
  ok(!(r2.refused && r2.text === REFUSE), '撤掉「没填单位不算公司领导档」：没填单位的领导 stock 带集采放行（反证变红）');
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d5720 有 ' + bad + ' 处不对') : '✅ d5720 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d5720 异常'); process.exit(1); });
