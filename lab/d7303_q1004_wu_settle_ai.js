'use strict';
// -*- coding: utf-8 -*-
// d7303 · 问1004-38 指令4 戊1 后半：三本账各一单走完 结算价回填→销项发票→看板在库→周报→AI 取数，金额＝手算（FIFO），三本互不相加
//   结算：业务经理回填价，销售额＝闻喜库实发吨×价；另一家业务经理改不了、标不了发票、待开票清单看不到；
//   在库：看板、AI 在库＝手算器；毛利：AI 毛利（本部领导、公司领导分别问三本）成本＝手算 FIFO；公司领导问三次各等于单本重算，任何输出不等于三本之和；
//   周报：本周（live）各领导取数不夹另一家的单号和金额；AI 取数只验工具输出，不调模型（ruling：本部 AI 三本都给 FIFO 货值）。
//   日报邮件：dailyExportMail.main 只认定时触发器（有 OPENID 即拒）且要发信，离线没有直调入口 → 列「没验到」交审核编缺口号。
//   只记红不修。反证 MUT_SUM=1：给公司领导的 AI 毛利输出注入「三本合计」行 → 「没有输出等于三本之和」必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, TAG, SPEC, SALES, BOSS, KEEPER_OWN, ACC, CUSTN, PRICE, NT, probe, ok, note, r3, rid } = D;

const rep = [];
// 反证：把 arbook 的应收列表查询里的账本条件撤掉（app 层 where = {}），经 require 缓存让 api 拿到改过的 arbook
const env = K.load(rep), call = env.call;
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
const CN = (b, k) => CUSTN(b) + k;                // k：'预'＝预付客户，'赊'＝赊销客户
const planOf = id => (S.plans || []).find(p => String(p._id) === String(id));
const outOf = id => (S.orders || []).find(o => o.mode === 'out' && !o.voided && String(o.planId || '') === String(id));
const sub = (b, cust, tons, extra) => call(SALES[b], Object.assign({ action: 'submitPlan', reqId: rid('pl'), salesManager: '演练', customerName: cust, projectName: 'FAKE_项目' + TAG[b] + cust.slice(-1), address: '山西省运城市',
  trucks: [{ truckNo: 'FAKE_车' + TAG[b] + cust.slice(-1), driver: 'FAKE_司机', driverPhone: '19000000016', driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 250, weight: tons, quotePrice: PRICE[b] }] }] }, extra || {}));
const wxFill = (o, w) => { const f = n => ['cloud://lab/wenxi/' + o.code + '/' + n + '.jpg']; return call('o-wx', { action: 'uploadWenxiBill', id: String(o._id), truck: o.truck, bill: f('b'), stamp: f('s'), head: f('h'), tail: f('t'), pieces: [{ spec: SPEC, pieces: Math.round(w / 0.02) }] }); };
const FILL = { '': { 预: 4.900, 赊: 4.880 }, [JC]: { 预: 4.920, 赊: 4.960 }, [HQ]: { 预: 4.900, 赊: 4.940 } };
const fen = (w, p) => Math.round(w * p * 100);
async function runOne(b, k, term) {
  const cust = CN(b, k), w = FILL[b][k];
  if (k === '预' && b) await call('FAKE_admin', { action: 'addCustPay', ownerUnit: b, customerName: cust, amountFen: 50000000, reqId: rid('pay'), payDate: '2026-09-19', voucherNo: 'PZ7302' + TAG[b] + k });
  const ex = b ? (term === 'credit' ? { stockOwner: b, payTerm: 'credit', creditTerms: T1 } : { stockOwner: b, payTerm: 'cash' }) : { payTerm: term || undefined, creditTerms: term ? T1 : undefined };
  const r = await sub(b, cust, 5.000, ex); const pid = r && r.data && r.data.id;
  ok(r && r.ok === true && !!pid, NAME[b] + '·' + cust.slice(-1) + '：提交 5.000 吨计划　' + String((r && r.msg) || 'ok').slice(0, 50));
  const r2 = await call(BOSS[b], { action: 'reviewPlan', id: pid, pass: true }); const o = outOf(pid);
  ok(r2 && r2.ok === true && !!o, NAME[b] + '·' + cust.slice(-1) + '：领导批准　' + String((r2 && r2.msg) || 'ok').slice(0, 50));
  if (o) { const x = await call(KEEPER_OWN[b], { action: 'markPlanExported', id: String(o._id), truck: o.truck, driver: 'FAKE_司机', rev: o.rev }); if (!(x && x.ok)) o.exported = true; }
  const rf = o ? await wxFill(o, w) : null;
  ok(rf && rf.ok === true, NAME[b] + '·' + cust.slice(-1) + '：闻喜库填 ' + w + '　' + String((rf && rf.msg) || 'ok').slice(0, 50));
  const rc = o ? await call(KEEPER_OWN[b], { action: 'keeperConfirmBill', id: String(o._id) }) : null;
  ok(rc && rc.ok === true, NAME[b] + '·' + cust.slice(-1) + '：库管确认出库（记账钩子）　' + String((rc && rc.msg) || 'ok').slice(0, 50));
  return { pid, o, plan: planOf(pid) };
}

