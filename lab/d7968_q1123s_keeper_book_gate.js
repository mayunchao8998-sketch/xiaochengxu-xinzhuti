'use strict';
// d7968 · 问1123s 库管按账本收口：四种库管（共用／贸易／本部／集采）× 各接口，他账拒、本账照常
//   02 uploadWarehouseBill｜03／23 qBinder／markBinder／unmarkBinder 分账｜04 qTaskIndex｜05 qSearch｜06 qPlanSuggest
//   13 exportCustStock｜14 markCustException／returnForMore（客户存货）｜15 markCustException(order)｜16 clearCustException／endRetake(order)｜17 applyRequest
//   反证：MUT=1..N 把对应那道闸去掉，必须转红（找不到原文就退出 2）
const K = require('./d7190_q1014_common.js');
const { FAM, JC, HQ, TR, NAME, TAG, SPEC, ok } = K;
const MUT = String(process.env.MUT || '');
const MUTS = {
  '1': ['if (!ownedByCsu(me, order) || keeperBookDenied(me, order, true)) throw', 'if (!ownedByCsu(me, order)) throw'],
  '2': ['if (keeperBookDenied(me, o)) return false;   // 问1123s-04／05', '//'],
  '3': ['ownedByCsu(me, x) && !keeperBookDenied(me, x); };   // 202-服2', 'ownedByCsu(me, x); };   // 202-服2'],
  '4': ["o.mode !== 'out' || keeperBookDenied(me, o, true) || !bookLegalDoc(o)) return fail(NOPE_MSG);   // 问1123s-15", "o.mode !== 'out') return fail(NOPE_MSG);   // 问1123s-15"],
  '5': ['if (keeperBookDenied(me, order, true)) return fail(NOPE_MSG);   // 问1123s-17', '//'],
  '6': ['if (j && (consignUnitOf(me) || !(await ownerDocOk(me, j)))) return fail(NOPE_MSG);   // 问1123s-13', '//'],
  '7': ['function binderInBook(me, o) {', 'function binderInBook(me, o) { return true;'],
  '8': ['function binderBookOf(me) {', "function binderBookOf(me) { return 'self';"],
  '9': ["o.voided === true || keeperBookDenied(me, o, true) || !bookLegalDoc(o)) return fail(NOPE_MSG);   // 问1123s-16", "o.voided === true) return fail(NOPE_MSG);   // 问1123s-16"],
  '10': ["o.mode !== 'out' || keeperBookDenied(me, o, true) || !bookLegalDoc(o)) return fail(NOPE_MSG);   // 问1123s-16", "o.mode !== 'out') return fail(NOPE_MSG);   // 问1123s-16"],
  '12': ["if (pj && (consignUnitOf(me) || !(await ownerDocOk(me, pj)))) return fail(NOPE_MSG);   // 问1123s-19", '//'],
  '13': ["if (!j || consignUnitOf(me) || !(await ownerDocOk(me, j))) return fail(NOPE_MSG);   // 问1123s-19", 'if (!j) return fail(NOPE_MSG);   //'],
  '14': ["o.mode !== 'out' || keeperBookDenied(me, o, true) || !bookLegalDoc(o)) return fail(NOPE_MSG);   // 问1123s-19", "o.mode !== 'out') return fail(NOPE_MSG);   // 问1123s-19"],
  '11': ['if (!j || consignUnitOf(me) || !(await ownerDocOk(me, j))) return fail(NOPE_MSG);', 'if (!j) return fail(NOPE_MSG);'],
};
const rep = [];
if (MUT) { const m = MUTS[MUT]; if (!m) { console.log('没有这个反证：' + MUT); process.exit(2); } rep.push({ from: m[0], to: m[1] }); }
let api;
try { api = K.load(rep); } catch (e) { console.log('反证原文没命中：' + String(e.message).slice(0, 140)); process.exit(2); }
const call = api.call;
const KE = [['o-k0', '共用'], ['o-kt', '贸易'], ['o-kh', '本部'], ['o-kj', '集采']];
const MINE = { 'o-k0': ['', JC, HQ], 'o-kt': ['', HQ], 'o-kh': [HQ], 'o-kj': [JC] };   // 各库管能碰的账（共用三本都碰，贸易不碰集采）
const SO = { '': 'o-st', [JC]: 'o-sj', [HQ]: 'o-sh' };
const OUTN = { '': 1, [JC]: 2, [HQ]: 3 };
const noPe = r => !!r && r.ok === false && /无权限或不存在/.test(String(r.msg || ''));
const tokOf = b => ['CKX' + TAG[b], 'FAKE_车' + TAG[b], 'FAKE_客户' + TAG[b], 'JHX' + TAG[b]];
const seenB = (r, b) => { const s = JSON.stringify(r === undefined ? null : r); return tokOf(b).some(x => s.indexOf(x) >= 0); };

