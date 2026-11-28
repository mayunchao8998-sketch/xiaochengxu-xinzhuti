// -*- coding: utf-8 -*-
// 演练 d6085（问741 R3／问726 一）：B 组 12 个工具的三家隔离总演练（三家各自一本账，按人隔离）
//   工具：getBizSummary、getMyProfit、getHoldInterest、getWeekDiff、getMarginCompare、getMonthTrial、findDoc、getDaily、getProfitRemind、getFunnel、getShipTrend、getShipShift
//   身份：自营、集采、本部各业务经理、物采、领导；每人逐个问一遍，回答里不得出现另两家的单号、客户名、规格记号；本账有数的至少几项要见到本账记号（防空转）
// 反证：撤掉寄存账换源（envLazy 出口与 answerCore 入口两层都撤） → 集采、本部的人至少有一个工具见到别家记号
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const F = require('./q452_ai_fixture');
const { H, J, SPEC, TOK, NAME, reset, meOf, fresh, ok, as, S } = F;
const ROOT = require('./load').ROOT;
const asstOf = ai => ({ ai, a: require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports });
const INTENTS = ['bizSummary', 'myProfit', 'fnHoldInterest', 'fnWeekDiff', 'fnMarginCmp', 'fnMonthTrial', 'findDoc', 'daily', 'profitRemind', 'funnel', 'histTrend', 'shipShift'];
const WHO = [['sb', '', '自营业务经理'], ['pb', '', '自营物采'], ['bm', '', '自营领导'], ['sj', J, '集采业务经理'], ['pj', J, '集采物采'], ['bj', J, '集采领导'], ['sh', H, '本部业务经理'], ['ph', H, '本部物采'], ['bh', H, '本部领导']];
// 回答里出现了别家记号（单号、客户名、供应商、规格）
const foreign = (r, own) => ['', J, H].filter(o => o !== own && (JSON.stringify(r).indexOf(TOK[o]) >= 0 || JSON.stringify(r).indexOf(SPEC[o]) >= 0)).map(o => NAME[o]);
const hasOwn = (r, own) => JSON.stringify(r).indexOf(TOK[own]) >= 0 || JSON.stringify(r).indexOf(SPEC[own]) >= 0;
async function runAll(X, id, own) {
  const me = meOf(id), out = {};
  for (const it of INTENTS) {
    as(me._openid);
    const args = { start: '2026-10-01', end: '2026-10-31', from: '2026-10-01', to: '2026-10-31', month: '2026-10', days: 30, spec: SPEC[own], specs: SPEC[own], tons: 1, weeks: 8, customer: 'CU' + TOK[own] };
    try { out[it] = await X.a.answer(me, it, args, '2026-11-02', X.ai._t.envLazy(me)); } catch (e) { out[it] = { text: 'THROW ' + e.message, table: [] }; }
  }
  return out;
}
function seed() { reset(); S.orders.forEach(o => { o.salesOpenid = o.salesOpenid || undefined; }); }
(async () => {
  console.log('══ ① 修后：每人问 12 个工具，不见别家记号 ══');
  seed();
  const X = asstOf(fresh('cloudfunctions/ai/index.js'));
  let ownHits = 0;
  for (const [id, own, nm] of WHO) {
    const m = await runAll(X, id, own);
    const leaks = INTENTS.filter(it => foreign(m[it], own).length), served = INTENTS.filter(it => !m[it].refused && !/^THROW/.test(m[it].text || '')), hit = INTENTS.filter(it => hasOwn(m[it], own));
    ownHits += hit.length;
    ok(leaks.length === 0, nm + ' 12 个工具都不见别家记号（漏：' + leaks.map(it => it + '→' + foreign(m[it], own).join('、')).join('；') + '；答了 ' + served.length + ' 项，见本账记号 ' + hit.length + ' 项）');
    ok(!INTENTS.some(it => /^THROW/.test(m[it].text || '')), nm + ' 没有异常抛出');
  }
  // 不变性：别家的单、计划改大数、加新单，本账每个人 12 个工具的回答一字不变（只比数，不靠记号；去掉取数时刻）
  const norm = r => JSON.stringify(r).replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}/g, 'T');
  for (const [id, own, nm] of WHO) {
    seed(); const X1 = asstOf(fresh('cloudfunctions/ai/index.js')), m1 = await runAll(X1, id, own);
    seed();
    S.orders.forEach(o => { if (String(o.stockOwner || '') !== own) { o.items.forEach(i => { i.weight = i.weight * 3; }); o.totalWeight = (o.totalWeight || 0) * 3; } });
    S.orders.push(...['', J, H].filter(x => x !== own).map((ow, k) => Object.assign({}, S.orders.find(o => o.mode === 'out' && String(o.stockOwner || '') === ow), { _id: 'xtra' + k, code: 'CKXTRA' + k, date: '2026-10-25' })));
    const X2 = asstOf(fresh('cloudfunctions/ai/index.js')), m2 = await runAll(X2, id, own);
    const dif = INTENTS.filter(it => norm(m1[it]) !== norm(m2[it]));
    ok(dif.length === 0, nm + ' 别家改数、加单后本账 12 个工具回答不变（变了：' + dif.join('、') + '）');
  }
  ok(ownHits >= 6, '防空转：九个身份合计至少 6 项回答带本账记号（实：' + ownHits + '）');
  console.log('\n══ ② 反证：撤掉寄存账换源（envLazy 出口与 answerCore 入口两层都撤） ══');
  seed();
  const X0 = asstOf(fresh('cloudfunctions/ai/index.js', {
    'cloudfunctions/ai/index.js': { replace: [{ from: "return data.ledgerUnit(me) && me.role !== 'admin' ? asst.ledgerEnv(me, E) : E;", to: 'return E;' }] },
    'cloudfunctions/ai/assistant.js': { replace: [{ from: '    env = ledgerEnv(me, env);\n  }\n  env = monthCut', to: '  }\n  env = monthCut' }] } }));
  let leaked = 0, diff = 0;
  for (const [id, own, nm] of WHO.filter(w => w[1])) {
    const m = await runAll(X0, id, own), m1 = await runAll(X, id, own);
    const leaks = INTENTS.filter(it => foreign(m[it], own).length), dif = INTENTS.filter(it => JSON.stringify(m[it]) !== JSON.stringify(m1[it]));
    leaked += leaks.length; diff += dif.length;
    console.log('    撤修后 ' + nm + ' 见别家记号的工具：' + (leaks.join('、') || '无') + '；与修后不同的工具：' + (dif.join('、') || '无'));
  }
  ok(leaked > 0 || diff > 0, '撤修后集采、本部的人至少有一个工具的回答变了或见到别家记号（反证变红，别家记号 ' + leaked + ' 项，回答变化 ' + diff + ' 项）');
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d6085 有 ' + bad + ' 处不对') : '✅ d6085 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6085 异常'); process.exit(1); });
