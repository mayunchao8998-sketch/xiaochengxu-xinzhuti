'use strict';
// -*- coding: utf-8 -*-
// d7305 · 问1004-38 指令6 戊2 公差类：盘螺公差内外／磅差损耗（G14）内外／亏损单确认 × 自营／集采／本部
//   每个分支做完：在库、占用、应收回到手算值；调反查器（非库管视角）。只记红不修。
//   反证（一次一个）：MUT=COIL 盘螺容差归零（看板公差内也出磅差）｜MUT=SCALE 磅差提醒关掉（超门槛也不提）｜MUT=LOSS 自营亏损闸关掉（低于成本直接结算）→ 对应分支必红。
//   磅差说明：新流程（带 wbRequired 戳）结算吨数被强制＝实发吨数，G14 触不到；只有老单（无盖章单）按手填吨数结算才会出磅差，故磅差一支把单改成老单形态再开单。
const path = require('path');
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, KEEPER_OWN, CUSTN, PRICE, ACC, probe, ok, note, r3, rid } = D;
const MUT = process.env.MUT || '';
if (MUT === 'COIL') {   // 容差是 speckey 的闭包常量，fifo 加载时解构：清缓存、改导出，再让云函数重新加载
  const root = path.join(__dirname, '..', 'cloudfunctions', 'api');
  delete require.cache[require.resolve(path.join(root, 'fifo.js'))]; delete require.cache[require.resolve(path.join(root, 'speckey.js'))];
  require(path.join(root, 'speckey.js')).COIL_TOL = 0;
}
const MUTS = {
  SCALE: [["if (sd && r.data.voided !== true) {", "if (false && sd && r.data.voided !== true) {"], ["const sd = o.scaleDiff; if (!sd) return;", "const sd = o.scaleDiff; return;"], ["if (g) items.push(Object.assign({}, g, { key: 'g14:'", "if (false && g) items.push(Object.assign({}, g, { key: 'g14:'"]],
  LOSS: [["if (order.stockOwner) return null;", "return null;"]]
};
const rep = MUTS[MUT] ? MUTS[MUT].map(p => ({ from: p[0], to: p[1] })) : [];
const env = K.load(rep), call = env.call;
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
const CN = (b, k) => CUSTN(b) + k;
const msg = r => String((r && (r.msg || (r.ok ? 'ok' : ''))) || '').slice(0, 40);
const outOf = id => (S.orders || []).find(o => o.mode === 'out' && String(o.planId || '') === String(id));
const ordOf = o => (S.orders || []).find(x => String(x._id) === String(o._id));
const extraOf = b => b ? { stockOwner: b, payTerm: 'credit', creditTerms: T1 } : {};
const arOf = (b, k) => (S.ar_entries || []).filter(e => e.customerKey === D.CK(CN(b, k)));
const arSum = (b, k) => arOf(b, k).reduce((n, e) => n + (Number(e.amountFen) || 0), 0);
const DW = { '': 0, [JC]: 0.30, [HQ]: 0.80 }, W = (b, x) => r3(x + DW[b]);
const other = b => FAM.filter(x => x !== b)[0];
const KS = ['盘六', '盘八', '磅a', '磅b', '亏c', '亏1', '亏2', '亏3'];
const C6 = '盘螺Φ6', C8 = '盘螺Φ8', IN6 = { '': 5.000, [JC]: 5.200, [HQ]: 5.400 }, IN8 = { '': 3.000, [JC]: 3.200, [HQ]: 3.400 };
const trk = (b, k, rows) => [{ truckNo: 'FAKE_车' + TAG[b] + k, driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows }];
const rowRebar = (b, w) => ({ cat: '螺纹钢', spec: SPEC, pieces: Math.round(w / 0.02), weight: w, quotePrice: PRICE[b] });
const rowCoil = (b, sp, w) => ({ cat: '盘螺', spec: sp, pieces: 0, weight: w, quotePrice: PRICE[b] });
// 提计划→批准→闻喜库填→库管确认；返回出库单。fillBody 决定填数形式（螺纹钢按件、盘螺按吨）
async function through(b, k, rows, fill, tag) {
  const r = await call(SALES[b], Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: CN(b, k), projectName: 'FAKE_项目' + TAG[b] + k, address: '山西省运城市', trucks: trk(b, k, rows) }, extraOf(b)));
  const pid = r && r.data && r.data.id; ok(r && r.ok === true && !!pid, NAME[b] + '·' + tag + '：业务经理提计划　' + msg(r));
  const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true }); const o = outOf(pid);
  ok(r2 && r2.ok === true && !!o, NAME[b] + '·' + tag + '：领导批准、出库单已生成　' + msg(r2));
  if (!o) return null;
  const x = await call(KEEPER_OWN[b], { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }); if (!(x && x.ok)) o.exported = true;
  const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg'];
  const rf = await call('o-wx', Object.assign({ action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b'), stamp: f('s'), head: f('h'), tail: f('t') }, fill));
  ok(rf && rf.ok === true, NAME[b] + '·' + tag + '：闻喜库填数　' + msg(rf));
  const rc = await call(KEEPER_OWN[b], { action: 'keeperConfirmBill', id: String(o._id) }); ok(rc && rc.ok === true, NAME[b] + '·' + tag + '：库管确认出库　' + msg(rc));
  return o;
}
const fillRebar = w => ({ pieces: [{ spec: SPEC, pieces: Math.round(w / 0.02) }] });
const fillCoil = (sp, w) => ({ weights: [{ spec: sp, weight: w }] });
// 问1147：看板取数口径（同 pages/stock/index.js 结存行）——优先服务端 left，没给才 inW−outW；数值断言不放宽
const dashLeft = r => r3(r.left !== undefined && r.left !== null ? Number(r.left) : (r.inW || 0) - (r.outW || 0));
async function check(b, tag, want) {   // 在库／占用／应收回到手算值
  const bd = await env.board(b, SPEC);
  ok(bd.left === want.left, NAME[b] + '·' + tag + '：螺纹钢在库 ' + bd.left + ' ＝ 手算 ' + want.left);
  ok(bd.fut === 0, NAME[b] + '·' + tag + '：占用 ' + bd.fut + ' ＝ 0');
  if (want.k) { if (b) ok(arSum(b, want.k) === want.arFen, NAME[b] + '·' + tag + '：应收净额 ' + arSum(b, want.k) + ' 分 ＝ 手算 ' + want.arFen + ' 分'); else ok(arOf(b, want.k).length === 0, NAME[b] + '·' + tag + '：自营无应收分录（实 ' + arOf(b, want.k).length + ' 条）'); }
}
async function probeIt(b, k, tag, sig) {   // 问1025／1026：本部账上贸易岗只放行 qStock／qOrders(stockOwner) 两个口，口径出处见 d7300 probe
  const pr = await probe(env, b, Object.assign({ names: [CN(b, k)] }, sig), { twoBooks: true }); const lk = pr.leaks.filter(x => !/库管/.test(x.who));
  ok(lk.length === 0, NAME[b] + '·' + tag + '：反查器（非库管视角）零命中' + (lk.length ? '　' + JSON.stringify(lk.slice(0, 3)) : ''));
}
const rowOf = async (b, sp) => { const r = await call('FAKE_admin', { action: 'qStock', book: b }); return ((r && r.data && r.data.specAgg) || []).find(x => x._id === sp) || {}; };
const bookOrders = b => (S.orders || []).filter(o => String(o.stockOwner || '') === b);
(async () => {
  console.log('\n【d7305】问1004-38 戊2 公差类：盘螺公差／磅差损耗／亏损单' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
  D.seedAll((X, U) => {
    FAM.forEach(b => { const mk = (sp, w) => Object.assign({ _id: 'iC' + sp + TAG[b], code: 'RKC' + sp + TAG[b], mode: 'in', date: '2026-09-04', createTime: new Date('2026-09-04T08:00:00+08:00'), orgUnit: b || TR, verified: true, settleStatus: 'settled', items: [{ cat: '盘螺', spec: sp, grade: 'HRB400E', weight: w, pieces: 0, settled: true, costPrice: PRICE[b] - 600, costAmount: Math.round(w * (PRICE[b] - 600) * 100) / 100 }], totalWeight: w }, b ? { stockOwner: b } : {});
      X.orders.push(mk(C6, IN6[b])); X.orders.push(mk(C8, IN8[b])); });
    X.cust_books = X.cust_books.concat([].concat.apply([], [JC, HQ].map((b, i) => KS.map((k, j) => ({ _id: 'cb7305' + i + j, ownerUnit: b, customerKey: D.CK(CN(b, k)), customerName: CN(b, k), limitFen: 1e9, mgrOpenid: SALES[b] })))));
  });
  const base = {}; for (const b of FAM) base[b] = (await env.board(b, SPEC)).left;
  const used = { '': 0, [JC]: 0, [HQ]: 0 }, rm = {};   // rm：各家后面要查的单
  for (const b of [JC, HQ, '']) {
    rm[b] = {};
    // ── 一、盘螺公差内：出比入多 0.004 吨（≤1‰），不待核、按最后一批进价计入
    { const w = IN6[b], out = r3(w + 0.004);
      const o = await through(b, '盘六', [rowCoil(b, C6, w)], fillCoil(C6, out), '盘螺公差内');
      const rw = await rowOf(b, C6), bd = { left: dashLeft(rw) };   // 问1147：与看板 pages/stock/index.js 取数同口径——服务端给了 left 就用 left，没给才 inW−outW
      ok(bd.left === 0 && rw.left === 0 && !(dashLeft(rw) < 0) && !(Number(rw.over || 0) > 5e-4), NAME[b] + '·公差内：看板在库 ＝ 服务端 left（' + rw.left + '）、无负在库、over ' + (rw.over || 0) + '）');
      ok(bd.left === 0, NAME[b] + '·公差内：盘螺在库 ' + bd.left + ' ＝ 0（出 ' + out + ' 入 ' + w + '，公差内不记负库存）');
      ok(Math.abs((rw.rawOutW || 0) - out) < 5e-4 && !(Math.abs(rw.poundDiff || 0) > 5e-4), NAME[b] + '·公差内：看板记原始出库 ' + (rw.rawOutW) + '、不报磅差（poundDiff ' + (rw.poundDiff || 0) + '）');
      const F = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'fifo.js'));
      const Rf = F.fifoBuild(bookOrders(b), it => ({ amount: +it.costAmount || 0, priced: (+it.costAmount || 0) > 0, settled: it.settled === true }), { attribution: 'booking' });
      const x = o && Rf.outs.filter(q => q.code === o.code)[0];
      ok(x && x.pendMilli === 0 && (x.allocs || []).some(a => a.kind === 'COIL_EXCESS' && a.milli === 4), NAME[b] + '·公差内：引擎不待核、磅差 4 千分之一吨按最后一批进价计入（待核 ' + (x && x.pendMilli) + '）');
      if (b) ok(arSum(b, '盘六') === Math.round(out * PRICE[b] * 100), NAME[b] + '·公差内：应收 ' + arSum(b, '盘六') + ' 分 ＝ 实填 ' + out + ' 吨×' + PRICE[b]); else ok(arOf(b, '盘六').length === 0, NAME[b] + '·公差内：自营无应收分录');
      await check(b, '盘螺公差内后', { left: r3(base[b] - used[b]) });
      if (o) await probeIt(b, '盘六', '盘螺公差内后', { codes: [o.code], nums: [String(out)], docId: o._id }); }
    // ── 二、盘螺公差外：出比入多 0.010 吨（>1‰），超出部分整段待核
    { const w = IN8[b], out = r3(w + 0.010);
      const o = await through(b, '盘八', [rowCoil(b, C8, w)], fillCoil(C8, out), '盘螺公差外');
      const rw = await rowOf(b, C8), bd = { left: dashLeft(rw) };
      ok(bd.left === 0 && rw.left === 0 && !(dashLeft(rw) < 0) && Math.abs(Number(rw.over || 0) - 0.010) < 5e-4, NAME[b] + '·公差外：看板在库 ＝ 服务端 left（' + rw.left + '）、无负在库、over ＝ 磅差 ' + (rw.over || 0));
      ok(bd.left === 0 && Math.abs((rw.poundDiff || 0) - 0.010) < 5e-4, NAME[b] + '·公差外：盘螺在库 ' + bd.left + '、磅差 ' + (rw.poundDiff || 0) + ' ＝ 0.010 吨');
      const F = require(path.join(__dirname, '..', 'cloudfunctions', 'api', 'fifo.js'));
      const Rf = F.fifoBuild(bookOrders(b), it => ({ amount: +it.costAmount || 0, priced: (+it.costAmount || 0) > 0, settled: it.settled === true }), { attribution: 'booking' });
      const x = o && Rf.outs.filter(q => q.code === o.code)[0];
      ok(x && x.pendMilli === 0 && x.okMilli === Math.round(out * 1000) && (x.allocs || []).some(a => a.kind === 'COIL_EXCESS' && a.milli === 10), NAME[b] + '·公差外（问1166 口径）：不待核、超出 10 千分之一吨按最后一批进价计入、已计 ' + Math.round(out * 1000) + '（实 ' + (x && [x.pendMilli, x.okMilli]) + '）');
      if (b) ok(arSum(b, '盘八') === Math.round(out * PRICE[b] * 100), NAME[b] + '·公差外：应收 ' + arSum(b, '盘八') + ' 分 ＝ 实填 ' + out + ' 吨×' + PRICE[b]); else ok(arOf(b, '盘八').length === 0, NAME[b] + '·公差外：自营无应收分录');
      await check(b, '盘螺公差外后', { left: r3(base[b] - used[b]) });
      if (o) await probeIt(b, '盘八', '盘螺公差外后', { codes: [o.code], nums: [String(out)], docId: o._id }); }
    // ── 三、磅差损耗 G14：老单形态（无盖章单）按手填结算吨数开单。内：少 0.3%（门槛 0.5%）；外：少 0.8%
    for (const [k, cut, tag, wantRemind] of [['磅a', 0.003, '磅差内', false], ['磅b', 0.008, '磅差外', true]]) {
      const w = W(b, 1.22), o = await through(b, k, [rowRebar(b, w)], fillRebar(w), tag);
      if (!o) continue;
      const oo = ordOf(o); oo.warehouseBills = []; oo.warehouseBill = null; oo.wbRequired = false; oo.wbKeeperFixed = false;
      const setT = r3(w * (1 - cut));
      const rs = await call(SALES[b], { action: 'issueSaleBill', id: String(o._id), rows: [{ spec: SPEC, weight: setT, price: PRICE[b] }] });
      ok(rs && rs.ok === true, NAME[b] + '·' + tag + '：业务经理开销售结算单（结算 ' + setT + ' 吨 / 出库 ' + w + ' 吨）　' + msg(rs));
      used[b] = r3(used[b] + setT);   // 老单形态下结算吨数会改写明细吨数（旧口径），在库随结算吨数走；观察项
      const sd = ordOf(o).scaleDiff; ok(sd && Math.abs(sd.outT - w) < 5e-4 && Math.abs(sd.setT - setT) < 5e-4, NAME[b] + '·' + tag + '：留下出库／结算吨数事实 ' + JSON.stringify(sd));
      rm[b][k] = o;
      const own = await call(BOSS[b], { action: 'qOrderDoc', id: String(o._id) }); const sr = (own.data && own.data.scaleRemind) || [];
      ok(own.ok === true && (sr.length > 0) === wantRemind, NAME[b] + '·' + tag + '：本单位领导看单 ' + (wantRemind ? '应有' : '不应有') + '磅差提醒（实 ' + sr.length + ' 条）');
      await check(b, tag + '后', { left: r3(base[b] - used[b]) });
      await probeIt(b, k, tag + '后', { codes: [o.code], nums: [String(w), String(setT)], docId: o._id });
    }
    // ── 四、亏损单：对照（不亏）＋亏损（低于成本 100 元/吨）：确认权限、金额不符、退回
    const cost = PRICE[b] - 600, low = PRICE[b] - 700;
    const mk = async (k, tag) => { const w = W(b, 0.50); const o = await through(b, k, [rowRebar(b, w)], fillRebar(w), tag); used[b] = r3(used[b] + w); return { o, w }; };
    const pendOf = o => ordOf(o).lossPending || null;
    { const { o, w } = await mk('亏c', '亏损对照');
      if (o) { const rs = await call(SALES[b], { action: 'settleSale', id: String(o._id), price: PRICE[b] }); ok(rs && rs.ok === true && !pendOf(o), NAME[b] + '·亏损对照：按 ' + PRICE[b] + ' 结算（不低于成本 ' + cost + '）直接结算、无待确认　' + msg(rs)); }
      await check(b, '亏损对照后', { left: r3(base[b] - used[b]), k: '亏c', arFen: Math.round(w * PRICE[b] * 100) }); }
    const lossRound = async (k, tag, doer, extra) => {   // 低价结算→应待确认；返回 {o,w,p}
      const { o, w } = await mk(k, tag); let p = null;
      if (o) { const rs = await call(SALES[b], { action: 'settleSale', id: String(o._id), price: low }); p = pendOf(o);
        ok(!!p, NAME[b] + '·' + tag + '：低于成本（售 ' + low + ' ＜ 成本 ' + cost + '）应进「待领导确认」（口径：本单位领导或 bookAll 可确认）；实 ' + (p ? 'lossPending 已落' : '直接结算，无亏损闸（settleSale ' + msg(rs) + '）')); }
      return { o, w, p };
    };
    { const L = await lossRound('亏1', '亏损①', BOSS[b]);
      if (L.p) {
        for (const [who, nm] of [[BOSS[other(b)], '另一家领导'], ['FAKE_admin', '运维'], [SALES[b], '本单位业务经理'], [ACC.oldBoss, '空单位老领导']]) {
          const rr = await call(who, { action: 'confirmLossSettle', id: String(L.o._id), confirmLossFen: L.p.bookFen }); ok(!(rr && rr.ok) && !!pendOf(L.o), NAME[b] + '·亏损①：' + nm + '确认被拒、仍待确认（' + msg(rr) + '）'); }
        const rbad = await call(BOSS[b], { action: 'confirmLossSettle', id: String(L.o._id), confirmLossFen: (L.p.bookFen || 0) + 1 }); ok(!(rbad && rbad.ok) && !!pendOf(L.o), NAME[b] + '·亏损①：金额对不上被拒（' + msg(rbad) + '）');
        const rg = await call(BOSS[b], { action: 'confirmLossSettle', id: String(L.o._id), confirmLossFen: L.p.bookFen }); ok(rg && rg.ok === true && !pendOf(L.o), NAME[b] + '·亏损①：本单位领导按账面亏损额确认　' + msg(rg)); }
      await check(b, '亏损①后', { left: r3(base[b] - used[b]), k: '亏1', arFen: Math.round(L.w * PRICE[b] * 100) });
      if (L.o) await probeIt(b, '亏1', '亏损①后', { codes: [L.o.code], nums: [String(L.w)], docId: L.o._id }); }
    { const L = await lossRound('亏2', '亏损②', ACC.yang);
      if (L.p) { const rg = await call(ACC.yang, { action: 'confirmLossSettle', id: String(L.o._id), confirmLossFen: L.p.bookFen }); const okv = b !== TR ? true : true; ok(rg && rg.ok === true && !pendOf(L.o), NAME[b] + '·亏损②：bookAll（杨晓锋）确认　' + msg(rg)); }
      await check(b, '亏损②后', { left: r3(base[b] - used[b]), k: '亏2', arFen: Math.round(L.w * PRICE[b] * 100) });
      if (L.o) await probeIt(b, '亏2', '亏损②后', { codes: [L.o.code], nums: [String(L.w)], docId: L.o._id }); }
    { const L = await lossRound('亏3', '亏损③', BOSS[b]);
      if (L.p) { const rb = await call(BOSS[b], { action: 'confirmLossSettle', id: String(L.o._id), back: true }); ok(rb && rb.ok === true && !pendOf(L.o) && ordOf(L.o).saleSettleStatus !== 'settled', NAME[b] + '·亏损③：领导退回业务经理、不结算、待确认清掉　' + msg(rb)); }
      await check(b, '亏损③后', { left: r3(base[b] - used[b]) });
      if (L.o) await probeIt(b, '亏3', '亏损③后', { codes: [L.o.code], nums: [String(L.w)], docId: L.o._id }); }
  }
  // ── 五、磅差提醒可见范围：本单位领导只见本账；bookAll／公司领导／运维见全部；别家领导看单被拒
  const own = { '': ACC.tradeBoss, [JC]: BOSS[JC], [HQ]: BOSS[HQ] };
  const codesOf = r => ((r.data && r.data.items) || []).filter(i => i.id === 'g14').map(i => String(i.code || i.orderCode || i.title || '') + '|' + JSON.stringify(i)).join('#');
  for (const [who, nm, seeBooks] of [[own[JC], '集采领导', [JC]], [own[HQ], '本部领导', [HQ]], [own[''], '贸易分公司领导', ['']], [ACC.topBoss, '公司领导', ['']], [ACC.yang, '杨晓锋', ['']], ['FAKE_admin', '运维', ['']]]) {   // 问1305-148：问1300-01／05 qRemind 不带 book＝自营账，公司领导、杨晓锋、运维只见自营那单（原「看全部」已被按账收窄取代）；集采、本部领导固定本单位账
    const r = await call(who, { action: 'qRemind' }); const txt = codesOf(r);
    for (const b of [JC, HQ, '']) { const c = rm[b]['磅b'] && rm[b]['磅b'].code, c0 = rm[b]['磅a'] && rm[b]['磅a'].code; const see = c && txt.indexOf(c) >= 0, see0 = c0 && txt.indexOf(c0) >= 0;
      ok(!!see === (seeBooks.indexOf(b) >= 0), nm + ' 看「' + NAME[b] + '」磅差外那单的提醒：' + (seeBooks.indexOf(b) >= 0 ? '应见' : '不应见') + '（实 ' + (see ? '见' : '未见') + '）');
      ok(!see0, nm + ' 看「' + NAME[b] + '」磅差内那单：不应有提醒（实 ' + (see0 ? '有' : '无') + '）'); }
    const rr = await call(who, { action: 'qOrderDoc', id: String(rm[other(JC)]['磅b']._id) });   // 另一家（本部）那张单
    if (seeBooks.indexOf(other(JC)) < 0) ok(!rr.ok, nm + ' 直接看别家（' + NAME[other(JC)] + '）磅差单：被拒（实 ' + (rr.ok ? '看到了' : msg(rr)) + '）'); }
  note('G14 的 scaleDiff 扫描本身没有 stockOwner 过滤，隔离靠 orgUnit／unitScope：上面按人看到的范围就是实测。');
  K.finish('d7305' + (MUT ? '（反证 MUT=' + MUT + '）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
