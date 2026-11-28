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
const MUT = { 'cloudfunctions/ai/assistant.js': { replace: [{ from: "if (data.ledgerUnit(me) && (me._lv || me.role !== 'admin')) return { text: ym", to: "if (false) return { text: ym" }] } };
const ADJ = () => Object.assign({}, meOf('a'), { _lv: J });   // 运维点名问集采（问741 审核补：admin 挂 _lv 也按集采账）
function seedB() {
  seed();
  S.orders.push({ _id: 'oS2', mode: 'out', code: 'CKS2', date: '2026-10-21', items: [{ spec: SPEC[''], weight: 1 }], orgUnit: '贸易分公司' }, { _id: 'oS3', mode: 'out', code: 'CKS3', date: '2026-10-22', items: [{ spec: SPEC[''], weight: 1 }], orgUnit: '贸易分公司' });   // 自营出库单共 3 张
  S.binder_marks = [{ _id: '2026-10_out', ym: '2026-10', type: 'out', marked: true, count: 7 }, { _id: '2026-10_pickup', ym: '2026-10', type: 'pickup', marked: true, count: 7 }];
}
(async () => {
  console.log('══ ① 修后 ══');
  seedB();
  const X = asstOf(fresh('cloudfunctions/ai/index.js'));
  for (const [id, nm] of [['kj', '集采库管'], ['kh', '本部库管'], ['bj', '集采领导'], ['bh', '本部领导']]) {
    const r = await run(X, id, 'binderStatus', { ym: '2026-10' }), j = JSON.stringify(r);
    ok(!/已装订|标记时|还没标/.test(j) && !/"已装订"/.test(j), nm + ' 不见自营那一册的装订标记（实：' + String(r.text).slice(0, 40) + '）');
    ok(/1 张/.test(r.text) && !/3 张|7 张/.test(j), nm + ' 张数是本单位的 1 张（实：' + String(r.text).slice(0, 40) + '）');
  }
  { const r = await run(X, 'kb', 'binderStatus', { ym: '2026-10' });
    ok(/已装订（标记时 7 张/.test(r.text), '自营库管 照旧见装订标记（实：' + String(r.text).slice(0, 50) + '）'); }
  { const r = await run(X, ADJ(), 'binderStatus', { ym: '2026-10' }), j = JSON.stringify(r);
    ok(!/已装订|标记时|还没标/.test(j) && /1 张/.test(r.text) && !/3 张|7 张/.test(j), '运维点名集采 不见自营册标记、张数是集采的 1 张（实：' + String(r.text).slice(0, 40) + '）'); }
  console.log('\n══ ② 反证：撤掉寄存账分支 ══');
  seedB();
  const X0 = asstOf(fresh('cloudfunctions/ai/index.js', MUT));
  for (const [id, nm] of [['kj', '集采库管'], ['kh', '本部库管']]) {
    const r = await run(X0, id, 'binderStatus', { ym: '2026-10' });
    ok(/已装订|标记时/.test(JSON.stringify(r)), '撤修后 ' + nm + ' 见到自营那一册的装订标记（反证变红，实：' + String(r.text).slice(0, 40) + '）');
  }
  { const r = await run(X0, ADJ(), 'binderStatus', { ym: '2026-10' });
    ok(/已装订|标记时/.test(JSON.stringify(r)), '撤修后 运维点名集采 见到自营那一册的装订标记（反证变红，实：' + String(r.text).slice(0, 40) + '）'); }
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d6084 有 ' + bad + ' 处不对') : '✅ d6084 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6084 异常'); process.exit(1); });
