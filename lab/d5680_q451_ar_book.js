'use strict';
// -*- coding: utf-8 -*-
// d5680 · 问451（11-03）集采、本部的应收台账：数据结构与接口（界面等用户看过预览再做）
//   ① 出库形成应收：吨数取库房填的数（items.weight）× 审批通过的单价；重复调只补差，改数写 adjust，原记录不改；自营（山晋）不进台账
//   ② 回款冲账：先冲指定项、其余按到期日从早到晚；重复提交编号不重复记；多收记预收
//   ③ 账龄四段、对账单期初＋本期发货－本期回款＝期末
//   ④ 隔离：集采只见集采、本部只见本部；业务经理只见自己的客户；库管、物采、库房、客户一概没有；调整、改账期只领导运维
//   ⑤ 钩子只挂在服务端传齐之后，pages/wxtask 一字不动；集合登记、导出镜像
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5680_q451_ar_book.js
const fs = require('fs'), path = require('path');
const C = require('./v15chain');
const { ok, call, seed, finish } = C;
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const JC = '集采分公司', BB = '物资贸易总部';
const calc = require('../cloudfunctions/api/arcalc.js');
(async () => {
  console.log('\n【d5680】应收台账（集采、本部）');
  seed(function (X) {
    // 问501（11-03）：集采出库单须挂批准快照里有付款方式的计划才记应收——夹具补两张赊销 30 天、出库日起算、免息的计划
    const CT = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 0 };
    X.plans = (X.plans || []).concat([
      { _id: 'P1', schemeCode: 'JH-J1', stockOwner: JC, status: 'approved', customerName: 'FAKE_甲建司', payTerm: 'credit', creditTerms: CT, arSnap: { payTerm: 'credit', creditTerms: CT, termsSource: 'first', planCode: 'JH-J1', customerKey: 'FAKE_甲建司', rows: [{ spec: 'Φ16×12000', weight: 20, price: 3900 }, { spec: 'Φ18×12000', weight: 5, price: 4000 }] } },
      { _id: 'P3', schemeCode: 'JH-J3', stockOwner: JC, status: 'approved', customerName: 'FAKE_乙建司', payTerm: 'credit', creditTerms: CT, arSnap: { payTerm: 'credit', creditTerms: CT, termsSource: 'first', planCode: 'JH-J3', customerKey: 'FAKE_乙建司', rows: [{ spec: 'Φ16×12000', weight: 2, price: 3900 }] } }
    ]);
    X.orders = [
      { _id: 'O1', planId: 'P1', code: 'CK-J1', mode: 'out', date: '2026-08-01', stockOwner: JC, orgUnit: JC, voided: false, party: 'FAKE_甲建司', salesOpenid: 'FAKE_JCs', items: [{ spec: 'Φ16×12000', weight: 10.5, pieces: 4, salePrice: 3900, saleAmount: 40950 }], totalWeight: 10.5, totalSale: 40950 },
      { _id: 'O2', planId: 'P1', code: 'CK-J2', mode: 'out', date: '2026-10-20', stockOwner: JC, orgUnit: JC, voided: false, party: 'FAKE_甲建司', salesOpenid: 'FAKE_JCs', items: [{ spec: 'Φ18×12000', weight: 5, pieces: 2, salePrice: 4000 }], totalWeight: 5 },
      { _id: 'O3', planId: 'P3', code: 'CK-J3', mode: 'out', date: '2026-10-21', stockOwner: JC, orgUnit: JC, voided: false, party: 'FAKE_乙建司', salesOpenid: 'FAKE_JCs2', items: [{ spec: 'Φ16×12000', weight: 2, pieces: 1, salePrice: 3900 }], totalWeight: 2 },
      { _id: 'O4', code: 'CK-B1', mode: 'out', date: '2026-10-22', stockOwner: BB, orgUnit: BB, voided: false, party: 'FAKE_丙建司', salesOpenid: 'FAKE_BBs', items: [{ spec: 'Φ16×12000', weight: 3, pieces: 1, salePrice: 3800 }], totalWeight: 3 },
      { _id: 'O5', code: 'CK-S1', mode: 'out', date: '2026-10-22', stockOwner: '', orgUnit: '贸易分公司', voided: false, party: 'FAKE_丁建司', salesOpenid: 'FAKE_sales', items: [{ spec: 'Φ16×12000', weight: 3, pieces: 1, salePrice: 3800 }], totalWeight: 3 },
      { _id: 'O6', planId: 'P1', code: 'CK-J6', mode: 'out', date: '2026-10-23', stockOwner: JC, orgUnit: JC, voided: true, party: 'FAKE_甲建司', salesOpenid: 'FAKE_JCs', items: [{ spec: 'Φ16×12000', weight: 1, salePrice: 3900 }], totalWeight: 1 }
    ];
    [['JCb', 'boss', JC], ['JCs', 'sales', JC], ['JCs2', 'sales', JC], ['JCp', 'purchase', JC], ['JCk', 'keeper', JC], ['BBb', 'boss', BB], ['BBs', 'sales', BB], ['TRb', 'boss', '贸易分公司'], ['NOb', 'boss', ''], ['YXb', 'boss', '贸易分公司', true]].forEach(function (d, i) {
      const oid = 'FAKE_' + d[0];
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2], bookAll: d[3] ? true : undefined });
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (80 + i);
    });
  });
  const db = C.stub.database();
  const AR = require('../cloudfunctions/api/arbook.js').create({ db: db, today: () => '2026-11-03', granted: (me, p) => [me.orgUnit] });
  const orders = id => db.collection('orders').doc(id).get().then(r => Array.isArray(r.data) ? r.data[0] : r.data);
  const rows = async () => (await db.collection('ar_entries').where({}).limit(1000).get()).data;

  // ① 出库形成应收
  let r = await AR.syncOrder(await orders('O1'));
  ok(r.n === 1, '① 集采出库单入账 1 条（实得 ' + r.n + '）');
  let es = await rows();
  ok(es.length === 1 && es[0].kind === 'ship' && es[0].amountFen === 4095000 && es[0].ownerUnit === JC && es[0].customerKey === 'FAKE_甲建司', '① 金额＝10.500 吨×3900＝40950.00 元（分整数 4095000），记在集采、客户甲');
  ok(es[0].dueDate === calc.addDays('2026-08-01', 30), '① 到期日＝出库日＋账期缺省 30 天');
  r = await AR.syncOrder(await orders('O1'));
  ok(r.n === 0 && (await rows()).length === 1, '① 重复调不重复记（幂等）');
  await AR.syncOrder(await orders('O2')); await AR.syncOrder(await orders('O3')); await AR.syncOrder(await orders('O4'));
  r = await AR.syncOrder(await orders('O5'));
  ok(r.skipped === true, '① 山晋自营出库单不进应收（先款后货）');
  r = await AR.syncOrder(await orders('O6'));
  ok(r.n === 0, '① 作废单不记');
  es = await rows();
  ok(es.length === 4 && es.filter(e => e.ownerUnit === BB).length === 1, '① 共 4 条：集采 3、本部 1，自营 0');
  // 库房改数：重传后吨数变 11，按差额追加 adjust，原 ship 记录不动
  const o1 = await orders('O1'); o1.items[0].weight = 11; o1.items[0].saleAmount = 0;
  const before = JSON.stringify(es.find(e => e._id.indexOf('ars_') === 0 && e.outCode === 'CK-J1'));
  r = await AR.syncOrder(o1);
  es = await rows();
  const adj = es.filter(e => e.kind === 'adjust' && e.outCode === 'CK-J1');
  ok(adj.length === 1 && adj[0].amountFen === 195000 && JSON.stringify(es.find(e => e._id.indexOf('ars_') === 0 && e.outCode === 'CK-J1')) === before, '① 库房改数 10.5→11 吨：追加调整 +1950.00 元，原记录一字不改');
  const o2 = await orders('O2'); o2.items = [];
  await AR.syncOrder(o2);
  ok((await rows()).filter(e => e.outCode === 'CK-J2').reduce((a, e) => a + e.amountFen, 0) === 0, '① 某行改成 0 吨：冲回为 0');

  // ② 冲账
  const E1 = [
    { _id: 'a', kind: 'ship', customerKey: 'k', amountFen: 100000, at: '2026-08-01T00:00:00Z', dueDate: '2026-08-31', outKey: 'x1' },
    { _id: 'b', kind: 'ship', customerKey: 'k', amountFen: 50000, at: '2026-10-01T00:00:00Z', dueDate: '2026-10-31', outKey: 'x2' },
    { _id: 'c', kind: 'pay', customerKey: 'k', amountFen: -120000, at: '2026-10-05T00:00:00Z', allocTo: [] }
  ];
  let st = calc.customerState(E1, '2026-11-03');
  ok(st.balanceFen === 30000 && st.open.length === 1 && st.open[0].key === 'x2' && st.open[0].left === 30000, '② 回款 1200 元先冲最早到期的 1000 元，再冲 200 元：余 300 元在后一笔');
  E1[2].allocTo = ['b'];
  st = calc.customerState(E1, '2026-11-03');
  ok(st.open.length === 1 && st.open[0].key === 'x1' && st.open[0].left === 30000, '② 指定冲 b：先冲 b 的 500 元，余 700 元冲 a，剩 300 元在 a');
  st = calc.customerState(E1.concat([{ _id: 'd', kind: 'pay', customerKey: 'k', amountFen: -90000, at: '2026-10-06T00:00:00Z' }]), '2026-11-03');
  ok(st.balanceFen === -60000 && st.open.length === 0 && st.prepaidFen === 60000, '② 多收 600 元记预收（余额为负，不挂旧账）');
  // ③ 账龄
  st = calc.customerState([E1[0], E1[1]], '2026-11-03');
  ok(st.bucketsFen[3] === 100000 && st.bucketsFen[1] === 50000 && st.maxOverdueDays === 64, '③ 账龄：逾期 64 天的 1000 元在 60 天以上、逾期 3 天的 500 元在 1～30 天');
  const stm = calc.statement(E1, '2026-10');
  ok(stm.openingFen === 100000 && stm.shipFen === 50000 && stm.payFen === 120000 && stm.closingFen === stm.openingFen + stm.shipFen - stm.payFen, '③ 对账单 10 月：期初 1000＋发货 500－回款 1200＝期末 300 元');

  // ④ 接口与隔离
  const ev = (a, o) => Object.assign({ action: a, ownerUnit: JC }, o || {});
  let x = await call('FAKE_JCb', ev('qArList'));
  ok(x.ok && x.data.rows.length === 2 && x.data.rows.every(r => /^FAKE_[甲乙]/.test(r.customerKey)), '④ 集采领导：集采全部客户（甲、乙），没有本部丙');
  x = await call('FAKE_JCb', ev('qArList', { ownerUnit: BB }));
  ok(!x.ok, '④ 集采领导点名看本部：拒（' + x.msg + '）');
  x = await call('FAKE_BBb', ev('qArList', { ownerUnit: JC }));
  ok(!x.ok, '④ 本部领导点名看集采：拒');
  x = await call('FAKE_BBb', ev('qArList', { ownerUnit: BB }));
  ok(x.ok && x.data.rows.length === 1 && x.data.rows[0].customerKey === 'FAKE_丙建司', '④ 本部领导：只见本部丙');
  x = await call('FAKE_JCs', ev('qArList'));
  ok(x.ok && x.data.rows.length === 1 && x.data.rows[0].customerKey === 'FAKE_甲建司', '④ 集采业务经理甲：只见自己的客户甲，看不到乙');
  x = await call('FAKE_JCs', ev('qArStatement', { customerKey: 'FAKE_乙建司', month: '2026-10' }));
  ok(!x.ok, '④ 业务经理直调别人客户的对账单：拒');
  x = await call('FAKE_JCs', ev('addArPay', { customerKey: 'FAKE_乙建司', amountFen: 100, reqId: 'REQ-ar-test-denied-01' }));
  ok(!x.ok, '④ 业务经理给别人客户记回款：拒');
  // 2026-11-15 问1081-45（二类）：问1081-39 起共用夹具 FAKE_sales 改属集采、FAKE_sales2 属物资贸易总部（问1085 只剩三家）；
  //   原「FAKE_sales 查集采应收被拒」的意图是「别家单位的业务经理被拒」→ 改用 FAKE_sales2（本部）查集采；FAKE_sales 是集采人但名下没有集采客户，只能看到零行、也读不到别人的对账单（更严）
  for (const w of ['FAKE_JCp', 'FAKE_JCk', 'FAKE_wenxi', 'FAKE_guest', 'FAKE_sales2']) {
    const a = await call(w, ev('qArList'));
    ok(!a.ok, '④ ' + w + ' 查应收：拒');
  }
  x = await call('FAKE_sales', ev('qArList'));
  ok(x.ok && x.data.rows.length === 0, '④ FAKE_sales（集采业务经理、名下无集采客户）查应收：零行');
  x = await call('FAKE_sales', ev('qArStatement', { customerKey: 'FAKE_甲建司', month: '2026-10' }));
  ok(!x.ok, '④ FAKE_sales 直调别人客户的对账单：拒');
  x = await call('FAKE_JCs', ev('adjustAr', { customerKey: 'FAKE_甲建司', amountFen: 100, reason: '核对差额', reqId: 'REQ-ar-test-adj-denied' }));
  ok(!x.ok, '④ 业务经理调整应收：拒（只领导、运维）');
  x = await call('FAKE_JCs', ev('setArTerm', { customerKey: 'FAKE_甲建司', days: 45 }));
  ok(!x.ok, '④ 业务经理改账期：拒');
  x = await call('FAKE_admin', ev('qArList'));
  ok(x.ok && x.data.rows.length === 2, '④ 运维看集采：两家客户');
  x = await call('FAKE_admin', ev('qArList', { ownerUnit: '贸易分公司' }));
  ok(!x.ok, '④ 点名山晋自营：拒（自营不进应收）');

  // 记回款（业务经理记自己客户）＋重复编号
  x = await call('FAKE_JCs', ev('addArPay', { customerKey: 'FAKE_甲建司', amountFen: 1000000, reqId: 'REQ-ar-test-pay-0001', payDate: '2026-11-01', way: '转账' }));
  ok(x.ok && x.data.duplicate === false, '④ 业务经理记自己客户回款 10000.00 元：成功' + (x.ok ? '' : '（' + x.msg + '）'));
  const bal1 = x.data.balanceFen;
  x = await call('FAKE_JCs', ev('addArPay', { customerKey: 'FAKE_甲建司', amountFen: 1000000, reqId: 'REQ-ar-test-pay-0001', payDate: '2026-11-01', way: '转账' }));
  ok(x.ok && x.again === true && (await rows()).filter(e => e.kind === 'pay').length === 1, '④ 同一提交编号再点一次：服务端认出是同一次提交，不重复记（回款流水仍 1 条）');
  x = await call('FAKE_JCb', ev('adjustAr', { customerKey: 'FAKE_甲建司', amountFen: -5000, reason: '让价', reqId: 'REQ-ar-test-adj-0002' }));
  ok(x.ok && x.data.balanceFen === bal1 - 5000, '④ 领导调整 -50.00 元：成功，追加一条，不改原记录');
  x = await call('FAKE_JCb', ev('adjustAr', { customerKey: 'FAKE_甲建司', amountFen: -5000, reason: '', reqId: 'REQ-ar-test-adj-0003' }));
  ok(!x.ok, '④ 调整不写原因：拒');
  x = await call('FAKE_JCb', ev('setArTerm', { customerKey: 'FAKE_乙建司', days: 60, creditTerms: { days: 60, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 1 } }));
  ok(!x.ok, '④ 问501：集采改付款条件档案不写原因：拒');
  x = await call('FAKE_JCb', ev('setArTerm', { customerKey: 'FAKE_乙建司', days: 60, creditTerms: { days: 60, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 1 }, reason: '客户协商延期' }));
  ok(x.ok && x.data.days === 60, '④ 领导改乙的账期为 60 天' + (x.ok ? '' : '（' + x.msg + '）'));
  x = await call('FAKE_JCb', ev('qArAging'));
  ok(x.ok && x.data.labels.length === 4, '④ 账龄接口：四段');

  // ④b 问499 复查5（高）：应收「看哪几家」只认 bookCanOf 口径——公司领导单位或服务端名单 bookAll；贸易分公司无名单的领导、没填单位的领导读写导出集采、本部应收全拒
  {
    const exFn = C.load('cloudfunctions/export/index.js', { drop: [require('./load').FORMAL_OFF].filter(Boolean) });
    const exCall = async (who, o) => { C.as(who); return exFn.main(Object.assign({ type: 'ar', kind: 'ledger', ownerUnit: JC }, o || {})); };
    const DENY = '没有权限看这家单位的应收';
    const writes = [
      ['adjustAr', { customerKey: 'FAKE_甲建司', amountFen: 100, reason: '核对差额', reqId: 'REQ-ar-q499-tr-adj' }],
      ['setArTerm', { customerKey: 'FAKE_甲建司', days: 45, creditTerms: { days: 45, startBy: 'ship', rateUnit: 'day', rate: 0, overdueRate: 1 }, reason: '越权试探' }],
      ['addArPay', { customerKey: 'FAKE_甲建司', amountFen: 100, reqId: 'REQ-ar-q499-tr-pay-01' }],
      ['confirmArStatement', { customerKey: 'FAKE_甲建司', month: '2026-10' }]
    ];
    const reads = ['qArList', 'qArTerms', 'qArOpenItems', 'qArReconcile'];
    const before = (await rows()).length;
    for (const w of ['FAKE_TRb', 'FAKE_NOb']) {
      for (const u of [JC, BB]) {
        for (const a of reads.concat(writes.map(z => z[0]))) {
          const x = await call(w, ev(a, Object.assign({ ownerUnit: u }, (writes.filter(z => z[0] === a)[0] || [0, {}])[1], { reqId: 'REQ-ar-q499-' + a + '-' + w.slice(5) + '-' + (u === JC ? 'jc' : 'bb') })));
          if (w === 'FAKE_TRb' && u === BB) {   // 问1025：贸易分公司领导可看本部账（twobooks.hqOk）；读照常给，写不被单位闸拦（后面的业务提示另算）
            // 问1081-14（审核退回项 3）：「或」式改精确——读必须 ok===true；写必须等于固定业务提示原文（没过单位闸、落在业务校验上）
            const WMSG = { adjustAr: '这个客户在本单位没有应收记录', setArTerm: '这个客户在本单位没有往来', addArPay: '这个客户在本单位没有往来', confirmArStatement: '请填客户方确认人' };
            if (reads.indexOf(a) >= 0) {
              const rx = a === 'qArOpenItems' ? await call(w, ev(a, { ownerUnit: u, customerKey: 'FAKE_甲建司' })) : x;
              ok(rx.ok === true, '④b ' + w + ' ' + a + ' 点名' + u + '：读必须成功 ok===true（问1025，实得 ok=' + rx.ok + ' ' + rx.msg + '）');
            } else {
              ok(x.ok === false && x.msg === WMSG[a], '④b ' + w + ' ' + a + ' 点名' + u + '：写等于固定业务提示「' + WMSG[a] + '」（问1025，实得 ' + x.msg + '）');
            }
            continue;
          }
          ok(!x.ok && x.msg === DENY, '④b ' + w + ' ' + a + ' 点名' + u + '：拒（' + x.msg + '）');
        }
        for (const k of ['ledger', 'statement', 'aging']) {
          const x = await exCall(w, { ownerUnit: u, kind: k, customerKey: 'FAKE_甲建司', month: '2026-10' });
          if (w === 'FAKE_TRb' && u === BB) { ok(x.ok === true, '④b ' + w + ' 导出 ' + k + ' 点名' + u + '：导出必须成功 ok===true（问1025，实得 ok=' + x.ok + ' ' + x.msg + '）'); continue; }
          ok(!x.ok && x.msg === '无权限或不存在', '④b ' + w + ' 导出 ' + k + ' 点名' + u + '：拒（' + x.msg + '）');
        }
      }
    }
    ok((await rows()).length === before && !(await db.collection('ar_terms').where({}).limit(1000).get()).data.some(t => t.setReason === '越权试探'), '④b 越权写没落任何一条（流水条数不变、账期档案无「越权试探」）');
    for (const w of ['FAKE_boss', 'FAKE_YXb']) {
      for (const u of [JC, BB]) {
        x = await call(w, ev('qArList', { ownerUnit: u }));
        ok(x.ok, '④b ' + w + ' 读' + u + '：放行（正向）');
        x = await exCall(w, { ownerUnit: u });
        ok(x.ok !== false, '④b ' + w + ' 导出' + u + '：放行（正向）' + (x.ok === false ? '（' + x.msg + '）' : ''));
      }
    }
    x = await call('FAKE_JCb', ev('qArList'));
    ok(x.ok, '④b 集采本单位领导读本单位：仍放行');
    // 反证：把 arSeeUnits 换回旧口径（isFullUnit：没填单位、贸易分公司都算公司领导）→ TRb、NOb 必越权
    {
      const OUc = require('../cloudfunctions/api/orgunits.js');
      const old = function (me) { if (me.role === 'boss') return OUc.isFullUnit(me.orgUnit) ? calc.AR_UNITS.slice() : calc.AR_UNITS.filter(function (u) { return u === me.orgUnit; }); return []; };
      const exCalc = require('../cloudfunctions/export/arcalc.js');
      const keep = [calc.arSeeUnits, exCalc.arSeeUnits];
      calc.arSeeUnits = old; exCalc.arSeeUnits = old;
      try {
        for (const w of ['FAKE_TRb', 'FAKE_NOb']) {
          x = await call(w, ev('qArList'));
          ok(x.ok === true, '④b 反证 ' + w + '：撤回 arSeeUnits 的名单口径→读集采放行（越权复现，说明上面的拒是这处修复拦的）');
          x = await exCall(w);
          ok(x.ok !== false, '④b 反证 ' + w + '：撤回→导出集采放行（越权复现）');
        }
      } finally { calc.arSeeUnits = keep[0]; exCalc.arSeeUnits = keep[1]; }
    }
  }
  // 导出镜像与集合登记、钩子位置、库房不动
  ok(rd('cloudfunctions/api/arcalc.js') === rd('cloudfunctions/export/arcalc.js'), '⑤ arcalc.js 在 api、export 两处逐字相同');
  ok(/if \(allDone\) await arSyncOrder\(id\)/.test(rd('cloudfunctions/api/index.js')), '⑤ 钩子挂在服务端库房传齐之后');
  {   // Fable 把关：改数、作废的路径也要重同步，否则应收静默漂移
    const ix = rd('cloudfunctions/api/index.js');
    const fn = (name) => { const i = ix.indexOf('async function ' + name); const j = ix.indexOf('\nasync function ', i + 10); return ix.slice(i, j < 0 ? undefined : j); };
    ok(/arSyncOrder\(id\)/.test(fn('actKeeperConfirmBill')), '⑤ 库管确认改实发后重同步');
    const rv = ix.slice(ix.indexOf("applied: 'void'") - 400, ix.indexOf("applied: 'void'") + 20);
    ok(/arSyncOrder\(String\(req\.orderId/.test(rv), '⑤ 批准作废后冲回应收');
    ok(/arSyncOrder\(String\(src\.correctedId/.test(ix), '⑤ 批准撤销订正后冲回被作废的订正单应收');
    ok(/arVoided\.push\(oid\)/.test(ix) && /for \(const oid of arVoided\) await arSyncOrder/.test(ix), '⑤ 计划作废随行单后冲回应收');
  }
  ok(!/arSyncOrder|AR\./.test(rd('miniprogram/pages/wxtask/index.js')), '⑤ pages/wxtask 里没有应收的任何字');
  ok(fs.readdirSync(path.join(ROOT, 'lab')).filter(f => /^d420/.test(f)).some(f => /ar_entries/.test(rd('lab/' + f))), '⑤ 新集合已进 d420 静态清单');
  finish('d5680');
})().catch(e => { console.error(e); process.exit(2); });
