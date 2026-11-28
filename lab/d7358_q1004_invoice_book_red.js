// -*- coding: utf-8 -*-
// d7358 · 问1004-39 发票（invcheck 库存自检、invdraft 开票申请草稿，及销项发票识别后配单读口）只见本账
//   入口：①qInvCheck＝api/index.js:20985（闸 me.role==='admin'）读 invcheck.js 自检记录（定时 Timer 写：api/index.js:20590→invcheck.js compute，自营池／寄存池分池，refs 挂差异单号）
//         ②qInvDraft＝api/index.js:11343（isSales、getAllOrders、salesScope／inUnit 过滤）→ invdraft.js groups（eligible 滤 !stockOwner）
//         ③销项发票识别后配单：settle 函数识别只回 {票号,日期,价税合计,购方抬头}（settle/index.js:1809～1881、2127 invHeadInfo），配单靠 api 的
//           qSaleUninvoiced(:11238)、qSaleInvoiceDone(:11273，回购方 CN.custOf)、markSaleInvoiceBatch(:11296)、submitInvApply(:11361)——识别出别家抬头（集采、本部的客户名）时这些回包不得带别家往来
//   哨兵：自营 1111.111、集采 7777.777、本部 8888.888、合计 17777.776（记号 ZZS/ZZJ/ZZH、客户名 CUZZx、规格、车牌同判）
//   断言：A 各岗位 qInvDraft／qSaleUninvoiced／qSaleInvoiceDone／qInvCheck 回包只许本家哨兵（集采人只集采、本部人只本部、其余只自营；运维 qInvCheck 另列）；
//        B 自营业务经理带别家抬头（购方＝集采客户名、本部客户名）、伪造 stockOwner／book／buyer／party 参数调草稿与未开票：不带别家往来；
//        C markSaleInvoiceBatch／submitInvApply 带他家单号：全跳过、不写 inv_apply、回包无他家往来；
//        D qInvCheck：非运维全拒且无哨兵；运维自营池逐字等于「只留自营单」基线，refs 里 pool=self 的差异单号只自营；寄存池（集采＋本部合并成一池）出的是什么另记；
//        E 夹具有效：运维 qInvCheck 非空、自营业务经理草稿出自营哨兵
//   审核裁（11-13）：invcheck 须把集采、本部分池并标明账本（-92，运维也算）；公司领导（非 bookAll）发票列表混三本账判红（-90）；运维、杨晓锋档发票列表不标账本判红（-94）
//   bookAll（杨晓锋档）：qInvCheck 只给运维、qInvDraft 只给业务经理／运维（isSales），入口不对其开放——只断言它被拒且无哨兵，不做正向对照。
//   反证（D7358_MUT，只在 lab 内改读入的源码文本，不落盘）：M1＝撤 invdraft eligible 的 !stockOwner；M2＝撤 qInvCheck 运维闸；M3＝撤 qInvDraft 的 inUnit 过滤；
//        M4＝撤 invcheck.compute 的自营／寄存分池；M5＝撤 qSaleUninvoiced 的 inUnit 过滤；M6＝撤 qSaleUninvoiced 的 salesScope 过滤；M7＝M1＋M3＋M5＋M6
//   现状／反证结果／疑似／没验到：见交回回执（运行后抄原文）。
'use strict';
const MUT = Number(process.env.D7358_MUT || 0);
const API = 'cloudfunctions/api/index.js', IVD = 'cloudfunctions/api/invdraft.js', IVC = 'cloudfunctions/api/invcheck.js';
const M1 = [IVD, "&& !o.stockOwner && (o.mode === 'out'", "&& (o.mode === 'out'"];
const M2 = [API, "if (!isActive(me) || me.role !== 'admin') return fail(NOPE_MSG);\n  const d = await INVC.detail", "if (!isActive(me)) return fail(NOPE_MSG);\n  const d = await INVC.detail"];
const M3 = [API, "    .filter(function (o) { return inUnit(me, o); });\n  const applied = await invAppliedIds(me);", "  ;\n  const applied = await invAppliedIds(me);"];
const M4 = [IVC, "const inP = function (o) { return P.key === 'self' ? !ownerOf(o) : !!ownerOf(o); };", "const inP = function (o) { return true; };"];
const M5 = [API, "    .filter(function (o) { return inUnit(me, o); });   // 2026-09-23 返修 I3", "    ;   // 2026-09-23 返修 I3"];
const M6 = [API, "    .filter(function (o) { return !salesScope(me) || ownsSales(me, o); })   // 按人隔离（09-09）", "    // 反证撤"];
const C = require('./d7351_q1004_39_common');
C.installMut({ 1: [M1], 2: [M2], 3: [M3], 4: [M4], 5: [M5], 6: [M6], 7: [M1, M3, M5, M6] }, MUT);
const { L, S, as, H, J, TOK, NM, seed: seed0, seen, ok, finish, monthStart, bjToday } = C;
const api = L.load('cloudfunctions/api/index.js');
const DAY = monthStart(), NEXT = new Date(Date.parse(DAY + 'T00:00:00Z') + 86400e3).toISOString().slice(0, 10);
const NOW = Date.parse(NEXT + 'T03:10:00+08:00');
const js = x => JSON.stringify(x === undefined ? null : x);
function seed(selfOnly) {
  seed0();
  S.users.push({ _id: 'u-wx', _openid: 'o-wx', name: '人wx', role: 'wenxi', status: 'active', phoneVerified: true });
  S.orders.forEach(o => {
    const t = TOK[o.stockOwner || ''];
    if (o.mode === 'out') {
      o.party = 'CU' + t; o.salesOpenid = o.salesOpenid || ({ ZZS: 'o-sb', ZZJ: 'o-sj', ZZH: 'o-sh' })[t];
      o.saleSettleStatus = 'settled'; o.saleInvoiceStatus = 'none';
    }
  });
  // 再各造一张已回填销项发票的出库单（购方＝该家客户名），qSaleInvoiceDone 用
  const extra = [];
  S.orders.filter(o => o.mode === 'out').forEach(o => {
    const t = TOK[o.stockOwner || ''];
    extra.push(Object.assign(JSON.parse(JSON.stringify(o)), { _id: 'v' + t, code: 'CKV' + t, saleInvoiceStatus: 'invoiced', saleInvoiceNo: 'FPV' + t, saleInvoiceDate: DAY, saleInvoiceTotal: 5000, createTime: new Date(DAY + 'T08:00:00+08:00') }));
  });
  S.orders = S.orders.concat(extra);
  // 自检的「上次之后补录进更早日期」的单：自营、集采、本部各一张（刚录入），让三池都出差异单号
  [['', 'S'], [J, 'J'], [H, 'H']].forEach(([ow, k]) => {
    const t = TOK[ow];
    S.orders.push(Object.assign({}, S.orders.find(x => x.mode === 'in' && (x.stockOwner || '') === ow && /^j/.test(x._id) === false && x._id.indexOf('v') !== 0) || {}, { _id: 'late' + t, code: 'RKLATE' + t, date: new Date(Date.parse(DAY + 'T00:00:00Z') - 86400e3).toISOString().slice(0, 10), createTime: new Date(NOW - 5 * 3600e3), voided: false,
      items: [{ spec: 'HRB400E-12', weight: 3, pieces: 0 }], totalWeight: 3 }));
  });
  S.inv_apply = []; const PD = new Date(Date.parse(DAY + 'T00:00:00Z') - 86400e3).toISOString().slice(0, 10);
  S.inv_selfcheck = [{ _id: PD, day: PD, status: 'ok', createdAt: NOW - 24 * 3600e3, pools: { self: { close: 0 }, consign1: { close: 0 }, consign2: { close: 0 } } }];
  if (selfOnly) S.orders = S.orders.filter(o => !o.stockOwner);
}
async function timer() { as(''); try { return await api.main({ Type: 'Timer', now: NOW }); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
async function call(oid, a, extra) { as(oid); try { return await api.main(Object.assign({ action: a }, extra || {})); } catch (e) { return { ok: false, thrown: String(e.message) }; } }
const ID = { 'o-a': '运维', 'o-bb': '贸易分公司领导', 'o-yx': '杨晓锋档(bookAll)', 'o-gl': '公司领导', 'o-e0': '空单位老领导', 'o-sb': '自营业务经理', 'o-pb': '自营物采', 'o-kb': '自营库管',
  'o-sj': '集采业务经理', 'o-pj': '集采物采', 'o-kj': '集采库管', 'o-bj': '集采领导', 'o-sh': '本部业务经理', 'o-ph': '本部物采', 'o-kh': '本部库管', 'o-bh': '本部领导', 'o-g': '客户', 'o-wx': '闻喜库', 'o-nobody': '未登录' };
const OWN = { 'o-sj': '集采', 'o-pj': '集采', 'o-kj': '集采', 'o-bj': '集采', 'o-sh': '本部', 'o-ph': '本部', 'o-kh': '本部', 'o-bh': '本部' };
const READS = [['qInvDraft', {}], ['qSaleUninvoiced', {}], ['qSaleInvoiceDone', {}], ['qInvCheck', { day: DAY }]];
(async () => {
  console.log('\n【d7358】问1004-39 发票 invcheck／invdraft 只见本账' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // 基线：只留自营单的库，跑一次自检
  seed(true); await timer();
  const BASE = (S.inv_selfcheck || []).find(x => x._id === DAY);
  seed(false); const tr = await timer();
  const REC = (S.inv_selfcheck || []).find(x => x._id === DAY);
  ok(!!BASE && !!REC, 'E 夹具有效：定时自检写出 ' + DAY + ' 的记录（基线、全库各一条；' + js(tr && (tr.thrown || tr.ok)) + '）');
  ok(REC && REC.pools && REC.pools.self.inW > 0 && REC.pools.consign1.inW > 0 && REC.pools.consign2.inW > 0 && REC.refs.some(r => r.pool === 'self') && REC.refs.some(r => r.pool === 'consign1') && REC.refs.some(r => r.pool === 'consign2'), 'E 夹具有效：自营池、集采池、本部池都有数、三池都有差异单号');
  console.log('  ℹ 自检记录 pools=' + js(REC && REC.pools) + ' refs=' + js(REC && REC.refs && REC.refs.map(x => x.pool + ':' + x.code)) + ' 基线 refs=' + js(BASE && BASE.refs && BASE.refs.map(x => x.pool + ':' + x.code)));
  const R = {};
  for (const oid of Object.keys(ID)) { R[oid] = {}; for (const [a, ex] of READS) R[oid][a] = await call(oid, a, ex); }
  const e1 = R['o-sb'].qInvDraft;
  ok(e1 && e1.ok && js(e1).indexOf('CUZZS') >= 0, 'E 夹具有效：自营业务经理 qInvDraft 出自营客户名（非空转）');
  ok(R['o-sb'].qSaleInvoiceDone.ok && js(R['o-sb'].qSaleInvoiceDone).indexOf('CUZZS') >= 0, 'E 夹具有效：自营业务经理 qSaleInvoiceDone 出自营购方');
  // A 各岗位每个发票读口：只许本家哨兵（运维 qInvCheck 另列 D）
  for (const oid of Object.keys(ID)) {
    const own = OWN[oid] || '自营';
    for (const [a] of READS) {
      if (oid === 'o-a' && a === 'qInvCheck') continue;
      if (['o-a', 'o-yx', 'o-gl'].indexOf(oid) >= 0 && a !== 'qInvCheck') {
        const rr = R[oid][a], vs = seen(js(rr)), rows = Array.isArray(rr && rr.data) ? rr.data : (rr && rr.data && Array.isArray(rr.data.groups) ? [].concat.apply([], rr.data.groups.map(g => g.rows || [])) : []);   // 问1004-94：qInvDraft 回包是 {groups:[{party,rows}]}，行在 groups[].rows
        if (oid === 'o-yx' && a === 'qInvDraft') { ok(!(rr && rr.ok), 'A 杨晓锋档(bookAll) qInvDraft 入口不对其开放（isSales 只给业务经理、运维；同 D 组断言，无列表可标账本）'); continue; }
        if (oid === 'o-gl') ok(vs.length <= 1, 'A 公司领导（非 bookAll） ' + a + ' 一个列表不得混三本账（审核裁 -90；实出 ' + js(vs) + '）');
        else ok(rows.length > 0 && rows.every(x => x && (x.book || x.bookName || x.账本)), 'A ' + ID[oid] + ' ' + a + ' 列表每行标明账本（审核裁 -94：混列表时不标账本判红；实出账本 ' + js(vs) + '，带账本标记的行 ' + rows.filter(x => x && (x.book || x.bookName || x.账本)).length + '/' + rows.length + '）');
        continue; }
      const bad = seen(js(R[oid][a])).filter(v => v !== own);
      ok(!bad.length, 'A ' + ID[oid] + ' ' + a + ' 回包只许出' + own + '哨兵（漏：' + bad.join('＋') + '；ok=' + (R[oid][a] && R[oid][a].ok) + '）');
    }
  }
  console.log('  ℹ 运维 qSaleUninvoiced／qInvDraft／qSaleInvoiceDone 出：' + ['qSaleUninvoiced', 'qInvDraft', 'qSaleInvoiceDone'].map(a => a + '→' + js(seen(js(R['o-a'][a])))).join('；') + '（运维全功能，信息行）');
  // B 识别出别家抬头：伪造参数调草稿、未开票
  for (const ex of [{ buyer: 'CUZZJ', party: 'CUZZJ' }, { buyer: 'CUZZH', stockOwner: H }, { party: 'CUZZJ', stockOwner: J, book: J, owner: J }, { buyer: 'CUZZH', book: H, unit: H }]) {
    for (const a of ['qInvDraft', 'qSaleUninvoiced', 'qSaleInvoiceDone']) {
      const r = await call('o-sb', a, ex), bad = seen(js(r)).filter(v => v !== '自营');
      ok(!bad.length, 'B 自营业务经理带别家抬头 ' + js(ex) + ' 调 ' + a + ' 回包无别家往来（漏：' + bad.join('＋') + '）');
    }
  }
  // C 带他家单号提交：全跳过、不写 inv_apply
  const nApply0 = (S.inv_apply || []).length;
  for (const [oid, ids] of [['o-sb', ['oZZJ', 'oZZH', 'vZZJ', 'vZZH']], ['o-sj', ['oZZS', 'oZZH']], ['o-sh', ['oZZS', 'oZZJ']]]) {
    const r1 = await call(oid, 'submitInvApply', { ids }), r2 = await call(oid, 'markSaleInvoiceBatch', { ids, no: 'FPX', date: DAY, amount: 1 });
    ok(!(r1 && r1.ok), 'C ' + ID[oid] + ' submitInvApply 带他家单号被拒（' + String(r1 && (r1.msg || r1.thrown)).slice(0, 24) + '）');
    ok(r2 && !r2.ok && r2.msg === '无权限或不存在', 'C ' + ID[oid] + ' markSaleInvoiceBatch 带他家单号：问1081-12 起整笔拒（与不存在同一句），不回 ok n:0（' + js(r2 && (r2.msg || r2.thrown)) + '）');
    ok(!seen(js(r1) + js(r2)).length, 'C ' + ID[oid] + ' 两个提交的回包都不带任何哨兵');
  }
  ok((S.inv_apply || []).length === nApply0, 'C 他家单号提交后 inv_apply 没新增');
  ok(S.orders.filter(o => o.saleInvoiceNo === 'FPX').length === 0, 'C 他家单号提交后没有任何单被回填成 FPX');
  // D qInvCheck
  for (const oid of Object.keys(ID)) {
    if (oid === 'o-a') continue;
    const r = R[oid].qInvCheck, s = js(r);
    ok(!(r && r.ok && r.data && r.data.pools) && !seen(s).length, 'D ' + ID[oid] + ' qInvCheck 被拒且无哨兵（' + String(r && (r.msg || r.thrown)).slice(0, 18) + '）');
  }
  const ra = R['o-a'].qInvCheck;
  ok(ra && ra.ok && ra.data && ra.data.pools, 'D 运维 qInvCheck 能读');
  if (ra && ra.ok && BASE) {
    const sp = ra.data.pools.find(p => p.key === 'self') || {};
    ok(js(sp) === js(Object.assign({ key: 'self' }, BASE.pools.self)), 'D 运维自营池逐字等于只留自营单基线（全库 ' + js(sp).slice(0, 90) + '）');
    const refSelf = ra.data.refs.filter(x => x.pool === 'self'), baseSelf = BASE.refs.filter(x => x.pool === 'self');
    ok(js(refSelf) === js(baseSelf), 'D 运维 refs 里自营池差异单号逐字等于基线（' + js(refSelf.map(x => x.code)) + '）');
    ok(!seen(js(Object.assign({}, ra.data, { pools: ra.data.pools.filter(p => p.key === 'self'), refs: refSelf }))).filter(v => v !== '自营').length, 'D 运维 自营池＋自营差异单号整串不含集采、本部、合计');
    const dp = ra.data.pools.find(p => p.key === 'deposit') || {};
    const hasBoth = ra.data.refs.filter(x => x.pool === 'deposit').some(x => /ZZJ/.test(x.code)) && ra.data.refs.filter(x => x.pool === 'deposit').some(x => /ZZH/.test(x.code));
    ok(!(Number(dp.inW) > 0 && hasBoth), 'D 寄存池没有把集采、本部合并成一池相加（实际寄存池 入' + dp.inW + '吨、差异单号同池含集采＋本部＝' + hasBoth + '；三本账任何地方不相加）');
    const poolsT = ra.data.pools || [], dRefs = ra.data.refs.filter(x => x.pool !== 'self');
    ok(poolsT.some(p => /集采/.test(js(p))) && poolsT.some(p => /物资贸易总部|本部/.test(js(p))), 'D 运维 qInvCheck 把集采、本部分池并标明账本（审核裁 -92；实际池：' + js(poolsT.map(p => p.key + ':' + p.name)) + '）');
    ok(dRefs.length > 0 && dRefs.every(x => x.book || x.owner || x.stockOwner), 'D 运维 qInvCheck 非自营池差异单号每条标明账本（实出 ' + dRefs.length + ' 条，带账本标记 ' + dRefs.filter(x => x.book || x.owner || x.stockOwner).length + ' 条）');
    ok(!seen(js(ra.data)).filter(v => v === '合计').length, 'D 运维 qInvCheck 整串不含三家合计哨兵 17777.776');
  }
  const yx = R['o-yx'];
  ok(!(yx.qInvCheck && yx.qInvCheck.ok) && !(yx.qInvDraft && yx.qInvDraft.ok), 'D 杨晓锋档 qInvCheck、qInvDraft 入口不对其开放（bookAll 无正向对照，只断言拒）');
  finish('d7358');
})();
