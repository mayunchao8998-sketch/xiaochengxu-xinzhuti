'use strict';
// -*- coding: utf-8 -*-
// 问1082 B2 八步驱动（不单独跑；d7531 集采、d7532 山晋国贸、d7533 本部 各调一次）
const F = require('./d7530_q1082_fixture');
const { Q, L, S, as, XLSX, BOOKS, ORDER, foreignCount, foreignList, mineCount, makeRec, near3 } = F;
const api = L.load('cloudfunctions/api/index.js');
const settle = L.load('cloudfunctions/settle/index.js');
const REC = require('./d7500_q1081_recompute_lib');
const files = {};
L.stub.downloadFile = async ({ fileID }) => { if (!files[fileID]) throw new Error('lab 云存储没有 ' + fileID); return { fileContent: files[fileID] }; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const WHO = { jc: { p: 'o-pj', k: 'o-kj', s: 'o-sj', b: 'o-bj' }, sj: { p: 'o-pb', k: 'o-kb', s: 'o-sb', b: 'o-bb' }, bb: { p: 'o-ph', k: 'o-kh', s: 'o-sh', b: 'o-bh' } };
const stk = (o, k) => Object.assign({}, o, k.owner ? { stockOwner: k.owner } : {});
function world() {
  Q.reset();
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true, planUnits: ['物资贸易总部'] }), U('gl', 'boss', { orgUnit: '公司领导' }), U('w', 'wenxi', {}), U('g', 'guest', { orgUnit: '' }));
  S.orders = []; S.plans = []; S.cust_books = []; S.cust_pays = [];
  S.exports = []; S.ar_entries = []; S.ar_follow = []; S.exportLogs = []; S.__uploads = []; S.switches = [{ _id: 'formalReport', open: true }];
  ORDER.forEach(k => { const b = BOOKS[k];
    S.cust_books.push({ _id: 'cb_' + k, ownerUnit: b.unit, customerKey: 'FAKE_客户' + k, customerName: 'FAKE_客户' + k, limitFen: 1e12, mgrOpenid: WHO[k].s });
    S.cust_pays.push({ _id: 'cp_' + k, ownerUnit: b.unit === '贸易分公司' ? '贸易分公司' : b.unit, customerKey: 'FAKE_客户' + k, customerName: 'FAKE_客户' + k, amountFen: 1e12, payDate: '2026-11-01' });
  });
}
// 问1149：qUnitWeek 取的是「上一完整自然周（北京时间周一～周日）」，随真实日期滚动；夹具日期一律由当前时间推出，不再写死某一周
const WK = (() => {
  const bj = new Date(Date.now() + 8 * 3600 * 1000), ymd = d => d.toISOString().slice(0, 10);
  const shift = (d, n) => new Date(d.getTime() + n * 86400000);
  const monThis = shift(bj, -((bj.getUTCDay() + 6) % 7));   // 本周一
  const mon = shift(monThis, -7);
  return { mon: ymd(mon), sun: ymd(shift(mon, 6)), inWeek: ymd(shift(mon, 3)), curWeek: ymd(shift(monThis, 3)), today: ymd(bj) };   // inWeek＝上一完整周的周四；curWeek＝本周周四（不在上一完整周内）
})();
const call = async (fn, who, ev) => { as(who); try { return await fn.main(Object.assign({ _fv: 2 }, ev)); } catch (e) { return { ok: false, thrown: String(e && e.message) }; } };
const rid = () => 'r' + require('crypto').randomBytes(12).toString('hex');
const msg = r => (r && (r.msg || r.thrown || (r.ok ? 'ok' : ''))) || '';
const shipRow = (tk, truck, w, date, spec) => ({ ticketNo: tk, date, grade: 'HRB400E', spec, pieces: 10, weight: w, truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
function settleXls(rows) {
  const aoa = [['建龙结算单（演练造）'], ['发货日期', '车牌', '产品名称', '材质', '规格', '数量', '含税单价', '不含税单价', '含税金额', '不含税金额', '税额']];
  rows.forEach(r => aoa.push([r.date, r.truck, '螺纹钢', 'HRB400E', r.spec, r.qty, r.price, Math.round(r.price / 1.13 * 100) / 100, Math.round(r.qty * r.price * 100) / 100, Math.round(r.qty * r.price / 1.13 * 100) / 100, Math.round((r.qty * r.price - r.qty * r.price / 1.13) * 100) / 100]));
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), '山晋国际');
  const id = 'cloud://lab/settle-' + Object.keys(files).length + '.xlsx'; files[id] = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); return id;
}
const COIL = { jc: '盘螺Φ6.5', sj: '盘螺Φ8', bb: '盘螺Φ10' };
const SALE = { jc: 3611, sj: 3722, bb: 3833 };
const r2 = x => Math.round(Number(x) * 100 + 1e-9) / 100;
const cents = x => Math.round(Number(x) * 100 + 1e-7);
const specRow = (data, spec) => ((data && data.specAgg) || []).find(a => a._id === spec) || { inW: 0, outW: 0, left: 0 };
// 跑一本账的全流程（动作链）。rec 为 null 时静默（造别家的账）。返回 { oid, pid, inIds, ... }
async function live(k, rec, mid) {
  const b = BOOKS[k], w = WHO[k], coil = COIL[k], sale = SALE[k], R = {};
  const chk = rec ? rec.chk : () => true, skip = rec ? rec.skip : () => {};
  const tag = k + '-';
  const qs = async who => (await call(api, who, { action: 'qStock', start: '2026-01-01', end: '2026-12-31' })).data || {};
  const other = ORDER.filter(x => x !== k);
  const ownedBy = kk => S.orders.filter(o => (o.stockOwner || '') === BOOKS[kk].owner);
  const snapOther = () => JSON.stringify(other.map(kk => ownedBy(kk)));
  const o0 = snapOther();
  // ── 步1 入库导入 ──
  let r = await call(settle, w.p, { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: b.owner || undefined, rows: [shipRow('FH-' + k + '-1', '晋A' + k + '1', b.ins[0], '2026-10-10', coil), shipRow('FH-' + k + '-2', '晋A' + k + '2', b.ins[1], '2026-10-12', coil)] });
  chk(tag + '1a', '入库导入成功（本账物采走 shipImport）', 'ok', msg(r), r && r.ok);
  const ins = S.orders.filter(o => o.mode === 'in' && (o.stockOwner || '') === b.owner && /^FH-/.test(o.ticketNo || '') && o.ticketNo.indexOf('FH-' + k + '-') === 0);
  chk(tag + '1b', '导入两张入库单的 stockOwner 都等于本账', JSON.stringify(b.owner), JSON.stringify(ins.map(o => o.stockOwner || '')), ins.length === 2 && ins.every(o => (o.stockOwner || '') === b.owner));
  const id = settleXls([{ date: '2026-10-10', truck: '晋A' + k + '1', spec: coil, qty: b.ins[0], price: b.price }, { date: '2026-10-12', truck: '晋A' + k + '2', spec: coil, qty: b.ins[1], price: b.price }]);
  r = await call(settle, w.p, { action: 'apply', fileID: id, reqId: rid() });
  chk(tag + '1c', '结算单回填成功（settle apply）', 'ok', msg(r) + JSON.stringify(r && r.applied), r && r.ok && r.applied && r.applied.ok === 2);
  R.ins = ins;
  const clo = ins.map(o => o.items[0]).map(i => ({ amt: cents(i.costAmount), sum: cents(i.costAmountNoTax) + cents(i.tax) }));
  chk(tag + '1d', '行金额三字段闭合：costAmountNoTax＋tax＝costAmount（到分，容差 0 分）', clo.map(c => c.amt).join('/'), clo.map(c => c.sum).join('/'), clo.every(c => c.amt === c.sum));
  chk(tag + '1e', '入库金额＝吨×含税单价（到分）', ins.map(o => cents(o.items[0].weight * b.price)).join('/'), ins.map(o => cents(o.items[0].costAmount)).join('/'), ins.every(o => cents(o.items[0].weight * b.price) === cents(o.items[0].costAmount)));
  chk(tag + '1f', '入库吨与指纹吨一致（3 位，容差 0.0005）', b.ins.join('/'), ins.map(o => o.items[0].weight).join('/'), ins.every(o => b.ins.some(v => near3(v, o.items[0].weight))));
  // ── 步2 审批前后 ──
  let st = specRow(await qs(w.k), coil);
  chk(tag + '2a', '提计划前：在库＝入库合计', (b.ins[0] + b.ins[1]).toFixed(3), st.left, near3(st.left, b.ins[0] + b.ins[1]));
  // 噪声单：作废的入库、未来日入库、未审批计划
  const noise = [
    Object.assign({}, JSON.parse(JSON.stringify(ins[0])), { _id: 'z-void-' + k, code: 'RK-VOID-' + k, voided: true, date: '2026-10-11', ticketNo: 'z1' }),
    Object.assign({}, JSON.parse(JSON.stringify(ins[0])), { _id: 'z-fut-' + k, code: 'RK-FUT-' + k, date: '2027-03-01', ticketNo: 'z2' })];
  noise[0].items[0].weight = 9.999; noise[1].items[0].weight = 8.888; noise.forEach(o => { o.totalWeight = o.items[0].weight; });
  S.orders.push(noise[0], noise[1]);
  st = specRow(await qs(w.k), coil);
  chk(tag + '2b', '作废入库单、未来日入库单不进在库', (b.ins[0] + b.ins[1]).toFixed(3), st.left, near3(st.left, b.ins[0] + b.ins[1]));
  const trucks = [{ truckNo: '晋A4' + k, driver: 'FAKE_司机', driverPhone: '19900000001', driverIdNo: 'FAKE_证件', rows: [{ cat: '盘螺', spec: coil, pieces: 0, weight: 41, quotePrice: sale }] }];
  const plan = { action: 'submitPlan', payTerm: 'cash', salesManager: '人' + w.s.slice(2), customerName: 'FAKE_客户' + k, projectName: 'FAKE_项目' + k, address: '山西省运城市', stockOwner: b.owner || undefined, trucks };
  r = await call(api, w.s, plan);
  chk(tag + '2c', '业务经理提计划成功', 'ok', msg(r), r && r.ok);
  const pid = r.data && r.data.id; R.pid = pid;
  const x1 = await qs(w.k); st = specRow(x1, coil);
  chk(tag + '2d', '提计划后未审批：在库、占用都不变（未审批单不算）', b.ins[0] + b.ins[1] + '/无在途', st.left + '/' + JSON.stringify(x1.futOut), near3(st.left, b.ins[0] + b.ins[1]) && !(x1.futOut || []).length);
  r = await call(api, w.b, { action: 'reviewPlan', id: pid, pass: true });
  chk(tag + '2e', '领导审批通过', 'ok', msg(r), r && r.ok);
  const oid = r.data && (r.data.orderId || (r.data.orderIds || [])[0]); R.oid = oid;
  const x2 = await qs(w.k); st = specRow(x2, coil);
  const fut = ((x2.futOut || []).find(f => f._id === coil) || { w: 0 }).w;
  const ownBook = k === 'sj';   // 自营按计划吨在审批时即核减（qStock 的 csuS 只管集采、本部）；集采、本部审批后只占用，闻喜库填数才核减（问363）
  chk(tag + '2f', ownBook ? '审批后（自营口径）：按计划数 41.000 当场核减在库，无在途占用' : '审批后（集采／本部口径）：恰好占用本单计划数（41.000），实物在库不变，不多不少', ownBook ? '占用 0／在库 ' + (b.ins[0] + b.ins[1] - 41).toFixed(3) : '占用 41.000／在库 ' + (b.ins[0] + b.ins[1]).toFixed(3), '占用 ' + fut + '／在库 ' + st.left, ownBook ? (near3(fut, 0) && near3(st.left, b.ins[0] + b.ins[1] - 41)) : (near3(fut, 41) && near3(st.left, b.ins[0] + b.ins[1])), ownBook ? { note: '三本账审批后口径不一致：自营按计划吨当场核减，集采、本部只占用；是否本意待定（问363 只写了集采、本部）' } : undefined);
  // ── 步3 闻喜库填数 ──
  r = await call(api, w.k, { action: 'markPlanExported', id: oid });
  chk(tag + '3a', '库管导出提货申请单', 'ok', msg(r), r && r.ok);
  r = await call(api, 'o-w', { action: 'uploadWenxiBill', id: oid, truck: '晋A4' + k, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [], weights: [{ spec: coil, weight: b.out }] });
  chk(tag + '3b', '闻喜库四张单据＋过磅吨填数成功', 'ok', msg(r), r && r.ok);
  const ord = () => S.orders.find(o => o._id === oid);
  chk(tag + '3c', '出库单吨取闻喜库实填数，不取计划数 41.000', b.out.toFixed(3), ord().items[0].weight, near3(ord().items[0].weight, b.out) && ord().totalWeight !== 41);
  const x3 = await qs(w.k); st = specRow(x3, coil);
  chk(tag + '3d', '填数后：出库吨＝实填，在库＝入库−实填，在途占用释放', b.out.toFixed(3) + '/' + (b.ins[0] + b.ins[1] - b.out).toFixed(3) + '/无', st.outW + '/' + st.left + '/' + JSON.stringify(x3.futOut), near3(st.outW, b.out) && near3(st.left, b.ins[0] + b.ins[1] - b.out) && !(x3.futOut || []).length);
  r = await call(api, w.k, { action: 'keeperConfirmBill', id: oid });
  chk(tag + '3e', '库管确认实发', 'ok', msg(r), r && r.ok);
  // ── 步4 结算回填 ──
  r = await call(api, w.s, { action: 'issueSaleBill', id: oid, rows: [{ spec: coil, weight: b.out, price: sale }] });
  chk(tag + '4a', '业务经理开销售结算单成功', 'ok', msg(r), r && r.ok);
  const it = ord().items[0];
  chk(tag + '4b', '销售金额＝实填吨×单价（到分）', r2(b.out * sale).toFixed(2), Number(it.saleAmount).toFixed(2), cents(it.saleAmount) === cents(b.out * sale));
  chk(tag + '4c', 'saleSettleStatus 回写 settled、合计 totalSale 同金额', 'settled/' + r2(b.out * sale).toFixed(2), ord().saleSettleStatus + '/' + Number(ord().totalSale).toFixed(2), ord().saleSettleStatus === 'settled' && cents(ord().totalSale) === cents(b.out * sale));
  chk(tag + '4d', '入库行 settleQty 回写＝入库吨、settled 为真', b.ins.join('/') + '/true', ins.map(o => o.items[0].settleQty).join('/') + '/' + ins.every(o => o.items[0].settled === true), ins.every(o => o.items[0].settled === true && near3(o.items[0].settleQty, o.items[0].weight)));
  chk(tag + '4e', '出库行 settleQty 回写＝实填吨', b.out.toFixed(3), it.settleQty === undefined ? '未回写' : it.settleQty, it.settleQty !== undefined && near3(it.settleQty, b.out), { note: '出库行只写 saleSettleStatus/saleAmount，不写 settleQty；方案写 settleQty 回写本单' });
  // ── 步5 发票核销 ──
  r = await call(api, w.s, { action: 'markSaleInvoiceBatch', ids: [oid], no: 'FAKE-FP-' + k, amount: r2(b.out * sale) + 1000, date: '2026-11-10' });
  const over = ord().saleInvoiceStatus === 'invoiced' && Number(ord().saleInvoiceTotal) > Number(ord().totalSale);
  chk(tag + '5a', '核销金额超过单据金额（单票单单）被拒', '拒或不标票', 'status=' + ord().saleInvoiceStatus + '／票面 ' + ord().saleInvoiceTotal + '／单据 ' + ord().totalSale, !over);
  if (ord().saleInvoiceStatus === 'invoiced') await call(api, w.s, { action: 'markSaleInvoice', id: oid, on: false });
  r = await call(api, w.s, { action: 'markSaleInvoiceBatch', ids: [oid], no: 'FAKE-FP-' + k, amount: r2(b.out * sale), date: '2026-11-10' });
  chk(tag + '5b', '正常核销：invoiceStatus 流转为 invoiced，票面≤单据金额', 'invoiced', ord().saleInvoiceStatus + '／' + ord().saleInvoiceTotal, ord().saleInvoiceStatus === 'invoiced' && Number(ord().saleInvoiceTotal) <= Number(ord().totalSale) + 1e-9);
  r = await call(api, w.s, { action: 'markSaleInvoiceBatch', ids: [oid], no: 'FAKE-FP-' + k + '-X', amount: r2(b.out * sale), date: '2026-11-10' });
  chk(tag + '5c', '重复核销（换票号再核销同一单）被拒（conflict）', 'conflict=1', JSON.stringify(r && r.data), r && r.data && (r.data.conflict || []).length === 1 && ord().saleInvoiceNo === 'FAKE-FP-' + k);
  r = await call(api, w.s, { action: 'markSaleInvoiceBatch', ids: [oid], no: 'FAKE-FP-' + k, amount: r2(b.out * sale), date: '2026-11-10' });
  chk(tag + '5d', '同票号同日重复提交不重复记账（same=1）', 'same=1', JSON.stringify(r && r.data), r && r.data && r.data.same === 1);
  // ── 步6 毛利、货值：与独立重算库全等 ──
  const RC = REC;
  ord().date = WK.inWeek;   // 摆放：把出库业务日摆进上一完整自然周（WK.mon～WK.sun，随当前日期滚动），qUnitWeek 才取得到；其余字段不动
  const rcOf = () => RC.recompute(S.orders, { book: b.owner, asOf: WK.sun });
  const rc = rcOf(); const sp = Object.values(rc.specs).filter(x => x.spec === coil)[0];
  const m3 = v => (Number(v) / 1000).toFixed(3);
  const x6 = await qs(w.k); st = specRow(x6, coil);
  chk(tag + '6a', '在库吨＝独立重算（入−出，3 位，容差 0.0005）', m3(sp.inM - sp.outM), st.left, near3(Number(sp.inM - sp.outM) / 1000, st.left));
  const lg = (await call(api, w.b, { action: 'qLedger', start: '2026-01-01', end: '2026-12-31' })).data || {};
  const lr = (lg.cur || []).find(x => x._id === coil) || { inW: 0, outW: 0 };
  chk(tag + '6b', '台账本期入库、出库吨＝独立重算', m3(sp.inM) + '/' + m3(sp.outM), lr.inW + '/' + lr.outW, near3(Number(sp.inM) / 1000, lr.inW) && near3(Number(sp.outM) / 1000, lr.outW));
  const uw = await call(api, w.b, { action: 'qUnitWeek' });
  const d = uw.data || {};
  const rem = (d.rem || {})[coil], fi = d.fifo || {};
  const k1000 = fen => Math.round(Number(fen) / 100000) * 1000;
  chk(tag + '6c', '周报在库吨＝独立重算在库吨', m3(sp.inM - sp.outM), rem && rem.weight, !!rem && near3(Number(sp.inM - sp.outM) / 1000, rem.weight), { src: 'qUnitWeek.rem' });
  chk(tag + '6d', '周报在库货值（FIFO 剩余层，千元取整）＝独立重算', String(k1000(rc.layers.reduce((a, L) => a + (Number(L.fen) * Number(L.m - L.used)) / Number(L.m), 0))), rem && rem.cost, !!rem && Number(rem.cost) === k1000(Math.round(rc.layers.reduce((a, L) => a + (Number(L.fen) * Number(L.m - L.used)) / Number(L.m), 0))), { src: 'qUnitWeek.rem.cost' });
  chk(tag + '6e', '周报先进先出出库吨、销售额、成本＝独立重算（销售额、成本千元取整）', m3(sp.okM) + '/' + k1000(sp.saleFen) + '/' + k1000(sp.cogsFen), fi.okW + '/' + fi.okSale + '/' + fi.cogs, !!d.fifo && near3(Number(sp.okM) / 1000, fi.okW) && Number(fi.okSale) === k1000(sp.saleFen) && Number(fi.cogs) === k1000(sp.cogsFen), { src: 'qUnitWeek.fifo' });
  // ── 步7 各读口同数、不见别家指纹 ──
  const reads = {};
  reads.qStock = { data: x6 }; reads.qLedger = { data: lg }; reads.qUnitWeek = uw;
  reads.qBoot = await call(api, w.b, { action: 'qBoot' });
  reads.qFlow = await call(api, w.k, { action: 'qFlow', start: '2026-01-01', end: '2026-12-31' });
  reads.qOrders = await call(api, w.b, { action: 'qOrders' });
  Object.keys(reads).forEach((n, i) => {
    const v = reads[n], mc = mineCount(v, k); const fl = foreignList(v, k).filter(x => !(k === 'sj' && x.indexOf('本部:') === 0)), fc = fl.length;   // 贸易分公司本来就看得见自营和本部（TB.tradeTwo）
    chk(tag + '7' + 'abcdef'[i], n + ' 读口：别家指纹 0 次、本账指纹至少 1 个', '别家0／本账≥1', '别家' + fc + (fc ? '(' + fl.join(',') + ')' : '') + '／本账' + mc, fc === 0 && (mc > 0 || n === 'qUnitWeek'), { src: n, note: n === 'qUnitWeek' ? '周报封存快照单价取整到 10 元、金额到千元，不含原始指纹，只判别家 0 次' : undefined });
  });
  R.reads = reads;
  // ── 步8 作废回滚：再出一单 5.000 吨，作废后在库、占用、重算全回到出这单之前 ──
  const before = specRow(await qs(w.k), coil), beforeFut = (((await qs(w.k)).futOut || []).find(f => f._id === coil) || { w: 0 }).w;
  const t2 = [{ truckNo: '晋A5' + k, driver: 'FAKE_司机', driverPhone: '19900000001', driverIdNo: 'FAKE_证件', rows: [{ cat: '盘螺', spec: coil, pieces: 0, weight: 5, quotePrice: sale }] }];
  r = await call(api, w.s, Object.assign({}, plan, { trucks: t2 }));
  const pid2 = r.data && r.data.id;
  r = await call(api, w.b, { action: 'reviewPlan', id: pid2, pass: true });
  const oid2 = r.data && (r.data.orderId || (r.data.orderIds || [])[0]);
  await call(api, w.k, { action: 'markPlanExported', id: oid2 });
  r = await call(api, 'o-w', { action: 'uploadWenxiBill', id: oid2, truck: '晋A5' + k, bill: ['a.jpg'], stamp: ['b.jpg'], head: ['c.jpg'], tail: ['d.jpg'], pieces: [], weights: [{ spec: coil, weight: 5 }] });
  const md = specRow(await qs(w.k), coil);
  chk(tag + '8a', '第二单填 5.000 吨后：出库吨增 5.000，在库减 5.000', (before.outW + 5).toFixed(3) + '/' + (before.left - 5).toFixed(3), md.outW + '/' + md.left, near3(md.outW, before.outW + 5) && near3(md.left, before.left - 5));
  const o2 = S.orders.find(o => o._id === oid2); if (o2) o2.date = WK.curWeek;
  r = await call(api, w.s, { action: 'applyRequest', orderId: oid2, type: 'void', reason: '演练作废回滚' });
  chk(tag + '8b', '业务经理对未结算本账出库单申请作废成功', 'ok', msg(r), r && r.ok);
  const rq = r.data && r.data.id;
  r = await call(api, w.b, { action: 'reviewRequest', id: rq, pass: true });
  chk(tag + '8c', '本账领导批准作废成功', 'ok', msg(r), r && r.ok);
  const aft = specRow(await qs(w.k), coil);
  const futA = (((await qs(w.k)).futOut || []).find(f => f._id === coil) || { w: 0 }).w;
  chk(tag + '8d', '作废后：出库吨、在库、占用回到出这单之前', before.outW.toFixed(3) + '/' + before.left.toFixed(3) + '/' + beforeFut, aft.outW + '/' + aft.left + '/' + futA, near3(aft.outW, before.outW) && near3(aft.left, before.left) && near3(futA, beforeFut));
  const rc2 = REC.recompute(S.orders, { book: b.owner, asOf: WK.sun }); const sp2 = Object.values(rc2.specs).filter(x => x.spec === coil)[0];
  chk(tag + '8e', '作废后独立重算入、出吨回到步6数字', m3(sp.inM) + '/' + m3(sp.outM), m3(sp2.inM) + '/' + m3(sp2.outM), sp2.inM === sp.inM && sp2.outM === sp.outM);
  const sg = await call(api, w.s, { action: 'applyRequest', orderId: oid, type: 'void', reason: '演练：已结算单作废' });
  let sg2 = null; if (sg && sg.ok) sg2 = await call(api, w.b, { action: 'reviewRequest', id: sg.data && sg.data.id, pass: true });
  chk(tag + '8f', '已结算已核销的出库单作废：申请被拒，或批准被拒，单据仍未作废', '单据 voided≠true', '申请' + msg(sg) + '／批准' + msg(sg2) + '／voided=' + ord().voided + '／销售状态 ' + ord().saleSettleStatus + '／票 ' + ord().saleInvoiceStatus, !ord().voided);
  if (process.env.DBG) console.log('DBG', JSON.stringify(d), JSON.stringify(sp, (k, v) => typeof v === 'bigint' ? String(v) : v));
  R.rc = rc; R.sp = sp;
  R.ord = ord; R.coil = coil; R.sale = sale; R.snapOther = () => snapOther() === o0;
  return R;
}

