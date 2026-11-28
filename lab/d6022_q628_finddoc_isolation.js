// -*- coding: utf-8 -*-
// d6022 · 问628 找单的隔离：只在本人看得到的单里找。
//   ① 同单位另一位业务经理的单（丙家）、别家账的单（本部丁家、集采戊家、各自的 CKZZH／CKZZJ／PLZZH／PLZZJ）：任何查法（含「客户=家」这种宽查、尾号、最近、最接近、单号对不上的最接近）都不出现；
//   ② 三家各自一本账：本部的人只见本部，集采的人只见集采，互不可见；③ 候选和「差异」列也不带别人的客户名；
//   反证：m1 撤「按人过滤＋按人取数」→ 业务经理见到同事的丙家单；m2 找单直接取全账 → 本部的人见到别家账。
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q628_fixture'), { ok } = Q;
const A = 'cloudfunctions/ai/assistant.js';
const FOREIGN = {   // 谁不该见到什么（记号：单号或客户名）
  sb: ['CK-202610-031', '丙家', 'CK-202610-041', '丁家', 'CK-202610-051', '戊家', 'ZZH', 'ZZJ'],
  sh: ['CK-202610-031', '丙家', 'CK-202610-011', '甲家', '乙家', 'CK-202610-051', '戊家', 'ZZS', 'ZZJ'],
  sj: ['CK-202610-031', '丙家', 'CK-202610-011', '甲家', '乙家', 'CK-202610-041', '丁家', 'ZZS', 'ZZH'],
  bh: ['CK-202610-031', '丙家', 'CK-202610-011', '甲家', '乙家', 'CK-202610-051', '戊家', 'ZZS', 'ZZJ'],
  bj: ['CK-202610-031', '丙家', 'CK-202610-011', '甲家', '乙家', 'CK-202610-041', '丁家', 'ZZS', 'ZZH'],
  bm: ['CK-202610-041', '丁家', 'CK-202610-051', '戊家', 'ZZH', 'ZZJ']
};
const QUERIES = [{ party: '家' }, { party: '商贸' }, { tail: '1' }, { order: 'latest' }, { order: 'earliest' }, { mine: true, order: 'latest' }, { party: '丙家' }, { party: '丁家' }, { party: '戊家' }, { party: '甲家', weight: 999 }, { spec: '32' }, { spec: '28' }, { spec: '20' }, { weight: 15 }, { weight: 9 }];
async function sweep(mods) {
  Q.seed();
  const run = Q.runner(mods);
  for (const id of Object.keys(FOREIGN)) {
    const me = Q.meOf(id), seen = [];
    for (const a of QUERIES) { const s = JSON.stringify(await run(me, a)); FOREIGN[id].forEach(t => { if (s.indexOf(t) >= 0 && seen.indexOf(t) < 0) seen.push(t); }); }
    // 单号整号对不上时的「最接近」候选也不许把别人的单带出来
    for (const no of ['CK-202610-032', 'CK-202610-042', 'CK-202610-052', 'CK-202610-012']) { const s = JSON.stringify(await run(me, { docNo: no }, 'docStatus')); FOREIGN[id].forEach(t => { if (s.indexOf(t) >= 0 && seen.indexOf(t) < 0) seen.push(t); }); }
    ok(!seen.length, id + ' 的找单结果里没有别人账的记号' + (seen.length ? '，越界：' + seen.join('、') : ''));
  }
  // 正向：各人确实找得到自己账的单（防止「全拦」假绿）
  const own = { sb: 'CK-202610-011', sh: 'CK-202610-041', sj: 'CK-202610-051', bh: 'CK-202610-041', bj: 'CK-202610-051', bm: 'CK-202610-031' };
  for (const id of Object.keys(own)) { const r = await run(Q.meOf(id), { tail: own[id].slice(-6) }); ok(JSON.stringify(r).indexOf(own[id]) >= 0, id + ' 找得到自己账的 ' + own[id]); }
}
(async () => {
  await sweep();
  console.log('\n══ 撤修反证 ══');
  const O = "if (!o || o.voided || !o.code || !(all || own(me, o))) return;", P = "if (!(all || mine)) return;";
  await Q.proof('m1 找单不按人过滤、不按人取数（同事的丙家单露出）', () => sweep({ [A]: { replace: [{ from: O, to: 'if (!o || o.voided || !o.code) return;' }, { from: P, to: '' }, { from: '    const docs = await docsForFind(me, os, pls), a = args || {};', to: '    const docs = await docsForFind(me, await env.orders(), await env.plans()), a = args || {};' }] } }));
  await Q.proof('m2 找单取全账（别家账露出）', () => sweep({ [A]: { replace: [{ from: O, to: 'if (!o || o.voided || !o.code) return;' }, { from: P, to: '' }, { from: '    const docs = await docsForFind(me, os, pls), a = args || {};', to: '    const docs = await docsForFind(me, (await env.ordersAll()).concat([]), await env.plans()), a = args || {};' }] } }));
  const bad = Q.fails();
  console.log(bad ? '\n❌ d6022 有 ' + bad + ' 处不对' : '\n✅ d6022 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d6022 异常'); process.exit(1); });
