'use strict';
// -*- coding: utf-8 -*-
// d7302 · 问1004-38 指令3 戊1 应收：集采、本部「预付（cash）」「赊销（credit）」各一单；自营同路径无付款方式、无应收
//   赊销：出库（库管确认）记应收，只在本账，金额＝闻喜库实发吨×单价；预付：不记应收（扣客户资金）；
//   另两家业务经理／领导、贸易分公司领导、空单位老领导查应收：看不到（为空或拒）；自营计划不存付款方式、应收 0。
//   闻喜库填数＝直接调 uploadWenxiBill（0.02 吨一件的件重换算）。只记红不修。
//   反证 MUT_AR=1：应收分录和查询不带账本（ownerUnit 过滤撤掉）→「另两家看到应收」必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, KEEPER_OWN, ACC, CUSTN, PRICE, NT, probe, ok, note, r3, rid } = D;
const MUT_AR = process.env.MUT_AR === '1';
const rep = [];
// 反证：把 arbook 的应收列表查询里的账本条件撤掉（app 层 where = {}），经 require 缓存让 api 拿到改过的 arbook
if (MUT_AR) { const path = require('path'), Module = require('module'); const ABS = path.join(K.L.ROOT, 'cloudfunctions/api/arbook.js');
  const mod = K.L.load('cloudfunctions/api/arbook.js', { replace: [{ from: 'const where = { ownerUnit: sc.unit };', to: 'const where = {};' }] });
  const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = mod; mm.loaded = true; require.cache[ABS] = mm; }
const env = K.load(rep), call = env.call;
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
const CN = (b, k) => CUSTN(b) + k;                // k：'预'＝预付客户，'赊'＝赊销客户
const planOf = id => (S.plans || []).find(p => String(p._id) === String(id));
const outOf = id => (S.orders || []).find(o => o.mode === 'out' && !o.voided && String(o.planId || '') === String(id));
const sub = (b, cust, tons, extra) => call(SALES[b], Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: cust, projectName: 'FAKE_项目' + TAG[b] + cust.slice(-1), address: '山西省运城市',
  trucks: [{ truckNo: 'FAKE_车' + TAG[b] + cust.slice(-1), driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 250, weight: tons, quotePrice: PRICE[b] }] }] }, extra || {}));