function seed(more) {
  K.seedBase((X, U) => {
    FAM.forEach(b => {
      const t = TAG[b];
      for (let i = 0; i < OUTN[b]; i++) {
        X.orders.push(Object.assign({ _id: 'oX' + t + i, code: 'CKX' + t + i, mode: 'out', date: '2026-09-15', createTime: new Date('2026-09-15T08:0' + i + ':00+08:00'), orgUnit: b || TR, truck: 'FAKE_车' + t, party: 'FAKE_客户' + t,
          wxStatus: 'pending', exported: true, salesOpenid: SO[b], _openid: SO[b], items: [{ spec: SPEC, weight: 2.5, pieces: 0, price: 3400, costPrice: 3050 }], totalWeight: 2.5 }, b ? { stockOwner: b } : {}));
      }
      X.plans = X.plans || [];
      X.plans.push(Object.assign({ _id: 'pX' + t, code: 'JHX' + t, status: 'approved', orgUnit: b || TR, customerName: 'FAKE_客户' + t, projectName: 'FAKE_项目' + t, createTime: new Date('2026-09-15T09:00:00+08:00'),
        salesOpenid: SO[b], _openid: SO[b], trucks: [{ truckNo: 'FAKE_车' + t + 'p', driver: 'FAKE_司机' + t, driverPhone: '1380000000' + (b === JC ? 2 : b === HQ ? 3 : 1), rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 5, weight: 10, quotePrice: 3300 }] }], totalWeight: 10 }, b ? { stockOwner: b } : {}));
    });
    X.binder_marks = X.binder_marks || [];
    X.customer_stock_jobs = ['a', 'b', 'c', 'd'].map(x => ({ _id: 'cj' + x, code: 'CSX' + x, customerOpenid: 'o-g1', companyKey: 'FAKE_公司', company: 'FAKE_客户公司', direction: 'out', status: 'keeper_export', noticeGenerated: true, noticeFileID: 'cloud://x/y.pdf', rev: 1, createTime: new Date(), rows: [{ spec: SPEC, weight: 5, pieces: 10 }], truck: 'FAKE_车cs' }));
    X.requests = X.requests || [];
    if (more) more(X, U);
  });
}

