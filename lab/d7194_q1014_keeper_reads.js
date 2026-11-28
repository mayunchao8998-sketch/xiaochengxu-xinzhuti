'use strict';
// 注（11-13 问1018 再更正）：本份断言写于旧口径「任何库管三家都通」。新判据：空单位共用库管三本都办、注册贸易的办贸易和本部、注册集采或本部的只办本家；逐项重判见 /Volumes/尿袋/草稿/问1014/结果-1112.md，按单位判的权威矩阵在 d7195、d7196、d7198。
// -*- coding: utf-8 -*-
// d7194 · 问1014 ④ 库管看：三家是不是都看得到、是不是分列、有没有合成一个数、有没有带钱
//   三家各一张期初入库（40.011／40.103／40.307）＋各一张已批未导出的计划（7.001／7.013／7.127），尾数互不相同，
//   回包里出现任意两家或三家之和（80.114、80.318、80.41、120.421；14.014、14.128、14.14、21.141）就是跨账相加。
//   新口径：同一个库管三家都看得到、分开看；金额一律不给库管。现在不满足的照实记红。
//   反证：D7194_MUT=1 看板规格结存去掉账本过滤 → 「运维切账，三家各出各的数」必须红（证明分列断言咬得住）
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, FAM, NAME, TAG, SPEC, BASE_W, KEEPERS, SALES, BOSS, ok, note, msg, r3, rid } = K;
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const MUT = Number(process.env.D7194_MUT || 0);
const rep = MUT === 1 ? [{ from: ".match(_.and([SA.ownerQ(_, ownS)].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程", to: ".match(_.and([{ mode: _.exists(true) }].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程" }] : [];
const { call } = K.load(rep);
const W = { '': 7.001, [JC]: 7.013, [HQ]: 7.127 };
const KS = KEEPERS.filter(k => k[0] !== 'o-k0');   // 单位为空的库管整体被资料闸挡，放 d7195 单查
const has = (r, b) => { const s = JSON.stringify((r && r.data) === undefined ? null : r && r.data); return K.seen(r && r.data, b) || s.indexOf(String(W[b])) >= 0 || s.indexOf('FAKE_车' + TAG[b]) >= 0; };
const sums = r => K.sumsIn(r && r.data).concat(K.sumsIn(r && r.data, W));
const MONEY = /"(costPrice|costAmount|worth|saleAmount|salePrice|quotePrice|amount|amountFen|unitCost|profit)":\s*(-?\d+(\.\d+)?)/g;
const money = r => { const s = JSON.stringify((r && r.data) || null), out = []; let m; MONEY.lastIndex = 0; while ((m = MONEY.exec(s))) if (Number(m[2]) !== 0) out.push(m[1] + '=' + m[2]); return out.filter((v, i, a) => a.indexOf(v) === i); };
// 问1004-68：按注册单位判的确定矩阵（自营／集采／本部）；o-kg＝贸易分公司＋明发集采、本部授权，三本都该通
// 问1232-06（审核裁 11-21）：点名 book 切账只认本人那一档可切范围（贸易分公司四岗＝自营＋本部，集采拒），寄存授权不放大切账；o-kg 切账期望＝通拒通，其余岗位同 WANT
const WANT_SW = (kid, ku) => kid === 'o-kg' ? [true, false, true] : WANT(kid, ku);
const WANT = (kid, ku) => ({ '': [1, 1, 1], '贸易分公司': [1, 0, 1], '集采分公司': [0, 1, 0], '物资贸易总部': [0, 0, 1], 'o-kg': [1, 1, 1] }[kid === 'o-kg' ? 'o-kg' : ku] || [0, 0, 0]).map(Boolean);
const fmt = a => a.map(x => x ? '通' : '拒').join('');
const marks = b => FAM.map(x => x === b ? NAME[x][0] : '－').join('');
const got = r => FAM.map(x => has(r, x) ? NAME[x][0] : '－').join('');
(async () => {
  console.log('\n【d7194】问1014 ④ 库管看三家' + (MUT ? '（反证 M' + MUT + '）' : ''));
  K.seedBase(X => { X.cust_books = [JC, HQ].map((b, i) => ({ _id: 'cb1014' + i, ownerUnit: b, customerKey: CK('FAKE_客户' + TAG[b]), customerName: 'FAKE_客户' + TAG[b], limitFen: 0, mgrOpenid: SALES[b] })); });
  for (const b of [JC, HQ]) await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: 'FAKE_客户' + TAG[b], amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ1014' + TAG[b] });
  const pids = {};
  for (const b of FAM) { const r = await call(SALES[b], { action: 'submitPlan', reqId: rid('pl'), salesManager: '演练' + SALES[b], customerName: 'FAKE_客户' + TAG[b], projectName: 'FAKE_项目', address: '山西省运城市', stockOwner: b, payTerm: 'cash',
      trucks: [{ truckNo: 'FAKE_车' + TAG[b], driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 3, weight: W[b], quotePrice: 3300 }] }] });
    pids[b] = r && r.data && r.data.id; const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pids[b], pass: true });
    if (!(r && r.ok && r2 && r2.ok)) note('造数：' + NAME[b] + '计划 ' + msg(r) + '／' + msg(r2)); }
  const all = [];   // 收所有库管回包，末尾统一查钱
  const q = async (kid, ev) => { const r = await call(kid, ev); all.push([kid, ev.action, r]); return r; };

  console.log('\n〇、对照：运维切账看板，三家各出各的数');
  for (const b of FAM) { const r = await call('FAKE_admin', { action: 'qStock', book: b }); const row = (((r && r.data) || {}).specAgg || []).find(x => x._id === SPEC) || {};
    ok(r3(row.inW) === BASE_W[b], '运维切到' + NAME[b] + '账：入库 ' + BASE_W[b] + '（实际 ' + r3(row.inW) + '）'); }

  console.log('\n一、看板 qStock：库管能不能把三家分别看到');
  for (const [kid, kn, ku] of KS) { const seenB = [];
    for (const b of FAM) { const r = await q(kid, { action: 'qStock', book: b }); const row = (((r && r.data) || {}).specAgg || []).find(x => x._id === SPEC) || {}; if (r && r.ok && r3(row.inW) === BASE_W[b]) seenB.push(b);
      ok(sums(r).length === 0, '库管（' + kn + '）看板切' + NAME[b] + '：回包里没有跨账相加数' + (sums(r).length ? '（出现 ' + sums(r).join('、') + '）' : '')); }
    { const w = WANT_SW(kid, ku); ok(FAM.every((b, x) => (seenB.indexOf(b) >= 0) === w[x]), '库管（' + kn + '）看板按账切：该通的切得到、该拒的切不到（自营／集采／本部＝' + fmt(FAM.map(b => seenB.indexOf(b) >= 0)) + '，该 ' + fmt(w) + '）'); }
    const r0 = await q(kid, { action: 'qStock' }); ok(!!String(((r0 && r0.data) || {}).bookShown || ''), '库管（' + kn + '）看板回包标了是哪本账（bookShown「' + String(((r0 && r0.data) || {}).bookShown || '') + '」，问1004-60）'); }

  console.log('\n二、入库流水 qOrders、单据详情 qOrderDoc：按账分开取');
  for (const [kid, kn, ku] of KS) { const g = [], d = [], w = WANT(kid, ku);
    for (const b of FAM) { const r = await q(kid, { action: 'qOrders', mode: 'in', stockOwner: b }); g.push(r && r.ok && got(r) === marks(b)); const r2 = await q(kid, { action: 'qOrderDoc', id: 'iX' + TAG[b] }); d.push(!!(r2 && r2.ok)); }
    ok(g.every((x, i) => x === w[i]), '库管（' + kn + '）入库流水按货主取：三家各取各的（自营／集采／本部＝' + g.map(x => x ? '通' : '拒').join('') + '）');
    ok(d.every((x, i) => x === w[i]), '库管（' + kn + '）打开三家入库单详情（自营／集采／本部＝' + d.map(x => x ? '通' : '拒').join('') + '）'); }

  console.log('\n三、待办 qTodo：三家已批待导出的计划');
  for (const [kid, kn, ku] of KS) { const r = await q(kid, { action: 'qTodo' }); const w = WANT(kid, ku);
    ok(r && r.ok && FAM.every((b, x) => (has(r, b) || JSON.stringify(r.data).indexOf(String(pids[b])) >= 0) === w[x]), '库管（' + kn + '）待办里该看的账的单在、不该看的账的单不在（实际：' + got(r) + '，该 ' + fmt(w) + '）');
    ok(sums(r).length === 0, '库管（' + kn + '）待办吨数没有把三家加成一个数' + (sums(r).length ? '（出现 ' + sums(r).join('、') + '，同 问1004-41）' : '')); }

  console.log('\n四、待导出计划 qPlans、出库流水 qFlow');
  for (const [kid, kn, ku] of KS) { const w = WANT(kid, ku);
    const r = await q(kid, { action: 'qPlans', status: 'approved', exported: false });
    ok(r && r.ok && FAM.every((b, x) => (JSON.stringify(r.data).indexOf(String(pids[b])) >= 0) === w[x]), '库管（' + kn + '）待导出计划只有该看的账（该 ' + fmt(w) + '；实际：' + FAM.map(b => r && r.ok && JSON.stringify(r.data).indexOf(String(pids[b])) >= 0 ? NAME[b][0] : '－').join('') + '）');
    ok(sums(r).length === 0, '库管（' + kn + '）待导出计划回包没有跨账相加数' + (sums(r).length ? '（' + sums(r).join('、') + '）' : ''));
    const f = await q(kid, { action: 'qFlow', start: '2026-09-01', end: '2026-09-30' });
    ok(f && f.ok && FAM.every((b, x) => has(f, b) === w[x]), '库管（' + kn + '）流水只有该看的账的单（实际：' + got(f) + '，该 ' + fmt(w) + '）');
    ok(sums(f).length === 0, '库管（' + kn + '）流水回包没有跨账相加数' + (sums(f).length ? '（' + sums(f).join('、') + '）' : '')); }

  console.log('\n五、规格台账 qLedger');
  for (const [kid, kn, ku] of KS) { const r = await q(kid, { action: 'qLedger', start: '2026-09-01', end: '2026-09-30' });
    const row = (((r && r.data) || {}).cur || []).find(x => x._id === SPEC) || {};
    ok(sums(r).length === 0, '库管（' + kn + '）台账同规格没有把三家合成一个数（本期入库 ' + r3(row.inW) + (sums(r).length ? '；出现 ' + sums(r).join('、') + '，同 问1004-42' : '') + '）');
    const per = []; for (const b of FAM) { const rb = await q(kid, { action: 'qLedger', start: '2026-09-01', end: '2026-09-30', book: b, stockOwner: b, unit: b || TR }); const x = (((rb && rb.data) || {}).cur || []).find(y => y._id === SPEC) || {}; per.push(!!(rb && rb.ok && r3(x.inW) === BASE_W[b])); }
    const want = WANT_SW(kid, ku);   // 问1018 口径（同 d7195）；点名 book 切账按问1232-06：o-kg 通拒通
    ok(per.every((x, i) => x === want[i]), '库管（' + kn + '）台账按账取：该通的取到各自的数、该拒的拒（自营／集采／本部＝' + per.map(x => x ? '通' : '拒').join('') + '，该 ' + want.map(x => x ? '通' : '拒').join('') + '）'); }

  console.log('\n六、寄存货汇总 qOwnerStock');
  for (const [kid, kn, ku] of KS) { const r = await q(kid, { action: 'qOwnerStock' }); const ow = ((r && r.data) || {}).owners || [];
    const j = ow.find(x => x.name === JC), h = ow.find(x => x.name === HQ);
    const wj = kid === 'o-kg' ? true : ku !== TR && ku !== HQ, wh = kid === 'o-kg' ? true : ku !== JC;   // 问1018 口径：贸易库管有本部无集采、集采库管只集采、本部库管只本部
    ok(!!j === wj && !!h === wh && (!j || r3(j.inW) === BASE_W[JC]) && (!h || r3(h.inW) === BASE_W[HQ]), '库管（' + kn + '）寄存货汇总按账出行（该有 ' + (wj ? '集采 ' : '') + (wh ? '本部' : '') + '，实际 集采 ' + (j ? r3(j.inW) : '没有') + '、本部 ' + (h ? r3(h.inW) : '没有') + '）');
    ok(!ow.some(x => x.worth !== undefined), '库管（' + kn + '）寄存货汇总不带货值金额' + (ow.some(x => x.worth !== undefined) ? '（本部行 worth＝' + (ow.find(x => x.worth !== undefined) || {}).worth + ' 元）' : '')); }

  {   // 问1004-57 补行：没填单位的共用库管（o-k0）本部、集采两行靠 qOwnerStock 给库管按账补行（撤补行必红，d7263 反证依赖这一条）
    const r0 = await q('o-k0', { action: 'qOwnerStock' }); const ow0 = ((r0 && r0.data) || {}).owners || [];
    const j0 = ow0.find(x => x.name === JC), h0 = ow0.find(x => x.name === HQ);
    ok(!!j0 && !!h0 && r3(j0.inW) === BASE_W[JC] && r3(h0.inW) === BASE_W[HQ], '库管（单位为空）寄存货汇总按账出行（该有 集采 本部，实际 集采 ' + (j0 ? r3(j0.inW) : '没有') + '、本部 ' + (h0 ? r3(h0.inW) : '没有') + '）');
    ok(!ow0.some(x => x.worth !== undefined), '库管（单位为空）寄存货汇总不带货值金额');
  }

  console.log('\n七、金额：以上库管拿到的全部回包里有没有钱');
  const byAct = {};
  all.forEach(([kid, a, r]) => { const m = money(r); if (m.length) (byAct[a] = byAct[a] || []).push(K.KNAME[kid] + '：' + m.slice(0, 3).join('，')); });
  const acts = all.map(x => x[1]).filter((v, i, a) => a.indexOf(v) === i);
  acts.forEach(a => ok(!byAct[a], a + ' 给库管的回包不带金额' + (byAct[a] ? '（' + byAct[a].filter((v, i, x) => x.indexOf(v) === i).slice(0, 3).join('；') + '）' : '')));
  K.finish('d7194' + (MUT ? '（反证 M' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
