'use strict';
// -*- coding: utf-8 -*-
// d7306 · 问1004-38 戊4（指令7）：三本账并发
//   (一) 同一人同客户同内容并发提交 5 次 × 三本账 → 每本只落 1 张计划
//   (二) 提交闸（单张超在库被拒）＋ 三本账各 3 张待批计划九张同时批准：每本账批准吨数 ≤ 自家在库；一本账批满不影响另两本
//       （口径：提交不占货，领导批完才核减，故并发超卖看批准那一步）
//   反证：MUT=LOCK 去掉查重抢锁和抢锁后读双；MUT=HOLD 去掉提交时库存闸、落库后再验、批后复核
//   只记红，不改云函数、不改小程序
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, PRICE, CUSTN, ok, note, r3, rid } = D;
const LOG = console.log;   // 并发调用里 quiet 会交叉换掉 console.log，并发后要还原
const MUT = process.env.MUT || '';
const MUTS = {
  LOCK: [["if (dupLk === 'busy') return fail(dupMsg);", ""], ["if (twin) return fail(dupMsg);", ""], ["const dupRecheck = !data.extCode && !(e && e.dupOk === true);", "const dupRecheck = false;"]],
  HOLD: [["const stockMsg = await planStockBlockMsg(n.rows, null, null, stockOwner);\n    if (stockMsg) return fail(stockMsg);", "const stockMsg = false;"], ["const again = await planStockBlockMsg(n.rows, [], String(r._id), stockOwner);\n      if (again) {", "const again = await planStockBlockMsg(n.rows, [], String(r._id), stockOwner);\n      if (false) {"], ["if (have < -0.0005) { bad.push(", "if (false) { bad.push("]]
};
const rep = MUTS[MUT] ? MUTS[MUT].map(p => ({ from: p[0], to: p[1] })) : [];
const env = K.load(rep), call = env.call;
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
const extraOf = b => b ? { stockOwner: b, payTerm: 'credit', creditTerms: T1 } : {};
const msg = r => String((r && (r.msg || (r.ok ? 'ok' : ''))) || '').slice(0, 40);
const KS = ['并发', '超a', '超b', '超c', '超d'];
const CN = (b, k) => CUSTN(b) + k;
const sub = (b, k, w) => call(SALES[b], Object.assign({ action: 'submitPlan', reqId: rid('pc'), salesManager: '演练', customerName: CN(b, k), projectName: 'FAKE_项目' + TAG[b] + k, address: '山西省运城市',
  trucks: [{ truckNo: 'FAKE_车' + TAG[b] + k, driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: Math.round(w / 0.02), weight: w, quotePrice: PRICE[b] }] }] }, extraOf(b)));
