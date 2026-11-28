// -*- coding: utf-8 -*-
// 演练 d8094（问1299-11／1300-07）：问AI 取数跟前端当前账走——三家同一问，只见本账的单号、规格、客户名
//   覆盖：先处理哪个规格、卖还是压、保本价、待批计划逐张盈亏（寄存账读本账计划＋本账 FIFO 层，运维点名 _lv 同）；
//   本部领导问盈亏（问1297-06 A11）与集采同开。回答里别家记号 0 次。
//   反证：①撤掉 answerCore 的账视图（ledgerEnv）→ 集采／本部的人读到自营层，必须变红；②寄存账盈亏仍整段拒答 → 必须变红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path');
const F = require('./q452_ai_fixture');
const { H, J, SPEC, reset, meOf, books, fresh, ok, as, S } = F;
const ROOT = require('./load').ROOT;
const asstOf = ai => ({ ai, a: require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports });
const OWN = { '': '自营', [J]: '集采', [H]: '本部' };
function seed() {
  reset();
  S.orders.filter(o => o.mode === 'in').forEach(o => o.items.forEach(i => { i.settled = true; i.costAmount = i.costPrice * i.weight; }));
  S.plans.forEach(p => { p.rows = [{ spec: p.items[0].spec, weight: 2, price: 3555, quotePrice: 3555, unitPrice: 3555 }]; });
}
async function ask(X, me, intent, args) {
  as(me._openid);
  try { return await X.a.answer(me, intent, args || {}, '2026-11-02', X.ai._t.envLazy(me)); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; }
}
const PERSONS = () => [['自营业务物采', meOf('pb'), ''], ['集采物采', meOf('pj'), J], ['本部物采', meOf('ph'), H],
  ['运维点名集采', Object.assign({}, meOf('a'), { _lv: J }), J], ['运维点名本部', Object.assign({}, meOf('a'), { _lv: H }), H], ['运维默认', meOf('a'), '']];