(async () => {
  console.log('— 02 uploadWarehouseBill —');
  for (const [id, kn] of KE) for (const b of FAM) {
    seed();
    const r = await call(id, { action: 'uploadWarehouseBill', id: 'oX' + TAG[b] + '0', files: ['cloud://x/a.jpg'], rows: [{ spec: SPEC, weight: 2.5 }] });
    if (MINE[id].indexOf(b) >= 0) ok(!noPe(r), kn + '库管 → ' + NAME[b] + '账出库单：不被挡（' + K.msg(r) + '）');
    else ok(noPe(r), kn + '库管 → ' + NAME[b] + '账出库单：拒为「无权限或不存在」（' + K.msg(r) + '）');
  }
  console.log('— 03/23 装订清单 —');
  for (const [id, kn] of KE) {
    seed();
    const want = (id === 'o-k0' || id === 'o-kt') ? OUTN[''] : OUTN[MINE[id][0]];
    const r = await call(id, { action: 'qBinder', ym: '2026-09' });
    ok(r && r.ok && r.data && r.data.n === want, kn + '库管 qBinder n＝本账 ' + want + ' 张（实得 ' + (r && r.data && r.data.n) + '，' + K.msg(r) + '）');
  }
  {
    seed();
    const m1 = await call('o-kj', { action: 'markBinder', ym: '2026-09', type: 'out' });
    ok(m1 && m1.ok, '集采库管标九月出库单已装订：成功（' + K.msg(m1) + '）');
    const kj = await call('o-kj', { action: 'qBinder', ym: '2026-09' });
    ok(kj.ok && kj.data.out.marked === true && kj.data.out.markedCount === OUTN[JC], '集采库管自己看：已标、标时 ' + OUTN[JC] + ' 张');
    const kh = await call('o-kh', { action: 'qBinder', ym: '2026-09' });
    ok(kh.ok && kh.data.out.marked === false && !kh.data.out.markedBy && !kh.data.out.markedCount, '本部库管看不到集采那本的标记人和数（marked＝' + (kh.data && kh.data.out.marked) + '）');
    const kt = await call('o-kt', { action: 'qBinder', ym: '2026-09' });
    ok(kt.ok && kt.data.out.marked === false && !kt.data.out.markedBy, '贸易库管同样看不到');
    const mh = await call('o-kh', { action: 'markBinder', ym: '2026-09', type: 'out' });
    ok(mh && mh.ok, '本部库管另标自己那本：成功（' + K.msg(mh) + '）');
    const kj2 = await call('o-kj', { action: 'qBinder', ym: '2026-09' });
    ok(kj2.data.out.markedCount === OUTN[JC], '本部库管标过后，集采那本的标记数不变（' + kj2.data.out.markedCount + '）');
    const uh = await call('o-kh', { action: 'unmarkBinder', ym: '2026-09', type: 'out' });
    ok(uh && uh.ok, '本部库管撤销自己那本：成功（' + K.msg(uh) + '）');
    const kj3 = await call('o-kj', { action: 'qBinder', ym: '2026-09' });
    ok(kj3.data.out.marked === true, '本部库管撤销后，集采那本的标记还在');
    const ut = await call('o-kt', { action: 'unmarkBinder', ym: '2026-09', type: 'out' });
    ok(ut && ut.ok === false, '贸易库管撤销（自营那本没标过）：不能撤别账的标记（' + K.msg(ut) + '）');
    const kj4 = await call('o-kj', { action: 'qBinder', ym: '2026-09' });
    ok(kj4.data.out.marked === true, '贸易库管撤销没动到集采那本');
  }
  {   // 旧键 ym_type 只读兼容：只回给自营那本
    seed(X => { X.binder_marks.push({ _id: '2026-09_pickup', ym: '2026-09', type: 'pickup', marked: true, by: 'o-k0', byName: '旧人', at: new Date(), count: 1, history: [] }); });
    const a = await call('o-kt', { action: 'qBinder', ym: '2026-09' });
    ok(a.ok && a.data.pickup.marked === true, '旧键标记：自营那本照旧看得到');
    const b = await call('o-kj', { action: 'qBinder', ym: '2026-09' });
    ok(b.ok && b.data.pickup.marked === false && !b.data.pickup.markedBy, '旧键标记：集采库管看不到');
    const c = await call('o-kh', { action: 'qBinder', ym: '2026-09' });
    ok(c.ok && c.data.pickup.marked === false, '旧键标记：本部库管看不到');
  }
  console.log('— 04/05/06 读口 —');
  for (const [id, kn] of KE) {
    seed();
    // 问1300-21：问1300-02/03/11 起读口不带 book＝只给自营；读哪本账就带哪本账（自营写 self）
    const tiNo = await call(id, { action: 'qTaskIndex' });
    for (const b of FAM) if (b && MINE[id].indexOf(b) < 0) ok(!seenB(tiNo, b), kn + '库管 qTaskIndex 不带账：不出' + NAME[b] + '账记号（只给自营，问1300-11）');
    for (const b of FAM) {
      const mine = MINE[id].indexOf(b) >= 0;
      const bk = b || 'self';
      const ti = await call(id, { action: 'qTaskIndex', book: bk });
      const ps = await call(id, { action: 'qPlanSuggest', book: bk });
      const sr = await call(id, { action: 'qSearch', kind: 'no', q: 'CKX' + TAG[b] + '0', book: bk });
      const pairs = [['qTaskIndex', ti], ['qSearch(单号)', sr], ['qPlanSuggest', ps]];
      for (const [nm, r] of pairs) {
        if (nm === 'qSearch(单号)' && mine) ok(r && r.ok, kn + '库管 qSearch 单号查询可用（' + K.msg(r) + '）');
        if (mine) ok(seenB(r, b), kn + '库管 ' + nm + '：' + NAME[b] + '账本账记号在（防全拒假绿）');
        else ok(!seenB(r, b), kn + '库管 ' + nm + '：不出' + NAME[b] + '账记号');
      }
    }
  }
  console.log('— 13/14 客户存货 —');
  for (const [id, kn] of KE) {
    const csu = id === 'o-kh' || id === 'o-kj';
    const chk = (r, nm) => csu ? ok(noPe(r), kn + '库管 ' + nm + '：拒（' + K.msg(r) + '）') : ok(!noPe(r), kn + '库管 ' + nm + '：不被挡（' + K.msg(r) + '）');
    seed(); chk(await call(id, { action: 'exportCustStock', id: 'cja' }), 'exportCustStock');
    seed(); chk(await call(id, { action: 'markCustException', id: 'cjb', type: '资料缺失', note: '备注xx' }), 'markCustException(客户存货)');
    seed(); chk(await call(id, { action: 'returnForMore', id: 'cjc', to: 'customer', type: '资料缺失', note: '备注xx' }), 'returnForMore(客户存货)');
    seed(); chk(await call(id, { action: 'clearCustException', id: 'cjd', note: '已处理' }), 'clearCustException(客户存货)');
  }
  console.log('— 19 通知单／确认／退闻喜库 —');
  for (const [id, kn] of KE) {
    const csu = id === 'o-kh' || id === 'o-kj';
    const chk = (r, nm) => csu ? ok(noPe(r), kn + '库管 ' + nm + '：拒（' + K.msg(r) + '）') : ok(!noPe(r), kn + '库管 ' + nm + '：不被挡（' + K.msg(r) + '）');
    seed(); chk(await call(id, { action: 'confirmCustStock', id: 'cja' }), 'confirmCustStock');
    seed(); chk(await call(id, { action: 'stopNotice', id: 'cjb', how: '电话', who: '张三' }), 'stopNotice');
    seed(); chk(await call(id, { action: 'exportNoticeV2', id: 'cjc' }), 'exportNoticeV2');
    for (const b of FAM) {
      const mine = MINE[id].indexOf(b) >= 0;
      seed();
      const r = await call(id, { action: 'returnForMore', docKind: 'order', id: 'oX' + TAG[b] + '0', to: 'wenxi', type: '资料缺失', note: '备注xx' });
      if (mine) ok(!noPe(r), kn + '→' + NAME[b] + '账 退闻喜库：不被挡（' + K.msg(r) + '）'); else ok(noPe(r), kn + '→' + NAME[b] + '账 退闻喜库：拒（' + K.msg(r) + '）');
    }
  }
  console.log('— 15/16 出库单异常、重拍 —');
  for (const [id, kn] of KE) for (const b of FAM) {
    const mine = MINE[id].indexOf(b) >= 0, t = TAG[b], oid = 'oX' + t + '0';
    const chk = (r, nm) => mine ? ok(!noPe(r), kn + '→' + NAME[b] + '账 ' + nm + '：不被挡（' + K.msg(r) + '）') : ok(noPe(r), kn + '→' + NAME[b] + '账 ' + nm + '：拒（' + K.msg(r) + '）');
    seed(); chk(await call(id, { action: 'markCustException', docKind: 'order', id: oid, type: '资料缺失', note: '备注xx' }), '标出库单异常');
    seed(X => { X.orders.forEach(o => { if (o._id === oid) { o.exception = true; o.prevState = 'wenxi_pending'; } }); });
    chk(await call(id, { action: 'clearCustException', docKind: 'order', id: oid, note: '已处理' }), '解除出库单异常');
    seed(X => { X.orders.forEach(o => { if (o._id === oid) o.retakes = [{ truck: 'FAKE_车' + t, status: 'agreed', reason: 'x', note: 'x' }]; }); });
    chk(await call(id, { action: 'endRetake', docKind: 'order', id: oid, reason: '拍不清' }), '结束重拍');
  }
  console.log('— 17 applyRequest —');
  for (const [id, kn] of KE) for (const b of FAM) {
    const mine = MINE[id].indexOf(b) >= 0;
    seed();
    const r = await call(id, { action: 'applyRequest', orderId: 'oX' + TAG[b] + '0', type: 'edit', reason: '改一下备注', changes: { fields: { remark: 'x' } }, requestId: K.rid('r') });
    if (mine) ok(!noPe(r), kn + '库管 → ' + NAME[b] + '账出库单申请：不被挡（' + K.msg(r) + '）'); else ok(noPe(r), kn + '库管 → ' + NAME[b] + '账出库单申请：拒（' + K.msg(r) + '）');
  }
  K.finish('d7968' + (MUT ? '（反证 ' + MUT + '）' : ''));
})();
