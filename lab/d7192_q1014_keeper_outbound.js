'use strict';
// 注（11-13 问1018 再更正）：本份断言写于旧口径「任何库管三家都通」。新判据：空单位共用库管三本都办、注册贸易的办贸易和本部、注册集采或本部的只办本家；逐项重判见 /Volumes/尿袋/草稿/问1014/结果-1112.md，按单位判的权威矩阵在 d7195、d7196、d7198。
// -*- coding: utf-8 -*-
// d7192 · 问1014 ② 出库：三家同规格、同一天各一张计划 → 本单位领导批 → 库管导提货申请单 → 闻喜库传单填数 → 库管确认
//   看：同一个库管能不能把三家的出库都办下来；核减落哪本账；FIFO 批次是不是只从本账扣；本账不够时会不会借别家的货。
//   闻喜库那一步由夹具直接调服务端 uploadWenxiBill（不动 pages/wxtask）。库管被拦走不下去的，夹具代盖「已导出」接着往下走并照实记红。
//   反证：D7192_MUT=1 看板规格结存去掉账本过滤 → 「只动本账」必须红；D7192_MUT=2 撤掉 keeperBookDenied（恒放行）→ 导出、车辆照片那几条红转绿，证明红就是这道闸；
//         D7192_MUT=4 占用不计／D7192_MUT=5 忽略闻喜填数（问1004-67）→ 各自必须红；D7192_MUT=3 FIFO 在库层不排除寄存货 → 「自营 FIFO 只吃自营批次」必须红
const path = require('path');
const K = require('./d7190_q1014_common');
const { S, L, JC, HQ, TR, FAM, NAME, TAG, SPEC, BASE_W, KEEPERS, SALES, BOSS, ok, note, msg, r3, rid } = K;
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const MUT = Number(process.env.D7192_MUT || 0);
const rep = [];
if (MUT === 1) rep.push({ from: ".match(_.and([SA.ownerQ(_, ownS)].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程", to: ".match(_.and([{ mode: _.exists(true) }].concat(wxOnly)))   // 2026-10-14 寄存货并进主流程" });
if (MUT === 4) rep.push({ from: "futOut: (fut.list || []).map(function (r) { return { _id: r._id, w: Number(Number(r.w || 0).toFixed(3)) }; })", to: "futOut: (fut.list || []).map(function (r) { return { _id: r._id, w: 0 }; })" });   // 问1004-67：占用不计 → 「批完占用 10、可用量少 10」必须红
if (MUT === 5) rep.push({ from: "const w = Number((pc * (planW / planPc)).toFixed(3));", to: "const w = Number(planW.toFixed(3));" });   // 问1004-67：闻喜库填数被忽略、按计划吨出库 → 「出库数＝闻喜填的数」必须红
if (MUT === 2) rep.push({ from: "return csu ? so !== csu : BOOK_UNITS.indexOf(so) >= 0; }", to: "return false; }" });
const { call, board, boards } = K.load(rep);
const PRICE = L.load('cloudfunctions/api/price.js', { replace: MUT === 3 ? [{ from: " && !o.stockOwner);   // 2026-10-15 审核裁定", to: ");   // 2026-10-15 审核裁定" }] : [] });
const wantOk = (kid, ku, b) => ({ '': [1, 1, 1], '贸易分公司': [1, 0, 1], '集采分公司': [0, 1, 0], '物资贸易总部': [0, 0, 1], 'o-kg': [1, 1, 1] }[kid === 'o-kg' ? 'o-kg' : ku] || [0, 0, 0])[FAM.indexOf(b)] === 1;   // 问1018 口径（同 d7195）
const COST = { '': 3050, [JC]: 3150, [HQ]: 3250 };
const CUST = b => 'FAKE_客户' + TAG[b];
const sub = (b, tons, x) => call(SALES[b], Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: CUST(b), projectName: 'FAKE_项目' + TAG[b] + tons, address: '山西省运城市',
  trucks: [{ truckNo: 'FAKE_车' + TAG[b] + String(tons).replace('.', ''), driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: Math.round(tons / 2), weight: tons, quotePrice: 3300 }] }] }, b ? { stockOwner: b, payTerm: 'cash' } : {}, x || {}));
