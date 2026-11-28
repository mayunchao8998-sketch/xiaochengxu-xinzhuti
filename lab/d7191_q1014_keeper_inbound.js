'use strict';
// 注（11-13 问1018 再更正）：本份断言写于旧口径「任何库管三家都通」。新判据：空单位共用库管三本都办、注册贸易的办贸易和本部、注册集采或本部的只办本家；逐项重判见 /Volumes/尿袋/草稿/问1014/结果-1112.md，按单位判的权威矩阵在 d7195、d7196、d7198。
// -*- coding: utf-8 -*-
// d7191 · 问1014 ① 入库：同一个库管给三家入库，落库货主是否等于所选账本、三本结存是否各加各的
//   入口：手录半屏（manualIn，三选一）、旧表单（不带货主）、发货表导入（settle.shipImport）、旧寄存入库单确认（DW-RK confirmUnitIn）、核实到货（verifyOrder）
//   五种库管账号写法逐个过（见 d7190 公用）。断言按新口径：库管对三家都能入，落所选账本；不带账本的不许默认落自营。
//   反证：D7191_MUT=1 手录落库时丢掉货主（全落自营）→ 「落所选账本」「三本各加各的」必须多红
const K = require('./d7190_q1014_common');
const { S, JC, HQ, TR, FAM, NAME, PICK, SPEC, KEEPERS, SALES, PUR, ok, note, msg, r3, rid } = K;
const wantOk = (kid, ku, b) => ({ '': [1, 1, 1], '贸易分公司': [1, 0, 1], '集采分公司': [0, 1, 0], '物资贸易总部': [0, 0, 1], 'o-kg': [1, 1, 1] }[kid === 'o-kg' ? 'o-kg' : ku] || [0, 0, 0])[FAM.indexOf(b)] === 1;   // 问1018 口径（同 d7195）：共用库管三本、贸易库管贸易＋本部、集采／本部库管只本家；带寄存授权的 o-kg 单位填贸易分公司，授权明发集采、本部，三本都该通（贸易库管本无集采，授权是明确放行）
const MUT = Number(process.env.D7191_MUT || 0);
const rep = MUT === 1 ? [{ from: "if (inOwner) { data.stockOwner = inOwner; data.orgUnit = inHost || inOwner;", to: "if (inOwner) { data.orgUnit = inHost || inOwner;" }] : [];
const { call, st, boards } = K.load(rep);
let tk = 0;
const mk = (w, extra) => Object.assign({ mode: 'in', manualIn: true, truck: '晋A' + (20000 + (++tk)), party: '山西建龙实业', warehouse: '闻喜承岳库', date: '2026-09-19', source: 'field', items: [{ spec: SPEC, pieces: 2, weight: w }] }, extra || {});
const ord = id => (S.orders || []).find(o => String(o._id) === String(id));
(async () => {
  console.log('\n【d7191】问1014 ① 入库落账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  K.seedBase();
  let r;
  console.log('\n一、手录半屏（三选一）：五种库管账号 × 三家');
  const grid = {};
  for (const [kid, kn, ku] of KEEPERS) {
    for (const b of FAM) {
      const w = r3(1 + Math.random() * 0 + (FAM.indexOf(b) + 1) * 0.111);
      r = await call(kid, { action: 'addOrder', reqId: rid('in'), order: mk(w, { stockOwner: PICK[b] }) });
      const o = r && r.ok ? ord(r.data && r.data.id) : null;
      grid[kid + b] = !!(r && r.ok);
      ok(wantOk(kid, ku, b) === null ? (!(r && r.ok) || (o && String(o.stockOwner || '') === b)) : (!!(r && r.ok) === wantOk(kid, ku, b) && (!wantOk(kid, ku, b) || (o && String(o.stockOwner || '') === b))), '库管（' + kn + '）手录入' + NAME[b] + '账：' + (wantOk(kid, ku, b) ? '成功且落' + NAME[b] + '账' : '该拒或不落别家账') + '　' + (r && r.ok ? '落 ' + (o ? NAME[String(o.stockOwner || '')] : '?') : '被拒「' + msg(r) + '」'));
    }
  }
  note('手录矩阵（行＝库管写法，列＝自营／集采／本部）：' + KEEPERS.map(k => k[1] + ' ' + FAM.map(b => grid[k[0] + b] ? '通' : '拒').join('')).join('；'));

  console.log('\n二、同一个库管连着给三家同规格入库：三本结存各加各的');
  K.seedBase();
  const b0 = await boards();
  const add = { '': 3.201, [JC]: 5.402, [HQ]: 7.603 };
  for (const b of FAM) { r = await call('o-kg', { action: 'addOrder', reqId: rid('in3'), order: mk(add[b], { stockOwner: PICK[b] }) }); ok(r && r.ok === true, '库管（带授权）给' + NAME[b] + '入 ' + add[b] + ' 吨　' + msg(r)); }
  const b1 = await boards();
  for (const b of FAM) ok(r3(b1[b].inW - b0[b].inW) === add[b], NAME[b] + '账入库只加 ' + add[b] + '（实加 ' + r3(b1[b].inW - b0[b].inW) + '）');
  ok(r3(FAM.reduce((n, b) => n + b1[b].inW - b0[b].inW, 0)) === r3(add[''] + add[JC] + add[HQ]), '三本加起来＝三笔之和，没有一笔记了两本');

  console.log('\n三、旧表单（不带货主）：不许默认落某一本');
  K.seedBase();
  for (const [kid, kn] of KEEPERS) {
    const n0 = S.orders.length;
    r = await call(kid, { action: 'addOrder', reqId: rid('old'), order: mk(2.222, { manualIn: undefined }) });
    const o = r && r.ok ? ord(r.data && r.data.id) : null;
    ok(!(r && r.ok) && S.orders.length === n0, '库管（' + kn + '）旧表单不选账本入库：应拦　' + (r && r.ok ? '却成功，落' + NAME[String((o || {}).stockOwner || '')] + '账' : '拒「' + msg(r) + '」'));
  }

  console.log('\n四、发货表导入：库管经不经手');
  K.seedBase();
  for (const b of [JC, HQ]) {
    r = await st('o-kg', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: b, rows: [{ ticketNo: 'FH-K-' + K.TAG[b], date: '2026-09-18', grade: 'HRB400E', spec: SPEC, pieces: 4, weight: 9.009, truck: 'FAKE_车K' + K.TAG[b], contractNo: '', handler: '', recvAddr: '', shipTime: '' }], reqId: rid('ship') });
    note('库管导' + NAME[b] + '发货表：' + (r && r.ok ? '成功' : '被拒「' + msg(r) + '」') + '（导入归物采，库管不经手）');
    ok(!(r && r.ok) || (S.orders || []).filter(o => o.mode === 'in' && /FH-K/.test(JSON.stringify(o))).every(o => o.stockOwner === b), '库管导' + NAME[b] + '发货表：要么不经手，要么落' + NAME[b] + '账');
  }
  for (const b of [JC, HQ]) {
    r = await st(PUR[b], { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: b, rows: [{ ticketNo: 'FH-P-' + K.TAG[b], date: '2026-09-18', grade: 'HRB400E', spec: SPEC, pieces: 4, weight: 9.009, truck: 'FAKE_车P' + K.TAG[b], contractNo: '', handler: '', recvAddr: '', shipTime: '' }], reqId: rid('ship') });
    const o = (S.orders || []).find(x => x.mode === 'in' && JSON.stringify(x).indexOf('FH-P-' + K.TAG[b]) >= 0);
    note(NAME[b] + '物采导本单位发货表：' + (r && r.ok ? '成功，落' + NAME[String((o || {}).stockOwner || '')] + '账' : '被拒「' + msg(r) + '」'));
    if (o) {
      // 导入的入库单要库管核实到货：五种库管账号都应能核（同一个人）
      for (const [kid, kn, ku] of KEEPERS) {
        o.verified = false;
        const v = await call(kid, { action: 'verifyOrder', id: String(o._id), photo: 'cloud://lab/verify/' + kid + '.jpg' });
        const wv = wantOk(kid, ku, b);
        ok(wv === null ? (!(v && v.ok) || String(o.stockOwner || '') === b) : ((v && v.ok === true) === wv && String(o.stockOwner || '') === b), '库管（' + kn + '）核实' + NAME[b] + '导入的入库单：' + (wv ? '能核，货主仍是' + NAME[b] : '该拒（别家账）') + '　' + msg(v));
      }
    }
  }

  console.log('\n五、旧寄存入库单（DW-RK，线上已停新建，存量仍可确认）：库管确认落哪家');
  K.seedBase();
  for (const b of [JC, HQ]) {
    r = await call(SALES[b], { action: 'submitUnitIn', reqId: rid('dw'), unit: b, date: '2026-09-19', truck: 'FAKE_车DW' + K.TAG[b], driver: 'FAKE_司机', driverPhone: '', rows: [{ spec: SPEC, pieces: 4, weight: b === JC ? 6.006 : 8.008 }] });
    const id = r && r.data && r.data.id, job = () => (S.unit_stock_jobs || []).find(j => j._id === id) || {};
    if (!ok(r && r.ok === true && job().unit === b, NAME[b] + '业务经理提寄存入库单，单位＝' + NAME[b] + '　' + msg(r))) continue;
    r = await call(PUR[b], { action: 'checkUnitIn', reqId: rid('dw'), id, rev: job().rev });
    if (!(r && r.ok)) r = await call('FAKE_admin', { action: 'checkUnitIn', reqId: rid('dw'), id, rev: job().rev });
    ok(job().status === 'keeper_confirm', NAME[b] + '寄存入库单到待库管确认　' + msg(r));
    for (const [kid, kn, ku] of KEEPERS) { const q = await call(kid, { action: 'qUnitStockDoc', id }); const wq = wantOk(kid, ku, b); ok(wq === null ? true : !!(q && q.ok) === wq, '库管（' + kn + '）' + (wq === false ? '看不到' : '看得到') + NAME[b] + '的待确认寄存入库单　' + (q && q.ok ? '' : '「' + msg(q) + '」')); }
    const w = b === JC ? 6.006 : 8.008;
    r = await call(b === JC ? 'o-kj' : 'o-kt', { action: 'confirmUnitIn', reqId: rid('dw'), id, rev: job().rev, actualRows: [{ spec: SPEC, pieces: 4, weight: w }] });
    const bal = u => (S.unit_stock_bal || []).filter(x => x.unit === u && x.spec === SPEC).reduce((n, x) => n + Number(x.book || 0), 0);
    ok(r && r.ok === true && r3(bal(b)) === w && [JC, HQ].filter(u => u !== b).every(u => r3(bal(u)) === (u === JC && b === HQ ? 6.006 : 0)), '库管（按账：集采用集采库管、本部用贸易库管）确认后只有' + NAME[b] + '寄存账面加 ' + w + '（集采 ' + r3(bal(JC)) + '、本部 ' + r3(bal(HQ)) + '）　' + msg(r));
  }
  K.finish('d7191' + (MUT ? '（反证 M' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