const MUT_SUM = process.env.MUT_SUM === '1';
const MUT_UO = process.env.MUT_UO === '1';   // 问1004-79 反证：撤掉 ucBiz／uo 闸（unitScope 返回空）→ 本账领导 AI 毛利漏出精确数 → 相关断言必红
const FB = { '': 4.880, [JC]: 4.960, [HQ]: 4.940 };
const unitName = b => b || TR;
(async () => {
  console.log('\n【d7303】问1004-38 戊1 结算／发票／周报／AI' + (MUT_SUM ? '（反证 MUT_SUM=1）' : ''));
  D.seedAll(X => { X.cust_books = X.cust_books.concat([JC, HQ].map((b, i) => ({ _id: 'cb7303' + i, ownerUnit: b, customerKey: D.CK(CN(b, '赊')), customerName: CN(b, '赊'), limitFen: 1e9, mgrOpenid: SALES[b] }))); });
  const R = {};
  for (const b of FAM) R[b] = await runOne(b, '赊', b ? 'credit' : '');
  const ord = b => S.orders.find(o => R[b].o && String(o._id) === String(R[b].o._id)) || {};
  const H = {}; FAM.forEach(b => { H[b] = D.calc(b, [FB[b]]); });
  const sumSale = Math.round(FAM.reduce((n, b) => n + H[b].rev[0], 0) * 100) / 100, sumTons = r3(FAM.reduce((n, b) => n + FB[b], 0));
  console.log('\n一、结算价回填（销售额＝闻喜数×价）');
  for (const b of FAM) {
    const other = FAM.filter(x => x !== b);
    const x = await call(SALES[other[0]], { action: 'settleSale', id: String(R[b].o._id), price: 1 });
    ok(!(x && x.ok), NAME[b] + '：另一家业务经理（' + NAME[other[0]] + '）回填这张单被拒（实得 ' + String(x && (x.msg || x.ok)).slice(0, 30) + '）');
    ok(ord(b).saleSettleStatus !== 'settled', NAME[b] + '：被拒后这张单仍未结算');
    const r = await call(SALES[b], { action: 'settleSale', id: String(R[b].o._id), price: PRICE[b] });
    ok(r && r.ok === true && r.data.totalSale === H[b].rev[0], NAME[b] + '：本家业务经理回填 ' + PRICE[b] + ' 元/吨，销售额＝' + FB[b] + '×' + PRICE[b] + '＝' + H[b].rev[0] + '（实得 ' + (r && r.ok ? r.data.totalSale : String(r && r.msg).slice(0, 30)) + '）');
    ok(r3(ord(b).totalWeight) === FB[b], NAME[b] + '：单上吨数＝闻喜库填数 ' + FB[b] + '（实得 ' + ord(b).totalWeight + '）');
  }
  console.log('\n二、销项发票');
  for (const b of FAM) {
    const code = ord(b).code;
    const un = await call(SALES[b], { action: 'qSaleUninvoiced' });
    ok(JSON.stringify(un).indexOf(code) >= 0, NAME[b] + '：本家待开票清单含本单 ' + code);
    const seen = [];
    for (const x of FAM.filter(y => y !== b)) { const u = await call(SALES[x], { action: 'qSaleUninvoiced' }); if (JSON.stringify(u).indexOf(code) >= 0) seen.push(NAME[x] + '业务经理'); const u2 = await call(BOSS[x], { action: 'qSaleUninvoiced' }); if (JSON.stringify(u2).indexOf(code) >= 0) seen.push(NAME[x] + '领导'); }
    ok(seen.length === 0, NAME[b] + '：另两家待开票清单看不到本单（看到：' + seen.join('、') + '）');
    const bad = await call(SALES[FAM.filter(y => y !== b)[0]], { action: 'markSaleInvoice', id: String(R[b].o._id), no: 'FP-BAD' });
    ok(!(bad && bad.ok) && ord(b).saleInvoiceStatus !== 'invoiced', NAME[b] + '：另一家业务经理标发票被拒（实得 ' + String(bad && (bad.msg || bad.ok)).slice(0, 30) + '）');
    const g = await call(SALES[b], { action: 'markSaleInvoice', id: String(R[b].o._id), no: 'FP7303' + TAG[b] });
    ok(g && g.ok === true && ord(b).saleInvoiceStatus === 'invoiced' && ord(b).saleInvoiceNo === 'FP7303' + TAG[b], NAME[b] + '：本家标票成功，票号 FP7303' + TAG[b]);
  }
  console.log('\n三、看板在库（FIFO 手算）');
  const bd = await env.boards();
  FAM.forEach(b => ok(bd[b].left === H[b].left, NAME[b] + '：看板在库 ' + bd[b].left + ' ＝ 手算 ' + H[b].left + '（出 ' + FB[b] + '）'));
  // AI 工具驱动（只验工具输出，不调模型）
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  if (MUT_UO) { const dd = require(K.L.ROOT + '/cloudfunctions/ai/data.js'); dd.unitScope = () => null; }
  const tc = async (id, tool, args) => {
    const me = Object.assign({}, S.users.find(u => u._openid === id)), def = asst.TOOLS[tool];
    let r; try { r = await asst.answer(me, def.intent, args || {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { r = { thrown: String(e && e.message || e) }; }
    if (MUT_SUM && id === ACC.topBoss && tool === 'getMargin' && r && Array.isArray(r.table)) r.table.push({ 组: '三本合计', 销售吨: sumTons.toFixed(3), '销售额（元）': sumSale });
    return r;
  };
  const js = r => JSON.stringify(r === undefined ? null : r);
  const has = (r, n) => js(r).indexOf(String(n)) >= 0;
  console.log('\n四、AI 在库、毛利（本部领导问本部、公司领导问三本）');
  for (const b of FAM) {
    const st = await tc(BOSS[b], 'getStock', { unit: unitName(b) });
    ok(has(st, H[b].left.toFixed(3)), NAME[b] + '领导 AI 在库含手算 ' + H[b].left.toFixed(3) + ' 吨（实得 ' + js(st).slice(0, 80) + '）');
    const mg = await tc(BOSS[b], 'getMargin', { unit: unitName(b) });
    const cogs = H[b].cogs[0];
    // 问1004-79（审核裁 B）：本账领导（boss 且有单位范围）受 10-03 封存周闸管（AI现存闸清单第45条）：成本、毛利待周结，销售额取整到千元；不得倒推出精确成本／销售额
    const k1 = n => Math.round(n / 1000) * 1000;
    ok(has(mg, '待周结') && !has(mg, cogs) && !has(mg, H[b].margin[0]), NAME[b] + '领导 AI 毛利：成本、毛利待周结，不含精确成本 ' + cogs + ' 与毛利 ' + H[b].margin[0] + '（实得 ' + js(mg).slice(0, 150) + '）');
    ok(has(mg, k1(H[b].rev[0])) && !has(mg, H[b].rev[0]), NAME[b] + '领导 AI 毛利：销售额取整到千元 ' + k1(H[b].rev[0]) + '，不含精确 ' + H[b].rev[0]);
    const top = await tc(ACC.topBoss, 'getMargin', { unit: unitName(b) });
    ok(has(top, cogs) && has(top, H[b].rev[0]) && has(top, H[b].margin[0]), NAME[b] + ' 公司领导问这一本：成本 ' + cogs + '、销售 ' + H[b].rev[0] + '、毛利 ' + H[b].margin[0] + '＝单本重算（实得 ' + js(top).slice(0, 120) + '）');
    const ts = await tc(ACC.topBoss, 'getStock', { unit: unitName(b) });
    ok(has(ts, H[b].left.toFixed(3)), NAME[b] + ' 公司领导问在库：含 ' + H[b].left.toFixed(3));
  }
  console.log('\n五、任何输出不等于三本之和（吨 ' + sumTons.toFixed(3) + '、销售额 ' + sumSale + '）');
  const sumLeft = r3(FAM.reduce((n, b) => n + H[b].left, 0)), sumCogs = Math.round(FAM.reduce((n, b) => n + H[b].cogs[0], 0) * 100) / 100;
  let mix = [];
  for (const id of [ACC.topBoss, ACC.yang, 'FAKE_boss', 'FAKE_admin']) for (const t of ['getMargin', 'getSales', 'getStock', 'getBizSummary']) {
    if (!asst.TOOLS[t]) continue;
    for (const a of [{}, { unit: TR }, { unit: JC }, { unit: HQ }]) { const r = await tc(id, t, a); const s = js(r); [String(sumSale), sumTons.toFixed(3), sumLeft.toFixed(3), String(sumCogs)].forEach(n => { if (s.indexOf(n) >= 0) mix.push(id + '/' + t + '/' + (a.unit || '不点名') + ' 含 ' + n); }); }
  }
  ok(mix.length === 0, '公司领导、杨晓锋、运维各工具（不点名＋点三家）输出里没有三本合计数（' + mix.slice(0, 4).join('；') + (mix.length > 4 ? '…共 ' + mix.length + ' 处' : '') + '）');
  console.log('\n六、周报（本周 live）各领导取数不夹另一家');
  for (const b of FAM) {
    const wk = await call(BOSS[b], { action: 'qWeeklyReport', period: { kind: 'week' } });
    const other = FAM.filter(x => x !== b), leak = [];
    other.forEach(x => { [ord(x).saleCode, ord(x).code, CN(x, '赊'), String(H[x].rev[0]), String(FB[x])].forEach(n => { if (js(wk).replace(/\s/g, '').indexOf(n) >= 0) leak.push(NAME[x] + ':' + n); }); });
    ok(wk && wk.ok === true, NAME[b] + '领导：周报取数成功　' + String(wk && (wk.ok ? (wk.data && wk.data.code) || 'ok' : wk.msg)).slice(0, 40));
    ok(leak.length === 0, NAME[b] + '领导周报里没有另两家的单号、客户、金额、吨数（漏：' + leak.join('、') + '）');
    const inv = (wk && wk.ok && wk.data && wk.data.inventory) || {};
    ok(inv.stockScope === (b ? 'book' : 'all'), NAME[b] + '领导周报在库口径：寄存账单位标本账 book、自营仍全库 all（问1004-115，实得 ' + (inv.stockScope || '?') + '）');
    ok(inv.quantityMilli === Math.round(H[b].left * 1000), NAME[b] + '领导周报在库＝本账手算 ' + H[b].left + ' 吨（实得 ' + (inv.quantityMilli / 1000) + ' 吨；周报口径：' + (inv.stockScope || '?') + '／' + (inv.scope || '?') + '）');
    ok(inv.bookValueFen === (b === '' ? Math.round(H[b].value * 100) : Math.floor((Math.round(H[b].value * 100) + 50000) / 100000) * 100000), NAME[b] + '领导周报在库货值＝FIFO 手算（单位领导按问094-6-13 取整到千元） ' + H[b].value + ' 元（实得 ' + (inv.bookValueFen / 100) + ' 元）');
  }
  const wtop = await call(ACC.topBoss, { action: 'qWeeklyReport', period: { kind: 'week' } });
  ok(!has(wtop, sumSale) && !has(wtop, sumTons.toFixed(3)), '公司领导周报没有三本合计数 ' + sumSale + ' / ' + sumTons.toFixed(3));
  console.log('\n七、AI 反查（另两家业务经理、领导、库管、贸易分公司领导、空单位老领导问本家的单）');
  for (const b of FAM) {
    const sig = { codes: [ord(b).saleCode, ord(b).code], names: [CN(b, '赊')], nums: [String(H[b].rev[0])], docId: String(R[b].o._id) };
    const p = await probe(env, b, sig, { ai: tc });
    // 问1025：贸易两账——本部单贸易领导、业务经理（只看库存数，单号客户仍不许）可见；集采单不豁免
    if (b === '物资贸易总部') p.leaks = p.leaks.filter(x => !(/贸易分公司领导|另家领导（自营）/.test(x.who) || (/另家业务经理（自营）/.test(x.who) && /qStock/.test(x.how) && !/单号|名称/.test(x.hit))));
    ok(p.leaks.length === 0, NAME[b] + '单：另两家各视角（接口＋AI 工具，调用 ' + p.n + ' 次）零命中' + (p.leaks.length ? '　命中：' + JSON.stringify(p.leaks.slice(0, 4)) : ''));
  }
  note('没验到：周报销售额／毛利（需先成本结算 settle 云函数写 settleStatus，本演练的单未结算，周报本周销售为 0、AI 毛利显示待周结）；日报邮件（dailyExportMail.main 只认定时触发器、要发信，离线无直调入口，请审核编缺口号）；月结 settle 云函数；AI 经模型作答的整条问答路径。');
  K.finish('d7303' + (MUT_SUM ? '（反证 MUT_SUM=1）' : '') + (MUT_UO ? '（反证 MUT_UO=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