// 步8 重放：整套世界重建、同一本账再跑一遍，两次的订单快照去掉随机号与时间后应全等
const SKIP = /^(lineId|vehicleId|_id|code|logs|createTime|updateTime|rev|createdAt|updatedAt|time|ts|planId|orderId|reqId|billNo|serial|_openid|createBy|stamp|at|lastTime|savedAt)$/;
const stable = (v) => JSON.stringify(v, (kk, x) => SKIP.test(kk) ? undefined : (typeof x === 'string' ? x.replace(/[0-9a-f]{20,}/g, 'H').replace(/\b[a-z][0-9a-f]{12}\b/g, 'H').replace(/-\d{6}-\d{3}/g, '-N').replace(/\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}[:\d.Z+-]*/g, 'T') : x));
async function replay(k, rec) {
  const own = BOOKS[k].owner;
  const snap = () => stable(S.orders.filter(o => (o.stockOwner || '') === own).sort((a, b) => String(a.ticketNo || a.mode).localeCompare(String(b.ticketNo || b.mode))));
  const a = snap(); world(); await live(k, null); const b2 = snap();
  if (process.env.DBG8 && a !== b2) { const x = JSON.parse(a), y = JSON.parse(b2); const df = (p, u, v) => { if (JSON.stringify(u) === JSON.stringify(v)) return; if (u && v && typeof u === 'object') Object.keys(Object.assign({}, u, v)).forEach(q => df(p + '.' + q, u[q], v[q])); else console.log('DIFF', p, JSON.stringify(u), JSON.stringify(v)); }; df('', x, y); }
  rec.chk(k + '-8g', '重放：同一世界重跑一遍，本账订单快照（去随机号与时间）全等', '一致', a === b2 ? '一致' : '不一致（长度 ' + a.length + '/' + b2.length + '）', a === b2);
}
module.exports = { WK, replay, live, COIL, SALE, r2, cents, specRow, F, api, settle, REC, files, WHO, world, call, rid, msg, shipRow, settleXls, U, stk };