const MONEY = () => [['集采领导', meOf('bj'), J], ['本部领导（A11）', meOf('bh'), H]];
(async () => {
  console.log('══ ① 修后 ══');
  seed();
  const X = asstOf(fresh('cloudfunctions/ai/index.js'));
  for (const [nm, me, ow] of PERSONS()) {
    const spec = SPEC[ow];
    for (const [intent, args] of [['priority', {}], ['sellHold', { spec, tons: 2 }], ['breakeven', { spec }]]) {
      const r = await ask(X, me, intent, args);
      const bs = books(r);
      ok(bs.length >= 1 && bs.every(b => b === OWN[ow]), nm + ' · ' + intent + '：只见' + OWN[ow] + '账记号（实：' + bs.join('、') + '）');
    }
  }
  for (const [nm, me, ow] of PERSONS().concat(MONEY()).filter(x => x[1].role === 'admin' || x[1].role === 'boss')) {
    const r = await ask(X, me, 'approvals', { view: 'pnl' });
    const bs = books(r);
    ok(!r.refused && bs.length === 1 && bs[0] === OWN[ow] && /0\.0\d\d/.test(JSON.stringify(r.table)), nm + ' · 待批计划逐张盈亏：给本账真数、只见' + OWN[ow] + '账（实：' + bs.join('、') + '；' + String(r.text).slice(0, 30) + '）');
  }
  { const r = await ask(X, meOf('pj'), 'approvals', { view: 'pnl' });
    ok(r.refused === true && books(r).length === 0, '集采物采问盈亏：仍拒（只给领导、运维），不带数'); }
  console.log('\n══ ② 反证 ══');
  seed();
  const X1 = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/assistant.js': { replace: [{ from: '    env = ledgerEnv(me, env);', to: '' }] } }));
  { let leak = 0;
    for (const [nm, me, ow] of PERSONS().filter(x => x[2] !== '')) for (const [intent, args] of [['priority', {}], ['breakeven', { spec: SPEC[ow] }]]) { const r = await ask(X1, me, intent, args); if (!books(r).every(b => b === OWN[ow]) || books(r).length === 0) leak++; }
    ok(leak > 0, '撤掉账视图后 集采、本部、点名的人读到自营层或空（反证变红，共 ' + leak + ' 处）'); }
  seed();
  const X2 = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/planview.js': { replace: [{ from: 'if (lu && !(fg.fundSeeOk(me) || fg.consignBossOk(me))) return { refuse: REFUSE_PNL };', to: 'if (lu) return { refuse: REFUSE_PNL };' }] } }));
  { const r = await ask(X2, meOf('bj'), 'approvals', { view: 'pnl' }); ok(r.refused === true, '寄存账盈亏整段拒答 → 集采领导拿不到数（反证变红）'); }
  console.log('\n══ ③ aitrade 按账：claimsOf／source／profit／order_scan ══');
  {
    const core = fresh('cloudfunctions/ai/core.js');
    const plans = [{ _id: 'a', status: 'pending', stockOwner: '', rows: [{ spec: 'X', weight: 1 }], createTime: 1 }, { _id: 'b', status: 'pending', stockOwner: '集采分公司', rows: [{ spec: 'X', weight: 5 }], createTime: 2 }];
    ok(core.claimsOf(plans, 'X').claims.join() === '1', 'claimsOf 缺省＝自营：只算 1 吨');
    ok(core.claimsOf(plans, 'X', undefined, '集采分公司').claims.join() === '5', 'claimsOf 点名集采：只算 5 吨');
    const c1 = fresh('cloudfunctions/ai/core.js', { 'cloudfunctions/ai/core.js': { replace: [{ from: "String(p.stockOwner || '') === bk &&", to: '!p.stockOwner &&' }] } });
    ok(c1.claimsOf(plans, 'X', undefined, '集采分公司').claims.join() !== '5', '反证：去掉按账过滤 → 集采取不到自己的占用（变红）');
    const PR = fresh('cloudfunctions/aitrade/profit.js');
    const ord = (so, w) => ({ _id: so + w, mode: 'in', date: '2026-11-01', stockOwner: so, items: [{ spec: 'X', weight: w }] });
    const rows = [ord('', 1), ord('集采分公司', 7)];
    const f0 = PR.inventoryFacts({ complete: true, stable: true, rows: rows }, '2026-11-20');
    const f1 = PR.inventoryFacts({ complete: true, stable: true, rows: rows }, '2026-11-20', '集采分公司');
    const m = f => Object.keys(f).map(k => f[k].layerMilli).join();
    ok(m(f0) === '1000' && m(f1) === '7000', 'inventoryFacts：自营 1 吨、集采 7 吨，各取各账（实：' + m(f0) + '／' + m(f1) + '）');
    const OS = fresh('cloudfunctions/aitrade/order_scan.js');
    ok(typeof OS.scan === 'function', 'order_scan 可加载（planPl4 带账参数由 d2010 对 api 对拍）');
  }
  console.log('\n══ ④ 问1297-06：先款后货禁词按账判（B3）＋本部应收（B1）＋集采物采胶囊（A14）══');
  {
    const PF = fresh('cloudfunctions/ai/postfix.js');
    const q = '钱后天才到，货能不能先放';
    ok(PF.prepayRefuse(q, '山晋') !== '' && PF.prepayRefuse(q) !== '', '山晋问「钱没到先放货」：仍硬拦');
    ok(PF.prepayRefuse(q, '集采') === '' && PF.prepayRefuse(q, '本部') === '', '集采、本部：不是硬拦，可先货后款');
    ok(PF.prepayFix('可以赊销，账期30天', q, '山晋') !== '可以赊销，账期30天', '山晋稿出现「赊销」：仍被换掉（反证）');
    ok(PF.prepayFix('可以赊销，账期30天', q, '本部') === '可以赊销，账期30天', '本部稿说赊销、账期：放行');
    const GD = fresh('cloudfunctions/ai/guard.js');
    const L149 = (GD.OUT || []).find(x => x.id === 'L149');
    if (L149) {
      const t = '这笔可以赊销，记应收账款。';
      const mk = lv => ({ me: { role: 'boss', status: 'active', orgUnit: '公司领导' }, outs: [{ result: { text: 'x' } }], lvUnit: lv });
      ok(L149.fn(t, mk('')) !== t, 'L149 山晋账：「赊销、应收账款」整句删（判分不放宽）');
      ok(L149.fn(t, mk('集采分公司')) === t && L149.fn(t, mk('物资贸易总部')) === t, 'L149 集采／本部账：放行');
    } else ok(false, 'guard 取不到 L149');
    const AF = fresh('cloudfunctions/ai/arfacts.js');
    let seen = '';
    const env = { apiCall: async a => { seen = a.ownerUnit; return { result: { ok: true, data: { summary: { balanceFen: 5e6 }, rows: [] } } }; } };
    const r1 = await AF.jcReceivables(env, '', '本部');
    ok(seen === '物资贸易总部' && r1.data.arBook === '本部' && AF.isArBook([{ result: r1 }]), 'B1 本部应收：取本部台账、标记 arBook=本部');
    const r2 = await AF.jcReceivables(env, '', '集采');
    ok(seen === '集采分公司' && r2.data.arBook === '集采', 'B1 集采应收：仍取集采台账');
    const ST = fresh('cloudfunctions/ai/style.js');
    const sg = ST.suggestFor({ role: 'purchase', orgUnit: '集采分公司' }).map(x => x.label).join('|');
    const sg0 = ST.suggestFor({ role: 'purchase', orgUnit: '山晋国贸' }).map(x => x.label).join('|');
    ok(sg.length > 0 && sg === sg0, 'A14 集采物采胶囊与山晋物采同一份（实：' + sg + '）');
  }
  // ⑤ 问1297-07：应收三本账——集采、本部各自取各自的台账（缺省 book 按登录人账），山晋自营不调 api；别家的数一律不出现
  {
    console.log('\n══ ⑤ 应收三本账 ══');
    const BAL = { '集采分公司': 111000000, '物资贸易总部': 222000000 };
    const mk = calls => ({ apiCall: async a => { calls.push(a.ownerUnit); const b = BAL[a.ownerUnit] || 0; return { result: { ok: true, data: { summary: { balanceFen: b, overdueFen: 0, owingCustomers: 1 }, rows: [{ customerKey: 'k', customerName: 'FAKE客户', balanceFen: b, overdueFen: 0, maxOverdueDays: 0, termsText: '账期 30 天' }] } } }; }, orders: async () => [] });
    const run = async (A, me, args) => { as(me._openid); const calls = []; const r = await A.answer(me, 'receivables', args || {}, '2026-11-02', mk(calls)); return { r, calls }; };
    const chk = async (tag, A, expectOk) => {
      const j = await run(A, meOf('bj')), h = await run(A, meOf('bh')), o = await run(A, Object.assign({}, meOf('a'), { _lv: H })), b = await run(A, meOf('bm'));
      const good = j.calls.join() === '集采分公司' && /111\.000/.test(j.r.text) && !/222\.000/.test(j.r.text)
        && h.calls.join() === '物资贸易总部' && /222\.000/.test(h.r.text) && !/111\.000/.test(h.r.text)
        && o.calls.join() === '物资贸易总部' && b.calls.length === 0 && !/111\.000|222\.000/.test(b.r.text);
      if (!good) console.log('   诊断', JSON.stringify({ j: [j.calls, j.r.text], h: [h.calls, h.r.text], o: [o.calls, o.r.text], b: [b.calls, b.r.text] }));
      return good;
    };
    seed();
    const A1 = asstOf(fresh('cloudfunctions/ai/index.js')).a;
    ok(await chk('修后', A1), 'C1 应收：集采领导只取集采账、本部领导只取本部账、运维点名本部取本部账、山晋自营不调 api，别家数 0（缺省 book 也按本账）');
    seed();
    const A2 = asstOf(fresh('cloudfunctions/ai/index.js', { 'cloudfunctions/ai/assistant.js': { replace: [{ from: "|| (({ '集采分公司': '集采', '物资贸易总部': '本部' })[String(data.ledgerUnit(me) || '')] || '')", to: "" }] } })).a;
    ok(!(await chk('反证', A2)), 'C1 反证：撤掉缺省按本账 → 集采／本部领导不带 book 就读不到本账（变红）');
  }
  const bad = F.fails();
  console.log('\n' + (bad ? ('❌ d8094 有 ' + bad + ' 处不对') : '✅ d8094 全过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); console.log('❌ d8094 异常'); process.exit(1); });