const plansOf = (b, k) => (S.plans || []).filter(p => String(p.stockOwner || '') === b && p.customerName === CN(b, k) && p.status !== 'closed');
const tonsOf = ps => r3(ps.reduce((n, p) => n + (Number(p.totalWeight) || 0), 0));
(async () => {
  console.log('\n【d7306】问1004-38 戊4 并发：同人五连点／三本账同时超卖' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
  D.seedAll((X, U) => {
    X.cust_books = X.cust_books.concat([].concat.apply([], [JC, HQ].map((b, i) => KS.map((k, j) => ({ _id: 'cb7306' + i + j, ownerUnit: b, customerKey: D.CK(CN(b, k)), customerName: CN(b, k), limitFen: 1e9, mgrOpenid: SALES[b] })))));
  });
  const base = {}; for (const b of FAM) base[b] = (await env.board(b, SPEC)).left;
  // ── 一、同一人同内容五连点（0.5 吨，远小于库存）
  const W1 = 0.5;
  const rs = await Promise.all([].concat.apply([], FAM.map(b => [1, 2, 3, 4, 5].map(() => sub(b, '并发', W1)))));
  console.log = LOG;
  FAM.forEach((b, i) => {
    const mine = rs.slice(i * 5, i * 5 + 5), succ = mine.filter(x => x && x.ok === true).length;
    ok(succ === 1, NAME[b] + '·五连点：成功 ' + succ + ' 次 ＝ 1（其余 ' + mine.filter(x => !(x && x.ok)).map(msg).slice(0, 2).join('／') + '）');
    ok(plansOf(b, '并发').length === 1, NAME[b] + '·五连点：落库计划 ' + plansOf(b, '并发').length + ' 张 ＝ 1');
  });
  // ── 二、库存口径：提交不占货、领导批完才核减（09-23 用户定）。所以超卖防线在「提交时」和「批准时」两道闸，
  //    先在提交时验：单张超过自家在库 → 被拒（控制组，不并发）
  for (const b of FAM) {
    const r = await sub(b, '超d', r3(base[b] + 0.5));
    ok(!(r && r.ok), NAME[b] + '·提交闸：单张 ' + r3(base[b] + 0.5) + ' 吨 > 在库 ' + base[b] + ' 吨，提交被拒　' + msg(r));
  }
  //    再验批准时：三本账各 3 张待批计划（各占自家可用六成，不同客户），九张同时批 → 每本账批准的吨数 ≤ 自家可用
  const avail = {}, W2 = {}, pids = {};
  FAM.forEach(b => { avail[b] = r3(base[b] - W1); W2[b] = r3(Math.ceil(avail[b] * 0.6 * 1000) / 1000); pids[b] = []; });
  for (const b of FAM) for (const k of ['超a', '超b', '超c']) {
    const r = await sub(b, k, W2[b]); ok(r && r.ok === true, NAME[b] + '·' + k + '：提交待批计划 ' + W2[b] + ' 吨（单张不超，提交时不占货）　' + msg(r));
    if (r && r.data && r.data.id) pids[b].push(r.data.id);
  }
  const ap = [].concat.apply([], FAM.map(b => pids[b].map(id => ({ b, id }))));
  const r2 = await Promise.all(ap.map(x => call(BOSS[x.b], { action: 'reviewPlan', id: x.id, pass: true })));
  console.log = LOG;
  const outsOf = b => (S.orders || []).filter(o => o.mode === 'out' && o.voided !== true && pids[b].indexOf(String(o.planId || '')) >= 0);
  if (process.env.DBG) FAM.forEach(b => { console.log('DBG', NAME[b], JSON.stringify(outsOf(b).map(o => [o.code, o.status, o.voided, o.planId, o.totalWeight, (o.items||[]).map(i=>i.weight)])), JSON.stringify((S.plans||[]).filter(pl => pids[b].indexOf(String(pl._id))>=0).map(pl => [pl.status, pl.totalWeight]))); });
  FAM.forEach(b => {
    const mine = ap.map((x, i) => [x, r2[i]]).filter(z => z[0].b === b).map(z => z[1]), succ = mine.filter(x => x && x.ok === true).length;
    const outs = outsOf(b), tons = r3(outs.reduce((n, o) => n + (Number(o.totalWeight) || (o.items || []).reduce((m, it) => m + (Number(it.weight) || 0), 0)), 0));
    ok(tons <= base[b] + 1e-9, NAME[b] + '·并发批准：本账批准出库 ' + tons + ' 吨 ≤ 自家在库 ' + base[b] + ' 吨（三张各 ' + W2[b] + ' 吨，批准成功 ' + succ + ' 张：' + mine.map(msg).join('／') + '）');
    ok(outs.length <= 1, NAME[b] + '·并发批准：三张各占六成，最多批 1 张（现出库单 ' + outs.length + ' 张）');
  });
  // 互不影响：别的账的计划只落自己账、自己账的看板在库没动
  for (const b of FAM) {
    const mine = (S.plans || []).filter(p => String(p.stockOwner || '') === b && [CN(b, '并发'), CN(b, '超a'), CN(b, '超b'), CN(b, '超c'), CN(b, '超d')].indexOf(p.customerName) >= 0);
    const foreign = (S.plans || []).filter(p => String(p.stockOwner || '') !== b && [CN(b, '并发'), CN(b, '超a'), CN(b, '超b'), CN(b, '超c'), CN(b, '超d')].indexOf(p.customerName) >= 0);
    ok(foreign.length === 0, NAME[b] + '·互不影响：本账客户的计划没落到别家账（别家 ' + foreign.length + ' 张）');
    const left = (await env.board(b, SPEC)).left;
    const lo = r3(outsOf(b).reduce((n, o) => n + (Number(o.totalWeight) || 0), 0));
    note(NAME[b] + '·互不影响：本账落 ' + mine.length + ' 张计划、批中 ' + outsOf(b).length + ' 张（' + lo + ' 吨）');
    ok(left === r3(base[b] - lo), NAME[b] + '·互不影响：本账看板在库只随本账批准吨数变：' + left + ' ＝ ' + base[b] + ' − ' + lo);
  }
  K.finish('d7306' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