const planOf = id => (S.plans || []).find(p => String(p._id) === String(id));
const outOf = id => (S.orders || []).find(o => o.mode === 'out' && !o.voided && String(o.planId || '') === String(id));
const wxFill = (o, pcs) => { const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg']; return call('o-wx', { action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b'), stamp: f('s'), head: f('h'), tail: f('t'), pieces: [{ spec: SPEC, pieces: pcs }] }); };
function seedAll() {
  K.seedBase(X => { X.orders.forEach(o => { const c = COST[o.stockOwner || '']; o.items.forEach(it => { it.costPrice = c; it.costAmount = Math.round(it.weight * c * 100) / 100; }); });
    X.cust_books = [JC, HQ].map((b, i) => ({ _id: 'cb1014' + i, ownerUnit: b, customerKey: CK(CUST(b)), customerName: CUST(b), limitFen: 0, mgrOpenid: SALES[b] })); });
}
async function approveThree() {
  const outs = {};
  for (const b of FAM) {
    if (b) await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: CUST(b), amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ1014' + TAG[b] });
    let r = await sub(b, 10); const pid = r && r.data && r.data.id;
    const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true });
    outs[b] = outOf(pid) || null;
    ok(r && r.ok && r2 && r2.ok && !!outs[b] && String(outs[b].stockOwner || '') === b && String((planOf(pid) || {}).stockOwner || '') === b, NAME[b] + '：业务经理提 10 吨、本单位领导批，计划和出库单都落' + NAME[b] + '账　' + msg(r) + '／' + msg(r2));
  }
  return outs;
}
(async () => {
  console.log('\n【d7192】问1014 ② 出库链与核减落账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seedAll();
  const b0 = await boards();
  console.log('\n一、三家同规格同一天各批一张 10 吨计划');
  let outs = await approveThree();
  const b1 = await boards();
  for (const b of FAM) note(NAME[b] + '账批准后：出 ' + b1[b].outW + '、占用 ' + b1[b].fut + '、在库 ' + b1[b].left + '（批前在库 ' + b0[b].left + '）');
  for (const b of FAM) ok(r3(b1[b].outW + b1[b].fut) === 10 && b1[b].inW === b0[b].inW, NAME[b] + '账批准后只有本账动了 10 吨（出＋占用＝' + r3(b1[b].outW + b1[b].fut) + '）');
  // 问1004-67（审核裁）：寄存账与自营账「批完」的记法本就不同，各写各的确定期望，不再要求一致
  ok(b1[''].outW === 10 && b1[''].fut === 0, '自营账批完：出 10、占用 0（现 ' + b1[''].outW + '／' + b1[''].fut + '）');
  for (const b of [JC, HQ]) ok(b1[b].outW === 0 && b1[b].fut === 10, NAME[b] + '账批完：出 0、占用 10（现 ' + b1[b].outW + '／' + b1[b].fut + '）');
  for (const b of FAM) ok(r3((b1[b].left - b1[b].fut) - (b0[b].left - b0[b].fut)) === -10, NAME[b] + '账批完后可用量（在库－占用－已出）正好少 10（批前 ' + r3(b0[b].left - b0[b].fut) + '，批后 ' + r3(b1[b].left - b1[b].fut) + '）');

  console.log('\n二、库管导提货申请单：五种库管账号 × 三家');
  const grid = {};
  for (const [kid, kn, ku] of KEEPERS) for (const b of FAM) {
    const o = outs[b], snap = JSON.stringify(o);
    const r = await call(kid, { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev });
    grid[kid + b] = !!(r && r.ok);
    { const wv = wantOk(kid, ku, b); ok(wv === null ? true : !!(r && r.ok) === wv, '库管（' + kn + '）导' + NAME[b] + '的提货申请单：' + (wv === null ? '只记不判' : wv ? '该通' : '该拒') + '　' + (r && r.ok ? '成功' : '被拒「' + msg(r) + '」')); }
    Object.keys(o).forEach(k => delete o[k]); Object.assign(o, JSON.parse(snap)); if (o.createTime) o.createTime = new Date(o.createTime);
  }
  note('导出矩阵（列＝自营／集采／本部）：' + KEEPERS.map(k => k[1] + ' ' + FAM.map(b => grid[k[0] + b] ? '通' : '拒').join('')).join('；'));
  ok(KEEPERS.some(k => FAM.every(b => grid[k[0] + b])), '至少有一种库管账号写法能把三家的提货申请单都导出来（一个库管办三家）');

  console.log('\n三、同一个共用库管（单位为空）接着办：闻喜库填数 → 库管确认');
  for (const b of FAM) {
    const o = outs[b];
    let r = await call('o-k0', { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev });
    if (!(r && r.ok)) { o.exported = true; note(NAME[b] + '：库管导不了，夹具代盖已导出接着走'); }
    r = await call('o-k0', { action: 'carMedia', id: String(o._id), truck: o.truck, op: 'set', field: 'head', files: ['cloud://lab/carphoto/' + TAG[b] + '-head.jpg'] });
    ok(r && r.ok === true, '库管补' + NAME[b] + '出库单的车头照片　' + (r && r.ok ? '成功' : '被拒「' + msg(r) + '」'));
    r = await wxFill(o, 4);
    ok(r && r.ok === true, NAME[b] + '：闻喜库传四张单据、填实发 4 件　' + msg(r));
    r = await call('o-k0', { action: 'keeperConfirmBill', id: String(o._id) });
    ok(r && r.ok === true && String(o.stockOwner || '') === b, NAME[b] + '：库管确认，货主仍是' + NAME[b] + '　' + msg(r));
  }
  const b2 = await boards();
  for (const b of FAM) ok(b2[b].outW === 8 && b2[b].left === r3(BASE_W[b] - 8) && b2[b].inW === b0[b].inW, NAME[b] + '账以闻喜库填的数核减：出 8、在库 ' + r3(BASE_W[b] - 8) + '（现 出 ' + b2[b].outW + '、在库 ' + b2[b].left + '）');
  for (const b of FAM) ok(b2[b].fut === 0, NAME[b] + '账闻喜库填完、库管确认后占用清零（现 ' + b2[b].fut + '）');
  ok(r3(FAM.reduce((n, b) => n + b2[b].outW, 0)) === 24, '三本出库合计 24 吨，没有哪一笔扣了两本或扣到别家');

  console.log('\n四、FIFO 批次只从本账扣');
  const own = (S.orders || []).filter(o => !o.stockOwner), hq = (S.orders || []).filter(o => o.stockOwner === HQ).map(o => Object.assign({}, o, { stockOwner: '' }));
  const all = PRICE.stockRemain(S.orders, S.prices || [], '2026-09-20'), kk = Object.keys(all)[0], rs = all[kk] || {};
  ok(rs.weight === r3(BASE_W[''] - 8) && Math.abs(rs.cost - r3(BASE_W[''] - 8) * COST['']) < 0.02, '三家的单一起喂进去，自营 FIFO 只吃自营批次：在库 ' + rs.weight + ' 吨、货值 ' + rs.cost + '（应 ' + r3(BASE_W[''] - 8) + ' 吨 × ' + COST[''] + '）');
  const rh = PRICE.stockRemain(hq, S.prices || [], '2026-09-20')[kk] || {};
  ok(rh.weight === r3(BASE_W[HQ] - 8) && Math.abs(rh.cost - r3(BASE_W[HQ] - 8) * COST[HQ]) < 0.02, '本部单独成账算 FIFO：在库 ' + rh.weight + ' 吨、货值 ' + rh.cost + '（应 ' + r3(BASE_W[HQ] - 8) + ' 吨 × ' + COST[HQ] + '）');
  ok(own.every(o => o.mode !== 'out' || !o.stockOwner) && (S.orders || []).filter(o => o.mode === 'out').length === 3, '三张出库单各带各的货主，没有落空或落错');

  console.log('\n五、本账不够时不借别家的货');
  seedAll();
  S.orders.find(o => o._id === 'iXJ').items[0].weight = 6.003; S.orders.find(o => o._id === 'iXJ').totalWeight = 6.003;
  const c0 = await boards();
  await call('FAKE_admin', { action: 'addCustPay', ownerUnit: JC, customerName: CUST(JC), amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ1014X' });
  let r = await sub(JC, 10); const pid = r && r.data && r.data.id;
  let r2 = pid ? await call(BOSS[JC], { action: 'reviewPlan', id: pid, pass: true }) : null;
  const c1 = await boards();
  ok(!(r && r.ok) || !(r2 && r2.ok) || !outOf(pid), '集采只有 6.003 吨时提、批 10 吨：拦在提交或审批（提交 ' + (r && r.ok ? '过' : '拒「' + msg(r) + '」') + '，审批 ' + (r2 ? (r2.ok ? '过' : '拒「' + msg(r2) + '」') : '未到') + '）');
  ok(c1[''].raw === c0[''].raw && c1[HQ].raw === c0[HQ].raw, '自营、本部两本看板结存逐字不变（没被借走）');
  K.finish('d7192' + (MUT ? '（反证 M' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
