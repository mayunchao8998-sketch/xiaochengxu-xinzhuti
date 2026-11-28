// -*- coding: utf-8 -*-
// d8101 · 问1302-01：行情分析、日报每天必有稿，回落链写死在云端：Claude 稿 → Muse 稿 → 程序稿（纯数据，不经混元）。
// ①00:30 备数没成，04:30 挑稿（定时器）现场备数，仍出程序稿，05:00 行情稿进看板读的 market_briefs；
// ②定稿后到的高档稿覆盖（程序→Muse→Claude），同档或低档只记录；没过核的不覆盖；别路（mac）的行情稿不被顶掉；
// ③每条带反证：改坏对应源码，判分变红。
// 运行：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8101_q1302_01_fallback_chain.js
'use strict';
const path = require('path');
const CF = path.join(__dirname, '..', 'cloudfunctions');
const BD = p => path.join(CF, 'briefDesk', p);
const R = require(BD('router.js')), D = require(BD('desk.js')), I = require(BD('intake.js')), S = require(BD('sim.js')), FB = require(BD('fallback.js')), M = require('./q1241_mut.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const DAY = '2026-12-02';
const T0430 = D.atBj(DAY, 4, 30), T0500 = D.atBj(DAY, 5, 0), T0530 = D.atBj(DAY, 5, 30);
const loadFx = async () => S.fixture(DAY);
const mk = d => d.get('market_briefs', DAY);
async function chain(RM, DM, IM) {   // 一条龙：没备数 → 04:30 → 05:00，用（可能被改坏的）模块
  const d = S.memDb();
  const deps = n => ({ d, keys: { read: 'r', write: 'w' }, now: n, live: true, load: loadFx });
  await RM.handleTimer({ TriggerName: 'briefPick' }, deps(T0430));
  await RM.handleTimer({ TriggerName: 'briefFinal' }, deps(T0500));
  return d;
}
(async () => {
  console.log('— ①备数没成：04:30／05:00 定时器现场备数，仍出程序稿');
  const d = await chain(R, D, I);
  const fins = Object.values(d.S.brief_final || {});
  ok(fins.length >= 4 && fins.every(f => f.tier === 'program' && f.status === 'final' && f.body && f.title), '没有任何备数包，仍给每份出定稿（程序档、已 final）：' + fins.length + ' 份');
  ok(fins.some(f => f.slot === 'market_all3') && fins.some(f => f.type === 'daily'), '行情、日报都有');
  const m0 = await mk(d);
  ok(m0 && m0.by === 'desk' && m0.tier === 'program' && m0.body, '行情稿 05:00 进了看板读的 market_briefs（程序档）');
  ok(!Object.values(d.S.brief_draft || {}).length, '程序稿没有走写稿方（brief_draft 为空，不经混元、不经 Claude）');
  { // 反证：timer 不带取数口 → 没有稿
    const RM = M.load(BD('router.js'), [["if (act === 'pick') return D.pickDay(Object.assign({}, c, { load: deps.load }));", "if (act === 'pick') return D.pickDay(c);"], ["return D.finalizeDay(Object.assign({}, c, { load: deps.load }));", "return D.finalizeDay(c);"]]);
    const dd = await chain(RM); ok(Object.keys(dd.S.brief_final || {}).length === 0, '反证：定时器不带取数口，没备数就没稿（证明保底靠现场备数）'); }
  { const DM = M.load(BD('desk.js'), [["if (!packs.length && typeof ctx.load === 'function')", 'if (false)']]);
    const dd = S.memDb(); await DM.pickDay({ d: dd, test: false, day: DAY, now: T0430, load: loadFx });
    ok(Object.keys(dd.S.brief_final || {}).length === 0, '反证：摘掉 desk 里的现场备数，没备数就没稿'); }
  { const dd = S.memDb(); const r = await D.pickDay({ d: dd, test: false, day: DAY, now: T0430, load: async () => { throw new Error('boom'); } });
    ok(r.ok === true && r.prepErr === 'boom', '现场备数自己出错：不抛、报 prepErr，不拖垮定时器'); }

  console.log('— ②晚到的高档稿覆盖定稿');
  const pm = await d.get('brief_pack', DAY + '_market_all3');
  const goodM = FB.doc(pm); const claudeDoc = Object.assign({}, goodM, { title: 'Claude 行情稿', body: goodM.body + '' });
  let r = await I.accept(d, { test: false, now: T0530, day: DAY, slot: 'market_all3', writer: 'muse', doc: Object.assign({}, goodM, { title: 'Muse 行情稿' }) });
  ok(r.result === 'upgraded', 'Muse 稿（05:30，定稿是程序档）→ 升档覆盖');
  let f = await d.get('brief_final', DAY + '_market_all3'); let m = await mk(d);
  ok(f.tier === 'muse' && f.title === 'Muse 行情稿' && f.status === 'final' && f.visibleAt === T0500 && m.tier === 'muse' && m.title === 'Muse 行情稿', '定稿与 market_briefs 都换成 Muse 档，状态、可见时间不变');
  r = await I.accept(d, { test: false, now: T0530 + 6e4, day: DAY, slot: 'market_all3', writer: 'claude', doc: claudeDoc });
  f = await d.get('brief_final', DAY + '_market_all3'); m = await mk(d);
  ok(r.result === 'upgraded' && f.tier === 'claude' && f.upgradedFrom === 'muse' && m.tier === 'claude' && m.title === 'Claude 行情稿', 'Claude 稿后到即覆盖 Muse 稿（定稿、market_briefs 同步）');
  r = await I.accept(d, { test: false, now: T0530 + 12e4, day: DAY, slot: 'market_all3', writer: 'muse', doc: Object.assign({}, goodM, { title: '二次 Muse' }) });
  f = await d.get('brief_final', DAY + '_market_all3'); m = await mk(d);
  ok(r.result === 'late' && f.tier === 'claude' && m.tier === 'claude' && m.title === 'Claude 行情稿', '低档晚到（Muse 在 Claude 定稿后）：只记 late，两处都不动');
  r = await I.accept(d, { test: false, now: T0530 + 18e4, day: DAY, slot: 'market_all3', writer: 'claude', doc: claudeDoc });
  ok(r.result === 'dup' || r.result === 'late', '同档再交：不重复覆盖（' + r.result + '）');
  // 没过核的高档稿不覆盖
  const d2 = await chain(R, D, I);
  const p2 = await d2.get('brief_pack', DAY + '_daily_cs');
  r = await I.accept(d2, { test: false, now: T0530, day: DAY, slot: 'daily_cs', writer: 'claude', doc: Object.assign({}, FB.doc(p2), { body: FB.doc(p2).body + '另有库存123456.789吨。' }) });
  const f2 = await d2.get('brief_final', DAY + '_daily_cs');
  ok(r.result === 'rejected' && r.codes.length > 0 && f2.tier === 'program', '晚到的 Claude 稿含编造数没过核：不覆盖，定稿仍是程序稿');
  // 别路（mac）的行情稿不被顶掉
  const d3 = await chain(R, D, I);
  await d3.set('market_briefs', DAY, Object.assign({}, await mk(d3), { by: 'mac', tier: 'claude', title: 'mac 稿' }));
  r = await I.accept(d3, { test: false, now: T0530, day: DAY, slot: 'market_all3', writer: 'claude', doc: claudeDoc });
  ok(r.result === 'upgraded' && r.market && r.market.written === false && (await mk(d3)).title === 'mac 稿', '别路（mac）写的行情稿：定稿可升档，market_briefs 不覆盖');

  console.log('— ③反证：改坏源码就红');
  const seed = async () => chain(R, D, I);
  { const Im = M.load(BD('intake.js'), [['(TIER_RANK[writer] || 0) > (TIER_RANK[fin.tier] || 0)', 'true']]);
    const dd = await seed(); await Im.accept(dd, { test: false, now: T0530, day: DAY, slot: 'market_all3', writer: 'claude', doc: claudeDoc });
    const x = await Im.accept(dd, { test: false, now: T0530 + 6e4, day: DAY, slot: 'market_all3', writer: 'muse', doc: goodM });
    ok(x.result === 'upgraded' && (await dd.get('brief_final', DAY + '_market_all3')).tier === 'muse', '反证：去掉档次比较，低档稿顶掉 Claude 稿'); }
  { const Im = M.load(BD('intake.js'), [['if (!v.ok)', 'if (false)']]);
    const dd = await seed(), p = await dd.get('brief_pack', DAY + '_daily_cs');
    const x = await Im.accept(dd, { test: false, now: T0530, day: DAY, slot: 'daily_cs', writer: 'claude', doc: Object.assign({}, FB.doc(p), { body: FB.doc(p).body + '另有库存123456.789吨。' }) });
    ok(x.result === 'upgraded' && (await dd.get('brief_final', DAY + '_daily_cs')).tier === 'claude', '反证：去掉晚到稿过核，编造数的稿覆盖了定稿'); }
  { const Im = M.load(BD('intake.js'), [["fin.status === 'final') mk =", "false) mk ="]]);
    const dd = await seed(); await Im.accept(dd, { test: false, now: T0530, day: DAY, slot: 'market_all3', writer: 'claude', doc: claudeDoc });
    ok((await mk(dd)).tier === 'program', '反证：升档不同步 market_briefs，看板还是程序稿'); }
  { const Im = M.load(BD('intake.js'), [["old.by !== 'desk') return", "false) return"]]);
    const dd = await seed(); await dd.set('market_briefs', DAY, Object.assign({}, await mk(dd), { by: 'mac', title: 'mac 稿' }));
    await Im.accept(dd, { test: false, now: T0530, day: DAY, slot: 'market_all3', writer: 'claude', doc: claudeDoc });
    ok((await mk(dd)).title !== 'mac 稿', '反证：去掉「别路稿不覆盖」，mac 稿被顶掉'); }
  console.log(bad ? '✗ d8101 有 ' + bad + ' 项不过' : '✓ d8101 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
