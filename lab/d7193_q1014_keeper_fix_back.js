'use strict';
// 注（11-13 问1018 再更正）：本份断言写于旧口径「任何库管三家都通」。新判据：空单位共用库管三本都办、注册贸易的办贸易和本部、注册集采或本部的只办本家；逐项重判见 /Volumes/尿袋/草稿/问1014/结果-1112.md，按单位判的权威矩阵在 d7195、d7196、d7198。
// -*- coding: utf-8 -*-
// d7193 · 问1014 ③ 纠错、作废、恢复、改数、闻喜库重填、寄存纠错：是不是回到原账本
//   三家各有一张期初入库（40.xxx）和一张待处理入库（3.3／4.4／5.5 吨）。库管发起、运维代批（批的人不是本演练要查的）。
//   每一步之后看三本看板：只有原单那一本变，另两本逐字不变；单子的货主不变。
//   反证：D7193_MUT=1 看板规格结存去掉账本过滤 → 「只有原账本变」必须红
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, FAM, NAME, TAG, SPEC, BASE_W, KEEPERS, SALES, BOSS, PUR, ok, note, msg, r3, rid } = K;
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const MUT = Number(process.env.D7193_MUT || 0);
const rep = MUT === 1 ? [{ from: ".match(_.and([SA.ownerQ(_, ownS)].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程", to: ".match(_.and([{ mode: _.exists(true) }].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程" }] : [];
const { call, boards } = K.load(rep);
const W2 = { '': 3.3, [JC]: 4.4, [HQ]: 5.5 };
const ord = id => (S.orders || []).find(o => String(o._id) === String(id));
function seedAll() {
  K.seedBase(X => { FAM.forEach(b => X.orders.push(Object.assign({ _id: 'iY' + TAG[b], code: 'RKY' + TAG[b], mode: 'in', date: '2026-09-15', createTime: new Date('2026-09-15T08:00:00+08:00'), orgUnit: b || TR, verified: true, settleStatus: 'none', truck: 'FAKE_二批' + TAG[b], rev: 1,
      items: [{ spec: SPEC, grade: 'HRB400E', weight: W2[b], pieces: 2 }], totalWeight: W2[b], logs: [] }, b ? { stockOwner: b } : {})));
    X.cust_books = [JC, HQ].map((b, i) => ({ _id: 'cb1014' + i, ownerUnit: b, customerKey: CK('FAKE_客户' + TAG[b]), customerName: 'FAKE_客户' + TAG[b], limitFen: 0, mgrOpenid: SALES[b] })); });
}
async function onlyMoved(step, b, before, dIn, dOut) {
  const now = await boards();
  ok(r3(now[b].inW - before[b].inW) === r3(dIn || 0) && r3(now[b].outW - before[b].outW) === r3(dOut || 0), step + '：' + NAME[b] + '账 入 ' + (dIn || 0) + '、出 ' + (dOut || 0) + '（实际 入 ' + r3(now[b].inW - before[b].inW) + '、出 ' + r3(now[b].outW - before[b].outW) + '）');
  ok(FAM.filter(x => x !== b).every(x => now[x].raw === before[x].raw), step + '：另两本看板结存逐字不变');
  return now;
}
// 问1018 库管按账本放行矩阵（列＝自营／集采／本部，2026-11 现状：填集采只管集采、填本部只管本部、填贸易管自营和本部、授权者全通）
const PERM18 = { 'o-k0': { [FAM[0]]: true, [FAM[1]]: true, [FAM[2]]: true }, 'o-kt': { [FAM[0]]: true, [FAM[1]]: false, [FAM[2]]: true }, 'o-kh': { [FAM[0]]: false, [FAM[1]]: false, [FAM[2]]: true }, 'o-kj': { [FAM[0]]: false, [FAM[1]]: true, [FAM[2]]: false }, 'o-kg': { [FAM[0]]: true, [FAM[1]]: true, [FAM[2]]: true } };
const KOF = { [FAM[0]]: 'o-kt', [FAM[1]]: 'o-kj', [FAM[2]]: 'o-kh' };
(async () => {
  console.log('\n【d7193】问1014 ③ 纠错回原账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  console.log('\n一、库管能不能对三家的入库单发起作废（五种账号写法）');
  seedAll();
  const grid = {};
  for (const [kid, kn] of KEEPERS) for (const b of FAM) {
    const n0 = (S.requests || []).length;
    const r = await call(kid, { action: 'applyRequest', orderId: 'iY' + TAG[b], type: 'void', reason: '演练：到货录错' });
    grid[kid + b] = !!(r && r.ok);
    const want = PERM18[kid][b] === true;
    ok(!!(r && r.ok) === want, '库管（' + kn + '）对' + NAME[b] + '入库单提作废申请　按问1018应' + (want ? '放行' : '拒绝') + '　' + (r && r.ok ? '成功' : '被拒「' + msg(r) + '」'));
    S.requests = (S.requests || []).slice(0, n0); const o = ord('iY' + TAG[b]); if (o) { delete o.pendingReq; delete o.reqPending; delete o.hasPending; }
  }
  note('作废申请矩阵（列＝自营／集采／本部）：' + KEEPERS.map(k => k[1] + ' ' + FAM.map(b => grid[k[0] + b] ? '通' : '拒').join('')).join('；'));

  console.log('\n二、作废 → 恢复：回原账');
  for (const b of FAM) {
    seedAll();
    let bd = await boards();
    let r = await call(KOF[b], { action: 'applyRequest', orderId: 'iY' + TAG[b], type: 'void', reason: '演练：到货录错' });
    let r2 = r && r.ok ? await call('FAKE_admin', { action: 'reviewRequest', id: r.data.id, pass: true }) : null;
    ok(r && r.ok && r2 && r2.ok && ord('iY' + TAG[b]).voided === true && String(ord('iY' + TAG[b]).stockOwner || '') === b, NAME[b] + '：库管提作废、运维批，单已作废、货主仍是' + NAME[b] + '　' + msg(r) + '／' + msg(r2));
    bd = await onlyMoved(NAME[b] + '作废后', b, bd, -W2[b], 0);
    r = await call(KOF[b], { action: 'applyRequest', orderId: 'iY' + TAG[b], type: 'unvoid', reason: '演练：不该作废' });
    r2 = r && r.ok ? await call('FAKE_admin', { action: 'reviewRequest', id: r.data.id, pass: true }) : null;
    ok(r && r.ok && r2 && r2.ok && ord('iY' + TAG[b]).voided !== true && String(ord('iY' + TAG[b]).stockOwner || '') === b, NAME[b] + '：恢复后货主仍是' + NAME[b] + '　' + msg(r) + '／' + msg(r2));
    await onlyMoved(NAME[b] + '恢复后', b, bd, W2[b], 0);
  }

  console.log('\n三、改数（改吨数）：回原账');
  for (const b of FAM) {
    seedAll();
    const bd = await boards();
    const r = await call(KOF[b], { action: 'applyRequest', orderId: 'iY' + TAG[b], type: 'edit', reason: '演练：复磅少了', changes: { items: [{ spec: SPEC, grade: 'HRB400E', weight: r3(W2[b] - 1.111), pieces: 2 }] } });
    const r2 = r && r.ok ? await call('FAKE_admin', { action: 'reviewRequest', id: r.data.id, pass: true }) : null;
    ok(r && r.ok && r2 && r2.ok && String(ord('iY' + TAG[b]).stockOwner || '') === b && r3(ord('iY' + TAG[b]).totalWeight) === r3(W2[b] - 1.111), NAME[b] + '：库管提改吨数、运维批，货主仍是' + NAME[b] + '、吨数改成 ' + r3(W2[b] - 1.111) + '　' + msg(r) + '／' + msg(r2));
    await onlyMoved(NAME[b] + '改数后', b, bd, -1.111, 0);
  }

  console.log('\n四、闻喜库重填数量（出库改数）：以闻喜库后填的数为准，只动本账');
  for (const b of [JC, HQ]) {
    seedAll();
    await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: 'FAKE_客户' + TAG[b], amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ1014' + TAG[b] });
    let r = await call(SALES[b], { action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: 'FAKE_客户' + TAG[b], projectName: 'FAKE_项目', address: '山西省运城市', stockOwner: b, payTerm: 'cash',
      trucks: [{ truckNo: 'FAKE_车' + TAG[b], driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 5, weight: 10, quotePrice: 3300 }] }] });
    const pid = r && r.data && r.data.id; await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true });
    const o = (S.orders || []).find(x => x.mode === 'out' && String(x.planId) === String(pid));
    if (!ok(!!o, NAME[b] + '：出库单已出')) continue;
    o.exported = true;
    const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg'];
    const fill = pcs => call('o-wx', { action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b' + pcs), stamp: f('s' + pcs), head: f('h' + pcs), tail: f('t' + pcs), pieces: [{ spec: SPEC, pieces: pcs }] });
    const bd0 = await boards();
    r = await fill(4); await call('o-kt', { action: 'keeperConfirmBill', id: String(o._id) });
    let bd = await onlyMoved(NAME[b] + '闻喜库填 4 件、库管确认后', b, bd0, 0, 8);
    r = await fill(3);
    const rk = await call('o-kt', { action: 'keeperConfirmBill', id: String(o._id) });
    note(NAME[b] + '：闻喜库重填 3 件 ' + (r && r.ok ? '成功' : '被拒「' + msg(r) + '」') + '；库管再确认 ' + (rk && rk.ok ? '成功' : '「' + msg(rk) + '」'));
    if (r && r.ok) await onlyMoved(NAME[b] + '闻喜库重填 3 件后', b, bd0, 0, 6);
    else { const now = await boards(); ok(now[b].raw === bd[b].raw && FAM.filter(x => x !== b).every(x => now[x].raw === bd[x].raw), NAME[b] + '：重填被拒，三本账都没动'); }
    ok(String(o.stockOwner || '') === b, NAME[b] + '：出库单货主始终是' + NAME[b]);
  }

  console.log('\n五、旧寄存账纠错（qUnitStockFixes／proposeUnitFix）：按单位落、按单位看');
  seedAll();
  const ids = {};
  for (const b of [JC, HQ]) {
    let r = await call(SALES[b], { action: 'submitUnitIn', reqId: rid('dw'), unit: b, date: '2026-09-19', truck: 'FAKE_车DW' + TAG[b], driver: 'FAKE_司机', driverPhone: '', rows: [{ spec: SPEC, pieces: 4, weight: b === JC ? 6.006 : 8.008 }] });
    const id = r && r.data && r.data.id, job = () => (S.unit_stock_jobs || []).find(j => j._id === id) || {};
    r = await call(PUR[b], { action: 'checkUnitIn', reqId: rid('dw'), id, rev: job().rev });
    r = await call(b === JC ? 'o-kj' : 'o-kt', { action: 'confirmUnitIn', reqId: rid('dw'), id, rev: job().rev, actualRows: [{ spec: SPEC, pieces: 4, weight: b === JC ? 6.006 : 8.008 }] });
    const doc = await call(b === JC ? 'o-kj' : 'o-kt', { action: 'qUnitStockDoc', id }); const ref = (((doc && doc.data) || {}).fixRefs || [])[0];
    r = ref ? await call(b === JC ? 'o-kj' : 'o-kt', { action: 'proposeUnitFix', reqId: rid('fx'), type: 'fix', refId: ref.refId, after: { pieces: 3, weight: b === JC ? 5.006 : 7.008 }, reason: 'FAKE_复磅' + TAG[b] }) : { ok: false, msg: '没有可更正的行' };
    const fx = (S.unit_stock_fixes || []).find(x => x._id === (r && r.data && r.data.id)) || (S.unit_stock_fixes || []).slice(-1)[0] || {};
    ids[b] = fx._id;
    ok(r && r.ok === true && fx.unit === b, '库管对' + NAME[b] + '寄存入库提更正，落' + NAME[b] + '　' + msg(r));
  }
  for (const b of [JC, HQ]) {
    const q = await call(b === JC ? 'o-kj' : 'o-kt', { action: 'qUnitStockFixes', unit: b }); const s = JSON.stringify((q && q.data) || null), other = b === JC ? HQ : JC;
    ok(q && q.ok && s.indexOf('FAKE_复磅' + TAG[b]) >= 0 && s.indexOf('FAKE_复磅' + TAG[other]) < 0, '库管按「' + NAME[b] + '」看寄存更正：只出' + NAME[b] + '的，不混' + NAME[other] + '的（同 问1004-47）');
  }
  K.finish('d7193' + (MUT ? '（反证 M' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
