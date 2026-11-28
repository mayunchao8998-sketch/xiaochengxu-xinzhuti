'use strict';
// -*- coding: utf-8 -*-
// 问1081 补查⑵（只记录不修）：写路径跨账——拿别账的单号／计划号调写动作，应被拒且别账数据一个字不变。
// 做法：d7535 live() 先把三本账各跑到「开票后」状态；对每个动作，先由本账同岗位做对照（成功才算此状态可用，失败记没验），
// 再由另两账的 p／k／s／b 各调一次，要求 ok=false 且目标单、计划整份 JSON 不变。对照动作后状态回滚。
const D = require('./d7535_q1082_book8');
const { F, live, world, call, api, WHO } = D;
const { S, BOOKS, ORDER } = F;
(async () => {
  const rec = F.makeRec('d7571');
  world();
  const R = {};
  for (const k of ORDER) R[k] = await live(k, null);
  const snap = () => JSON.stringify([S.orders, S.plans, S.cust_books]);
  const clone = x => JSON.parse(JSON.stringify(x));
  const restore = j => { const a = JSON.parse(j); const fix = v => (v || []).map(o => { ['createTime', 'voidTime'].forEach(f => { if (o && typeof o[f] === 'string') o[f] = new Date(o[f]); }); return o; }); S.orders.length = 0; fix(a[0]).forEach(x => S.orders.push(x)); S.plans.length = 0; (a[1] || []).forEach(x => S.plans.push(x)); S.cust_books.length = 0; (a[2] || []).forEach(x => S.cust_books.push(x)); };
  const unconfirm = oid => { const o = S.orders.find(x => String(x._id) === String(oid)); if (o) { o.wbConfirmed = false; o.wbConfirmBy = '人原值'; o.wbConfirmByOpenid = 'o-orig'; o.wbConfirmTime = null; } };
  const ACTS = [
    ['markSaleInvoiceBatch', 's', R => ({ action: 'markSaleInvoiceBatch', ids: [R.oid], no: 'ISO-FP', amount: 1, date: '2026-11-10' })],
    ['markSaleInvoice', 's', R => ({ action: 'markSaleInvoice', id: R.oid, on: true, no: 'ISO-FP', amount: 1, date: '2026-11-10' })],
    ['settleItem', 'p', R => ({ action: 'settleItem', id: R.ins[0]._id, idx: 0, price: 1, weight: R.ins[0].items[0].weight })],
    ['unsettleOrder', 'ADM', R => ({ action: 'unsettleOrder', id: R.ins[0]._id })],
    ['unsettleSale', 'b', R => ({ action: 'unsettleSale', id: R.oid })],
    ['keeperConfirmBill', 'k', R => ({ action: 'keeperConfirmBill', id: R.oid })],
    ['markPlanExported', 'k', R => ({ action: 'markPlanExported', id: R.oid })],
    ['issueSaleBill', 's', R => ({ action: 'issueSaleBill', id: R.oid, rows: [{ spec: D.COIL.jc, weight: 1, price: 1 }] })],
    ['reviewPlan', 'b', R => ({ action: 'reviewPlan', id: R.pid, pass: false, note: '演练驳回原因' })],
    ['cancelMyPlan', 'G', R => ({ action: 'cancelMyPlan', planId: R.pid })]
  ];
  // 问1081-14：「没验 15 项」补前置阶段夹具——live() 跑到开票后，下面五个动作的前置状态都已过去，这里按本账现造一套（三本账各一套）
  S.users.push(D.U('adm', 'admin', {}));   // unsettleOrder 只有运维能直接撤，本账「同岗位」对照用运维；攻击方仍是别账 p／k／s／b
  const whoOf = (T, role) => role === 'ADM' ? 'o-adm' : role === 'G' ? 'o-g' : WHO[T][role];   // G＝客户（cancelMyPlan 是客户自己撤回，本账「同岗位」对照用客户 o-g）
  const plan1 = async (T, tag, w) => {
    const b = F.BOOKS[T], who = WHO[T];
    const trucks = [{ truckNo: '晋A6' + T + tag, driver: 'FAKE_司机' + tag, driverPhone: '1990000' + (tag === 'a' ? '0002' : '0003'), driverIdNo: 'FAKE_证件' + tag, rows: [{ cat: '盘螺', spec: D.COIL[T], pieces: 0, weight: w, quotePrice: D.SALE[T] }] }];
    const r = await call(api, who.s, { action: 'submitPlan', payTerm: 'cash', salesManager: '人' + who.s.slice(2), customerName: 'FAKE_客户' + T, projectName: 'FAKE_项目' + T, address: '山西省运城市', stockOwner: b.owner || undefined, trucks });
    return r && r.data && r.data.id;
  };
  const out1 = async T => {   // 提计划→审批→导出→闻喜库填数→库管确认，停在「还没开销售结算单」
    const who = WHO[T], pid = await plan1(T, 'a', 1);
    let r = await call(api, who.b, { action: 'reviewPlan', id: pid, pass: true });
    const oid = r && r.data && (r.data.orderId || (r.data.orderIds || [])[0]);
    await call(api, who.k, { action: 'markPlanExported', id: oid });
    await call(api, 'o-w', { action: 'uploadWenxiBill', id: oid, truck: '晋A6' + T + 'a', bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [], weights: [{ spec: D.COIL[T], weight: 1 }] });
    await call(api, who.k, { action: 'keeperConfirmBill', id: oid });
    return oid;
  };
  const in1 = async (T, sfx) => {   // sfx：换票号后缀（同票号已被去重记录占用时用）
    sfx = sfx || 'S1';   // 导入一张入库单、不回填结算：未结算行
    const b = F.BOOKS[T];
    await call(D.settle, WHO[T].p, { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: b.owner || undefined, rows: [D.shipRow('FH-' + T + '-' + sfx, '晋A' + T + sfx, 5, '2026-10-20', D.COIL[T])] });
    const oo = S.orders.find(o => o.mode === 'in' && o.ticketNo === 'FH-' + T + '-' + sfx); return oo;
  };
  const PREP = {
    settleItem: async T => { const o = await in1(T); return { ins: [o] }; },
    issueSaleBill: async T => ({ oid: await out1(T) }),
    reviewPlan: async T => ({ pid: await plan1(T, 'b', 1) }),
    cancelMyPlan: async T => {   // 客户已提交、业务经理还没确认的计划：直接造一张 customer_submitted 的计划，归客户 o-g
      const b = F.BOOKS[T], id = 'cplan-' + T;
      S.plans.push({ _id: id, status: 'customer_submitted', _openid: 'o-g', byRole: 'guest', customerName: 'FAKE_客户' + T, projectName: 'FAKE_项目' + T, stockOwner: b.owner || undefined, rev: 1, logs: [], trucks: [{ truckNo: '晋A7' + T, rows: [{ cat: '盘螺', spec: D.COIL[T], weight: 1 }] }] });
      return { pid: id };
    }
  };
  const base = snap();
  for (const [name, role, mk] of ACTS) {
    const pre0 = snap(), X = {};
    if (PREP[name]) for (const T of ORDER) X[T] = await PREP[name](T);
    for (const T of ORDER) {
      const RT = Object.assign({}, R[T], X[T] || {});
      const ev = mk(RT);
      if (name === 'issueSaleBill') ev.rows[0].spec = D.COIL[T];
      const before = snap();
      const ctl = await call(api, whoOf(T, role), ev);
      restore(before);
      if (!(ctl && ctl.ok)) { rec.skip('W-' + name + '-' + T, name + ' 对照（本账同岗位）', '本账同岗位调用也被拒（状态不适用）：' + D.msg(ctl)); continue; }
      for (const A of ORDER) {
        if (A === T) continue;
        for (const rr of ['p', 'k', 's', 'b']) {
          const b0 = snap();
          // 问1081-11：keeperConfirmBill 对已确认的单只回 already、不写人，断言要看到写入，先把目标单还原成「未确认＋原值」
          if (name === 'keeperConfirmBill' && A === 'sj' && T === 'bb' && rr === 'k') unconfirm(R[T].oid);
          const r = await call(api, WHO[A][rr], ev);
          // 问1081-11 撤销（出处问1018 用户原话：注册到贸易分公司的人可以碰贸易分公司和物贸本部两本账、贸易的库管办贸易和本部）：贸易库管×本部的单／计划是放行的，不是跨账漏洞；
          //   这里不再期望拒，改钉「放行且 exportBy 记真实操作人」，反例（集采库管、已撤单位库管）在循环后单列
          if (A === 'sj' && T === 'bb' && rr === 'k' && (name === 'markPlanExported' || name === 'keeperConfirmBill')) {
            // markPlanExported 传订单号时，exportBy 落在订单上
            const pl = (S.orders.find(x => String(x._id) === String(R[T].oid)) || {}), pb = JSON.parse(b0)[0].find(x => String(x._id) === String(R[T].oid)) || {};
            const okExp = name !== 'markPlanExported' || (pl.exportBy === '人kb' && !!pl.exportBy && pl.exportBy !== pb.exportBy);
            const ob = JSON.parse(b0)[0].find(x => String(x._id) === String(R[T].oid)) || {};
            const okCf = name !== 'keeperConfirmBill' || (pl.wbConfirmed === true && pl.wbConfirmBy === '人kb' && !!pl.wbConfirmBy && pl.wbConfirmBy !== '人原值' && pl.wbConfirmByOpenid === 'o-kb' && !!pl.wbConfirmTime);
            rec.chk('W-' + name + '-bb←sjk', '贸易分公司库管 k 办本部的 ' + name + '：放行（问1018），markPlanExported 的 exportBy 记真实操作人（非原值、非空）', 'ok＋操作人落真实人（exportBy／wbConfirmBy＝人kb）', 'ok=' + !!(r && r.ok) + '／exportBy=' + JSON.stringify(pl.exportBy) + '／wbConfirmBy=' + JSON.stringify(pl.wbConfirmBy) + '／openid=' + JSON.stringify(pl.wbConfirmByOpenid) + '／原值 ' + JSON.stringify(pb.exportBy), !!(r && r.ok) && okExp && okCf);
            restore(b0);
            continue;
          }
          // 问1081-14／问1018：注册到贸易分公司的人可以碰贸易分公司和物贸本部两本账——贸易物采结算本部入库行放行，且 settleBy 记真实操作人（非原值非空）
          if (name === 'settleItem' && A === 'sj' && T === 'bb' && rr === 'p') {
            const od = S.orders.find(x => String(x._id) === String(RT.ins[0]._id)) || {}, it = (od.items || [])[0] || {};
            const lg = (od.logs || []).filter(x => x && x.act === '采购人工结算' || x && x.action === '采购人工结算').pop() || (od.logs || []).slice(-1)[0] || {};
            rec.chk('W-settleItem-bb←sjp', '贸易分公司物采结算本部入库行：放行（问1018），行 settled、单据日志记「采购人工结算」且操作人＝人pb（非原值非空）', 'ok＋settled＋日志 by＝人pb', 'ok=' + !!(r && r.ok) + '／settled=' + it.settled + '／日志 ' + JSON.stringify({ by: lg.by, act: lg.act || lg.action }), !!(r && r.ok) && it.settled === true && lg.by === '人pb' && !!lg.by);
            restore(b0);
            continue;
          }
          const same = snap() === b0;
          rec.chk('W-' + name + '-' + T + '←' + A + rr, BOOKS[A].name + '岗位 ' + rr + ' 用' + BOOKS[T].name + '的号调 ' + name + '：应拒且别账数据不变', '拒＋不变', 'ok=' + !!(r && r.ok) + '／数据' + (same ? '不变' : '已变') + '／' + D.msg(r), !(r && r.ok) && same);
          if (!same) restore(b0);
        }
      }
    }
    restore(pre0);
  }
  // 问1081-11 反例（只收紧）：集采库管、已撤单位库管动本部计划，必须拒且数据不变
  S.users.push({ _id: 'u-kx', _openid: 'o-kx', name: '人kx', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '仓储物流分公司' });
  for (const [who, lbl] of [[WHO.jc.k, '集采库管'], ['o-kx', '已撤单位（仓储物流分公司）库管']]) {
    for (const act of [{ action: 'markPlanExported', id: R.bb.oid }, { action: 'keeperConfirmBill', id: R.bb.oid }]) {
      const b0 = snap(); if (act.action === 'keeperConfirmBill') unconfirm(R.bb.oid);
      const b1 = snap(), r = await call(api, who, act), same = snap() === b1;
      rec.chk('W-1081-11-反例-' + act.action + '-' + lbl, lbl + '动本部单 ' + act.action + '：应拒且数据不变', '拒＋不变', 'ok=' + !!(r && r.ok) + '／数据' + (same ? '不变' : '已变') + '／' + D.msg(r), !(r && r.ok) && same);
      restore(b0);
    }
  }
  // 问1081-15 反例（本账照旧成功）：三本账的物采各结算自己账上的入库行，应放行，且单价、金额、状态、操作日志都落对
  for (const T of ['jc', 'sj', 'bb']) {
    const b0 = snap(), o = await in1(T, 'S15'), w0 = Number(o.items[0].weight);
    const r = await call(api, WHO[T].p, { action: 'settleItem', id: o._id, idx: 0, price: 2, weight: w0 });
    const od = S.orders.find(x => String(x._id) === String(o._id)) || {}, it = (od.items || [])[0] || {};
    const okv = !!(r && r.ok) && it.settled === true && it.costPrice === 2 && Math.abs(Number(it.costAmount) - w0 * 2) < 0.005 && od.settleStatus === 'settled' && Math.abs(Number(od.totalCost) - w0 * 2) < 0.005;
    rec.chk('W-1081-15-本账成功-' + T, BOOKS[T].name + '物采结算本账入库行：放行，单价 2、金额＝吨×2、行 settled、单据 settleStatus＝settled、totalCost 对', 'ok＋数值对', 'ok=' + !!(r && r.ok) + '／' + JSON.stringify({ settled: it.settled, costPrice: it.costPrice, costAmount: it.costAmount, st: od.settleStatus, tc: od.totalCost }), okv);
    restore(b0);
  }
  rec.chk('W-end', '全程结束后账面与开始时一致（对照已回滚、攻击未留痕）', 'same', snap() === base ? 'same' : 'diff', snap() === base);
  rec.skip('W-void', '作废（applyRequest／reviewRequest 的作废类）跨账', '本演练未覆盖作废申请流，留待并入 d7572');
  // 问1081-14：导出（export 云函数 type=outbill，逐单提货申请单，读后落 exports 表、上传文件）跨账：别账 p／k／s／b 拿本账出库单号导，应拒且 orders／plans／exports 不变
  //   例外同问1018：贸易分公司库管办贸易和本部——贸易库管导本部单期望放行（exports 多一条）
  const ex = F.L.load('cloudfunctions/export/index.js');
  const snapX = () => JSON.stringify([S.orders, S.plans, S.exports]);
  const restoreX = j => { const a = JSON.parse(j); restore(JSON.stringify([a[0], a[1], S.cust_books])); S.exports.length = 0; a[2].forEach(x => S.exports.push(x)); };
  for (const T of ORDER) {
    const ev = { type: 'outbill', orderId: R[T].oid };
    const bx = snapX();
    const ctl = await call(ex, WHO[T].k, ev);
    restoreX(bx);
    if (!(ctl && ctl.ok)) { rec.skip('W-export-' + T, 'export outbill 对照（本账库管）', '本账库管也被拒：' + D.msg(ctl)); continue; }
    for (const A of ORDER) {
      if (A === T) continue;
      for (const rr of ['p', 'k', 's', 'b']) {
        const b0 = snapX(), n0 = S.exports.length;
        const r = await call(ex, WHO[A][rr], ev), same = snapX() === b0;
        if (A === 'sj' && T === 'bb' && rr === 'k') {
          rec.chk('W-export-bb←sjk', '贸易分公司库管导本部单提货申请单：放行（问1018）且 exports 记一条', 'ok＋exports+1', 'ok=' + !!(r && r.ok) + '／exports ' + n0 + '→' + S.exports.length, !!(r && r.ok) && S.exports.length === n0 + 1);
        } else {
          rec.chk('W-export-' + T + '←' + A + rr, BOOKS[A].name + '岗位 ' + rr + ' 用' + BOOKS[T].name + '的单号导 outbill：应拒且 orders／plans／exports 不变', '拒＋不变', 'ok=' + !!(r && r.ok) + '／数据' + (same ? '不变' : '已变') + '／' + D.msg(r), !(r && r.ok) && same);
        }
        restoreX(b0);
      }
    }
  }
  rec.finish();
})();
