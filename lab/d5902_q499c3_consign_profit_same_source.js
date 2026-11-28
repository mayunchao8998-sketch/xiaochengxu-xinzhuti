// -*- coding: utf-8 -*-
// 演练 d5902（问499-C3）：寄存两单位（集采）毛利——AI 问集采利润与看板 qBoot 的 kpiBook 必须是同一个数
//   同一夹具（集采本月一进一出）：看板侧取集采库管 qBoot 的 kpiBook（gross／sale），AI 侧取公司领导问集采 margin（data.gross／sale）。
//   ① AI 侧按 FIFO 真值（销售 27200、成本 24800、毛利 2400）；② 直连 api 真实输出（无任何测试补丁，2026-11-03 收尾-D 已把修复做进 api/index.js 的 unitCostCalc kpi 分支）：集采、本部看板 kpiBook 与 AI 逐项相等；
//   ③ 反证甲：把 api 修复还原成旧一行（保留货主）→ kpiBook 回到恒 0，与 AI 不等（变红）；反证乙：AI 侧账视图不归一（不去货主）→ 集采单被自营口径滤空，与看板不等；
//   ④ 自营不变：贸易分公司库管（自营货）修复版与还原版 kpiBook 逐项相等，且非 0（证明没动自营口径）。
process.env.UNITSTOCK_LEGACY_NEW = '1';
const C = require('./v15chain');
const L = require('./load');
const F = require('./q452_ai_fixture');
const path = require('path');
const { S, ok, finish } = C;
const J = '集采分公司';
// 问1169-6（审核裁，照问1203 显式 book 重写）：修复＝看板 monthKpi 显式带 book（bkUC，服务端算出）、AI 侧 data.orders 按 stockOwner === book 显式取本账。
//   原变异（还原「抹货主」一行）的目标行已被问1203 换掉；现撤 book：API 侧不传 bkUC → kpiBook 落回自营账；AI 侧不按 book 过滤 → 三账混算。
const FIXED = 'res.kpi = KPI.monthKpi(view, ps, week ? week[1] : today, bkUC);';
const OLDV = 'res.kpi = KPI.monthKpi(view, ps, week ? week[1] : today);';
const REVERT = [{ from: FIXED, to: OLDV }];   // 撤修：还原成修复前一行
const B = '物资贸易总部', T = '贸易分公司';
const pair = (tag, owner, unit) => {
  const o = owner ? { stockOwner: owner } : {};
  return [
    Object.assign({ _id: tag + 'IN', code: 'RK-' + tag, mode: 'in', date: '2026-11-01', voided: false, verified: true, settleStatus: 'settled', truck: 'FAKE_a' + tag, party: 'FAKE_s', items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: 20, pieces: 1, settled: true, costPrice: 3100, costAmount: 62000 }], totalWeight: 20, totalCost: 62000 }, o),
    Object.assign({ _id: tag + 'OUT', code: 'CK-' + tag, mode: 'out', date: '2026-11-02', createTime: new Date(2026, 10, 2), orgUnit: unit, wxStatus: 'done', truck: 'FAKE_b' + tag, customer: 'FAKE_c', customerName: 'FAKE_c', salesOpenid: 'FAKE_' + tag + 's', _openid: 'FAKE_' + tag + 's', items: [{ spec: 'Φ16×12000', grade: 'HRB400E', weight: 8, pieces: 1, unitPrice: 3400, price: 3400, salePrice: 3400, saleAmount: 27200, costPrice: 3100 }], totalWeight: 8 }, o)
  ];
};
function seedAll() {
  C.seed(X => {
    X.orders = [].concat(pair('J', J, J), pair('B', B, B), pair('T', '', T));
    const mk = (id, role, unit) => X.users.push({ _id: 'U_' + id, _openid: 'FAKE_' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit });
    mk('jck', 'keeper', J); mk('bbk', 'keeper', B); mk('trk', 'keeper', T); mk('top', 'boss', '公司领导');
  });
}
async function aiMargin(unit, mods) {
  const ai = F.fresh('cloudfunctions/ai/index.js', mods);
  const a = require(path.join(L.ROOT, 'cloudfunctions/ai/assistant.js'));
  const me = S.users.find(u => u._openid === 'FAKE_top'); C.as('FAKE_top');
  const r = await a.answer(me, 'margin', { unit: unit, from: '2026-11-01', to: '2026-11-03' }, '2026-11-03', ai._t.envLazy(me));
  return r && r.data || {};
}
async function board(api, who) { L.as(who); const r = await api.main({ action: 'qBoot' }); return (r && r.data && r.data.kpiBook) || {}; }
(async () => {
  seedAll();
  const apiNow = L.load('cloudfunctions/api/index.js', { replace: [] });                 // 真实 api，不打任何补丁
  const apiRev = L.load('cloudfunctions/api/index.js', { replace: REVERT });             // 撤修：还原成修复前
  const kJ = await board(apiNow, 'FAKE_jck'), kB = await board(apiNow, 'FAKE_bbk');
  const kJr = await board(apiRev, 'FAKE_jck'), kBr = await board(apiRev, 'FAKE_bbk');
  const aiJ = await aiMargin(J), aiB = await aiMargin(B);
  console.log('── ① AI 侧 FIFO 真值 ──');
  [[J, aiJ], [B, aiB]].forEach(([n, ai]) => ok(ai.sale === 27200 && ai.cost === 24800 && ai.gross === 2400, 'AI 问' + n + '利润：销售 27200、成本 24800、毛利 2400（实：' + [ai.sale, ai.cost, ai.gross] + '）'));
  console.log('── ② 直连 api 真实输出（无测试补丁）：看板 kpiBook ＝ AI 同一个数 ──');
  [[J, kJ, aiJ], [B, kB, aiB]].forEach(([n, k, ai]) => ok(k.ready !== false && k.sale === ai.sale && k.gross === ai.gross && k.sale > 0, n + '看板 kpiBook sale／gross ＝ AI（' + [k.sale, k.gross] + ' ＝ ' + [ai.sale, ai.gross] + '）'));
  console.log('── ③ 撤修反证 ──');
  [[J, kJr, aiJ], [B, kBr, aiB]].forEach(([n, k, ai]) => ok(!(k.sale === ai.sale && k.gross === ai.gross), '撤 api 的 book（monthKpi 不带 bkUC）：' + n + '看板 kpiBook 回到 ' + [k.sale, k.gross] + '，与 AI ' + [ai.sale, ai.gross] + ' 不一致（反证变红）'));
  const aiBad = await aiMargin(J, { 'cloudfunctions/ai/data.js': { replace: [{ from: "Object.assign({}, o, { _book: u }); delete c.stockOwner; return c;", to: "Object.assign({}, o, { _book: u }); return c;" }] } });   // 撤 AI 侧账视图归一（问1203-03：本账单取出后去货主、打 _book）：下游按自营口径取，集采单被滤空
  ok(!(kJ.sale === aiBad.sale && kJ.gross === aiBad.gross), '撤 AI 侧账视图归一（取本账去货主）：AI 数掉成 ' + [aiBad.sale, aiBad.gross] + '，与看板不再一致（反证变红）');
  console.log('── ④ 自营口径不变 ──');
  const kT = await board(apiNow, 'FAKE_trk'), kTr = await board(apiRev, 'FAKE_trk');
  ok(kT.ready !== false && kT.sale === 27200 && kT.gross === 2400, '贸易分公司库管（自营货）kpiBook 销售 27200、毛利 2400（实：' + [kT.sale, kT.gross] + '）');
  ok(JSON.stringify(kT) === JSON.stringify(kTr), '自营 kpiBook 修复版与还原版逐字段相等（修复没动自营）');
  finish && finish('d5902');
  process.exit(0);
})().catch(e => { console.error(e); console.log('❌ d5902 异常'); process.exit(1); });