const wxFill = (o, w) => { const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg']; return call('o-wx', { action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b'), stamp: f('s'), head: f('h'), tail: f('t'), pieces: [{ spec: SPEC, pieces: Math.round(w / 0.02) }] }); };
const FILL = { '': { 预: 4.900, 赊: 4.880 }, [JC]: { 预: 4.920, 赊: 4.960 }, [HQ]: { 预: 4.900, 赊: 4.940 } };
const fen = (w, p) => Math.round(w * p * 100);
async function runOne(b, k, term) {
  const cust = CN(b, k), w = FILL[b][k];
  if (k === '预' && b) await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: cust, amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ7302' + TAG[b] + k });
  const ex = b ? (term === 'credit' ? { stockOwner: b, payTerm: 'credit', creditTerms: T1 } : { stockOwner: b, payTerm: 'cash' }) : { payTerm: term || undefined, creditTerms: term ? T1 : undefined };
  const r = await sub(b, cust, 5.000, ex); const pid = r && r.data && r.data.id;
  ok(r && r.ok === true && !!pid, NAME[b] + '·' + cust.slice(-1) + '：提交 5.000 吨计划　' + String((r && r.msg) || 'ok').slice(0, 50));
  const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true }); const o = outOf(pid);
  ok(r2 && r2.ok === true && !!o, NAME[b] + '·' + cust.slice(-1) + '：领导批准　' + String((r2 && r2.msg) || 'ok').slice(0, 50));
  if (o) { const x = await call(KEEPER_OWN[b], { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }); if (!(x && x.ok)) o.exported = true; }
  const rf = o ? await wxFill(o, w) : null;
  ok(rf && rf.ok === true, NAME[b] + '·' + cust.slice(-1) + '：闻喜库填 ' + w + '　' + String((rf && rf.msg) || 'ok').slice(0, 50));
  const rc = o ? await call(KEEPER_OWN[b], { action: 'keeperConfirmBill', id: String(o._id) }) : null;
  ok(rc && rc.ok === true, NAME[b] + '·' + cust.slice(-1) + '：库管确认出库（记账钩子）　' + String((rc && rc.msg) || 'ok').slice(0, 50));
  return { pid, o, plan: planOf(pid) };
}
const entsOf = (b, ck) => (S.ar_entries || []).filter(e => (b === undefined || e.ownerUnit === b) && (!ck || e.customerKey === ck));
const sumFen = es => es.reduce((n, e) => n + (Number(e.amountFen) || 0), 0);
(async () => {
  console.log('\n【d7302】问1004-38 戊1 应收：预付／赊销' + (MUT_AR ? '（反证 MUT_AR=1）' : ''));
  D.seedAll(X => { X.cust_books = X.cust_books.concat([JC, HQ].map((b, i) => ({ _id: 'cb7302' + i, ownerUnit: b, customerKey: D.CK(CN(b, '赊')), customerName: CN(b, '赊'), limitFen: 1e9, mgrOpenid: SALES[b] })), [JC, HQ].map((b, i) => ({ _id: 'cb7302b' + i, ownerUnit: b, customerKey: D.CK(CN(b, '预')), customerName: CN(b, '预'), limitFen: 0, mgrOpenid: SALES[b] }))); });
  const done = {};
  for (const b of [JC, HQ]) for (const [k, term] of [['预', 'cash'], ['赊', 'credit']]) { console.log('\n' + NAME[b] + '·' + (k === '预' ? '预付' : '赊销')); done[b + k] = await runOne(b, k, term); }
  console.log('\n自营（无付款方式）'); done['S赊'] = await runOne('', '赊', '');
  // 断言：应收分录
  console.log('\n应收分录');
  for (const b of [JC, HQ]) {
    const ckS = D.CK(CN(b, '赊')), ckP = D.CK(CN(b, '预'));
    const ship = entsOf(b, ckS).filter(e => e.kind === 'ship'), want = fen(FILL[b]['赊'], PRICE[b]);
    ok(r3(sumFen(ship)) === want, NAME[b] + ' 赊销：应收＝闻喜数 ' + FILL[b]['赊'] + '×' + PRICE[b] + ' ＝ ' + want + ' 分（实得 ' + sumFen(ship) + '）');
    ok(entsOf(undefined, ckS).every(e => e.ownerUnit === b), NAME[b] + ' 赊销：应收分录全部落本账 ownerUnit=' + b);
    ok(entsOf(b, ckP).filter(e => e.kind === 'ship' || e.kind === 'adjust').length === 0, NAME[b] + ' 预付：不记应收（kind=ship／adjust 为 0 条）');
    ok(sumFen(entsOf(b, ckP).filter(e => e.kind === 'fund')) === fen(FILL[b]['预'], PRICE[b]), NAME[b] + ' 预付：只扣客户资金 ' + fen(FILL[b]['预'], PRICE[b]) + ' 分');
  }
  const own = done['S赊'].plan || {};
  ok(own.payTerm === undefined && own.creditTerms === undefined, '自营：计划无付款方式字段（实得 ' + own.payTerm + '）');
  ok(entsOf(undefined).filter(e => !e.ownerUnit || e.ownerUnit === TR || e.ownerUnit === '').length === 0, '自营：应收分录 0 条');
  // 查询侧：谁能看到谁的应收
  console.log('\n应收查询（反查）');
  const rowsOf = r => (r && r.ok && r.data && (r.data.rows || r.data.list)) || [];
  for (const b of [JC, HQ]) {
    const ckS = D.CK(CN(b, '赊')), want = fen(FILL[b]['赊'], PRICE[b]);
    const mine = await call(BOSS[b], { action: 'qArList', ownerUnit: b });
    const row = rowsOf(mine).find(x => x.customerKey === ckS);
    ok(!!row, NAME[b] + '：本单位领导查到赊销客户应收行　' + (mine && mine.ok ? '共 ' + rowsOf(mine).length + ' 行' : '被拒「' + String(mine && mine.msg).slice(0, 30) + '」'));
    ok(rowsOf(mine).every(x => [D.CK(CN(b, '预')), ckS].indexOf(x.customerKey) >= 0), NAME[b] + '：本单位领导的应收列表只含本账客户（共 ' + rowsOf(mine).length + ' 行：' + rowsOf(mine).map(x => x.customerKey).join('、') + '）');
    ok(!row || row.balanceFen === want, NAME[b] + '：应收行余额＝' + want + ' 分（实得 ' + (row && row.balanceFen) + '）');
    if (row) note(NAME[b] + ' 应收行字段：' + Object.keys(row).join('、') + '；金额字段 ' + JSON.stringify(['balanceFen', 'owedFen', 'amountFen', 'arFen'].map(f => row[f]).filter(v => v !== undefined)));
    const viewers = [[SALES[b === JC ? HQ : JC], '另一家业务经理'], [BOSS[b === JC ? HQ : JC], '另一家领导'], [SALES[''], '自营业务经理'], [ACC.tradeBoss, '贸易分公司领导'], [ACC.oldBoss, '空单位老领导']];
    for (const [uid, lab] of viewers) {
      if (b === HQ && uid === ACC.tradeBoss) continue;   // 问1025：贸易两账——贸易分公司领导可只读本部应收（随可见范围）；集采仍必须不可见

      const rs = [await call(uid, { action: 'qArList', ownerUnit: b }), await call(uid, { action: 'qArList' }), await call(uid, { action: 'qArStatement', ownerUnit: b, customerKey: ckS, month: '2026-09' })];
      const leak = rs.filter(r => JSON.stringify(r === undefined ? null : r).indexOf(CN(b, '赊')) >= 0 || JSON.stringify(r === undefined ? null : r).indexOf(ckS) >= 0 || (r && r.ok && JSON.stringify(r).indexOf(String(want)) >= 0));
      ok(leak.length === 0, NAME[b] + ' 赊销应收：' + lab + ' 查应收为空或被拒（命中 ' + leak.length + ' 处）');
    }
  }
  // 自营：贸易分公司领导查应收（自营无应收）
  const t = await call(ACC.tradeBoss, { action: 'qArList' });
  ok(!t.ok || rowsOf(t).length === 0, '自营：贸易分公司领导查应收为空或不可用（' + (t.ok ? rowsOf(t).length + ' 行' : '拒「' + String(t.msg).slice(0, 24) + '」') + '）');
  // 反查器（非库管视角）
  for (const b of [JC, HQ]) { const o = done[b + '赊'].o; const pr = await probe(env, b, { codes: [o && o.code].filter(Boolean), names: [CN(b, '赊')], nums: [String(FILL[b]['赊'])], docId: o && o._id }); const lk = pr.leaks.filter(x => !/库管/.test(x.who) && !(b === HQ && /贸易分公司领导|另家领导（自营）/.test(x.who))); ok(lk.length === 0, NAME[b] + ' 赊销单反查器（非库管视角）零命中' + (lk.length ? '　' + JSON.stringify(lk.slice(0, 3)) : '')); }
  K.finish('d7302' + (MUT_AR ? '（反证 MUT_AR=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
