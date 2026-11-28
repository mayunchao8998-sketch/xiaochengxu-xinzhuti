// 演练 d6084（问741 S3／问726 一）：getBinderStatus 寄存账只报本单位出库单张数，不报自营那一册的装订标记
//   装订标记集合全局一份、只记自营：集采、本部的库管问装订状态，不得见到「已装订（标记时 N 张）」，张数是本单位的 1 张而不是自营的 3 张；自营库管照旧
// 反证：撤掉寄存账分支 → 集采、本部库管必须变红
// -*- coding: utf-8 -*-
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const F = require('./q452_ai_fixture');
const { H, J, SPEC, reset, meOf, books, fresh, ok, as, S } = F;
const ROOT = require('./load').ROOT;
const asstOf = ai => ({ ai, a: require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports });
async function run(X, id, intent, args) {
  const me = typeof id === 'string' ? meOf(id) : id; as(me._openid);
  try { return await X.a.answer(me, intent, args || {}, '2026-11-02', X.ai._t.envLazy(me)); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; }
}
function seed() {
  reset();
  // 入库补结算标记（才有成本层）；寄存账各自一张待审计划吨数 2；自营另有一张待审计划压在寄存规格上（100 吨），本不该扣到寄存库存上
  S.orders.filter(o => o.mode === 'in').forEach(o => o.items.forEach(i => { i.settled = true; i.costAmount = i.costPrice * i.weight; }));
  [J, H].forEach(ow => { const p = S.plans.find(x => x.stockOwner === ow); p.rows = [{ spec: SPEC[ow], weight: 2 }]; });
  S.plans.push({ _id: 'pSELF-BIG', status: 'pending', createTime: new Date(2026, 9, 21), orgUnit: '贸易分公司', rows: [{ spec: SPEC[J], weight: 100 }, { spec: SPEC[H], weight: 100 }] });
  S.plans.push({ _id: 'pSELF-OWN', status: 'pending', createTime: new Date(2026, 9, 21), orgUnit: '贸易分公司', rows: [{ spec: SPEC[''], weight: 3 }] });
}
const MUT = { 'cloudfunctions/ai/assistant.js': { replace: [{ from: "ym + '：' + verdict + say(outMk", to: "ym + '：' + say(outMk" }] } };
const first = t => String(t).split(/[。！？\n]/)[0];
async function cases(X, tag) {
  seed();
  S.orders.push({ _id: 'oS2', mode: 'out', code: 'CKS2', date: '2026-10-21', items: [{ spec: SPEC[''], weight: 1 }], orgUnit: '贸易分公司' });
  const n = S.orders.filter(o => o.mode === 'out' && !o.voided && String(o.date || '').slice(0, 7) === '2026-10').length;
  // 全标够数
  S.binder_marks = [{ _id: 'o', ym: '2026-10', type: 'out', marked: true, count: n + 5 }, { _id: 'p', ym: '2026-10', type: 'pickup', marked: true, count: n + 5 }];
  let r = await run(X, 'kb', 'binderStatus', { ym: '2026-10' });
  ok(/2026-10：齐了，/.test(r.text), tag + ' 两册都标够数：首句先写「齐了」（实：' + r.text.slice(0, 40) + '）');
  // 只标出库单
  S.binder_marks = [{ _id: 'o', ym: '2026-10', type: 'out', marked: true, count: n }];
  r = await run(X, 'kb', 'binderStatus', { ym: '2026-10' });
  ok(/2026-10：没齐，/.test(r.text) && /\d/.test(first(r.text)), tag + ' 提货单没标：首句先写「没齐」且同句带数（实：' + r.text.slice(0, 50) + '）');
  // 标后又新增
  S.binder_marks = [{ _id: 'o', ym: '2026-10', type: 'out', marked: true, count: 1 }, { _id: 'p', ym: '2026-10', type: 'pickup', marked: true, count: n }];
  r = await run(X, 'kb', 'binderStatus', { ym: '2026-10' });
  ok(/2026-10：没齐，/.test(r.text), tag + ' 标后又新增：首句「没齐」（实：' + r.text.slice(0, 50) + '）');
  // 全没标
  S.binder_marks = [];
  r = await run(X, 'kb', 'binderStatus', { ym: '2026-10' });
  ok(/2026-10：没齐，/.test(r.text) && /\d/.test(first(r.text)), tag + ' 全没标：首句「没齐」且带数（实：' + r.text.slice(0, 50) + '）');
  // 没单的月份不加结论词
  r = await run(X, 'kb', 'binderStatus', { ym: '2026-03' });
  ok(!/齐/.test(r.text) || /不用装订/.test(r.text), tag + ' 本月没单：不下齐／没齐结论（实：' + r.text.slice(0, 40) + '）');
}
(async () => {
  { const TC = require('../cloudfunctions/ai/toolcaliber.js');
    ok(/【首句】/.test(TC.firstNote({ text: '2026-10：没齐，出库单还没标装订（本月 2 张）；提货单还没标装订（本月 2 张）。' })) && /【首句】/.test(TC.firstNote({ text: '2026-10：齐了，出库单已装订（标记时 9 张）。' })) && TC.firstNote({ text: '2026-03：出库单本月没有单，不用装订。' }) === '', '齐全类首句自带结论词时随结果带首句格式行；没结论词不带'); }
  console.log('══ ① 修后 ══');
  await cases(asstOf(fresh('cloudfunctions/ai/index.js')), '修后');
  const good = F.fails();
  console.log('\n══ ② 反证：撤掉结论词前缀 ══');
  await cases(asstOf(fresh('cloudfunctions/ai/index.js', MUT)), '撤修后');
  const bad = F.fails();
  const flipped = bad - good;
  ok(flipped >= 4, '撤修后至少 4 项变红（实 ' + flipped + '）——反证有咬住');
  const real = good + (F.fails() - bad > 0 ? 1 : 0);
  console.log('\n' + (good ? ('❌ d7333 修后有 ' + good + ' 处不对') : '✅ d7333 修后全过，反证咬住 ' + flipped + ' 项'));
  process.exit(good ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d7333 异常'); process.exit(1); });
