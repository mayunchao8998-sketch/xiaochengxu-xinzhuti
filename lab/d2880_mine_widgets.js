// 2026-10-18 问085 y3 小组件（d2880）：盯计划｜本周（业务经理）、盯任务｜本周（运维）、盯进项｜本周（物采，问088 fixE 补）。种子沿用 d2440。
// 2026-10-17 P82 AI 页「我的数」：分岗卡与隔离（编号 P82）。
// d2440 · AI 页「我的数」qMine：岗位与隔离。
//   公司领导：库存／待开票／额度；分公司（非贸易）领导：只有待开票（无库存、无额度）；运维：只有额度；
//   贸易分公司业务经理：库存／待开票／我的计划；其他业务经理：待开票／我的计划（无库存、无额度）；
//   业务经理只算自己名下的单和计划；客户、闻喜库、没登录一律拒；不占模型额度。
//   2026-10-17 审核退回三（计数类小项，每项只给对应岗位）：库管＝今日出库车数＋「盯出入｜本周」；物采＝有效询价数（本人名下待办的询价任务）；
//   运维＝智能体失败任务数（外发终态失败近 7 天＋本人待核实任务）；公司领导也有「盯出入｜本周」；其余岗位拿不到。
process.env.FIXED_NOW = '2026-10-15T02:00:00Z';
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_fixed');
const { load, S, as } = require('./load');
const F = require('./g56_fixture');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role, status: 'active', phoneVerified: true }, extra || {});
const UB = (id, sOpen, party) => ({ _id: id, code: id, mode: 'out', date: '2026-10-09', voided: false, party, salesOpenid: sOpen, saleSettleStatus: 'settled', saleInvoiceStatus: 'none', totalWeight: 5, totalSale: 50000, items: [{ spec: 'Φ25×12000', weight: 5, saleAmount: 50000 }] });
const PL = (id, st, open) => ({ _id: id, schemeCode: 'FA-' + id, status: st, _openid: open, salesOpenid: open, planDate: '2026-10-09', totalWeight: 5, createTime: new Date('2026-10-09T01:00:00Z') });
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'), U('bE', 'boss', { orgUnit: '电商分公司' }), U('s', 'sales', { orgUnit: '建投物贸' }), U('sB', 'sales', { orgUnit: '物资贸易总部' }), U('sT', 'sales', { orgUnit: '贸易分公司' }), U('s2', 'sales'), U('k', 'keeper'), U('p', 'purchase'), U('p2', 'purchase'), U('a2', 'admin'), U('w', 'wenxi'), U('g', 'guest', { companyKey: 'c1', company: '演练客户' })];
  const OUT = (id, date, truck, extra) => Object.assign({ _id: id, code: id, mode: 'out', date, voided: false, truck, party: '客户甲', totalWeight: 5, items: [{ spec: 'Φ25×12000', weight: 5, truck }] }, extra || {});
  const INN = (id, date, extra) => Object.assign({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: 20, items: [{ spec: 'Φ25×12000', weight: 20 }] }, extra || {});
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, fundLimit: 5000000 }];
  S.orders = F.orders().concat([UB('U1', 'o-s', '客户甲'), UB('U2', 'o-s', '客户甲'), UB('U3', 'o-sT', '客户乙'), UB('U4', 'o-s2', '客户丙')]);
  S.orders = S.orders.concat([OUT('K1', '2026-10-15', '晋A11111'), OUT('K2', '2026-10-15', '晋A22222'), OUT('K3', '2026-10-15', '晋A33333', { voided: true }), OUT('K4', '2026-10-14', '晋A44444'), OUT('K5', '2026-10-05', '晋A55555'),
    INN('KI1', '2026-10-13'), INN('KI2', '2026-10-14'), INN('KI3', '2026-10-08')]);   // 今天（10-15 周四）出库 2 车（作废 1 不算）；本周（10-12 起）出库 3 车、入库 2 车
  S.ai_trade_tasks = [{ _id: 't1', userId: 'u-p', role: 'purchase', taskKind: 'quote', state: 'open' }, { _id: 't2', userId: 'u-p', role: 'purchase', taskKind: 'quote', state: 'read' }, { _id: 't3', userId: 'u-p', role: 'purchase', taskKind: 'quote', state: 'done' },
    { _id: 't4', userId: 'u-p2', role: 'purchase', taskKind: 'quote', state: 'open' }, { _id: 't5', userId: 'u-p', role: 'purchase', taskKind: 'verify', state: 'open' },
    { _id: 't6', userId: 'u-a', role: 'admin', taskKind: 'verify', state: 'open' }, { _id: 't7', userId: 'u-a2', role: 'admin', taskKind: 'verify', state: 'open' }, { _id: 't8', userId: 'u-a', role: 'admin', taskKind: 'verify', state: 'done' }];
  S.ai_trade_outbox = [{ _id: 'x1', state: 'failed', updatedAt: '2026-10-14T01:00:00.000Z' }, { _id: 'x2', state: 'blocked', updatedAt: '2026-10-13T01:00:00.000Z' }, { _id: 'x3', state: 'unknown', updatedAt: '2026-09-01T01:00:00.000Z' },
    { _id: 'x4', state: 'accepted', updatedAt: '2026-10-14T01:00:00.000Z' }, { _id: 'x5', state: 'refused', updatedAt: '2026-10-14T01:00:00.000Z' }];   // 近 7 天终态失败只有 x1、x2（x3 太旧、accepted／refused 不是失败）
  S.prices = F.prices ? F.prices() : [];
  S.plans = [PL('Q1', 'pending', 'o-s'), PL('Q2', 'customer_submitted', 'o-s'), PL('Q3', 'approved', 'o-s'), PL('Q4', 'approved', 'o-s'), PL('Q5', 'approved', 'o-s'), PL('Q6', 'pending', 'o-s2')];
};

const PL2 = [PL('Q7', 'approved', 'o-s'), PL('Q8', 'pending', 'o-s'), PL('Q9', 'approved', 'o-s2')].map(p => Object.assign(p, { planDate: '2026-10-13' }));
const widgetOf = async (ai, o) => { as(o); const r = await ai.main({ action: 'qMine' }); return r.ok ? (r.data.widgets || {}) : null; };
async function suite(ai) {
  seed(); S.plans = S.plans.concat(PL2);
  const IV = (id, date, extra) => Object.assign({ _id: id, code: id, mode: 'in', date: '2026-10-01', voided: false, totalWeight: 20, settleStatus: 'settled', invoiceStatus: 'none', items: [{ spec: 'Φ25×12000', weight: 20, settled: true }] }, extra || {});
  S.orders = S.orders.concat([
    IV('V1', '', { invoiceStatus: 'invoiced', items: [{ weight: 10, settled: true, invoiced: true, invoiceNo: 'FP001', invoiceDate: '2026-10-13' }, { weight: 10, settled: true, invoiced: true, invoiceNo: 'FP001', invoiceDate: '2026-10-13' }] }),
    IV('V2', '', { invoiceStatus: 'invoiced', items: [{ weight: 20, settled: true, invoiced: true, invoiceNo: 'FP002', invoiceDate: '2026-10-14' }] }),
    IV('V3', '', { invoiceStatus: 'invoiced', items: [{ weight: 20, settled: true, invoiced: true, invoiceNo: 'FP003', invoiceDate: '2026-10-05' }] }),
    IV('V4', ''), IV('V5', '', { settleStatus: 'none' }), IV('V6', '', { voided: true })]);   // 本周核销 FP001（两行同票只算 1 张）、FP002 共 2 张；FP003 是上周；待收票＝已结算未核销 V4 共 1 单（V5 未结算、V6 作废不算；基线 F 夹具里的采购单另计）
  S.ai_trade_outbox = S.ai_trade_outbox.concat([{ _id: 'x6', state: 'accepted', updatedAt: '2026-10-01T01:00:00.000Z' }]);
  let w = await widgetOf(ai, 'o-s');
  ok(w && w.plan && w.plan.title === '盯计划' && w.plan.sub === '本周' && w.plan.cells.map(c => c.k + c.v + c.u).join() === '新增2单,已下发1单', '1 业务经理盯计划｜本周：新增 2 单、已下发 1 单（只数本人名下、本周一起；实得 ' + JSON.stringify(w && w.plan) + '）');
  w = await widgetOf(ai, 'o-s2');
  ok(w && w.plan && w.plan.cells[0].v === '1' && w.plan.cells[1].v === '1', '2 另一位业务经理只数到自己的 1 单');
  w = await widgetOf(ai, 'o-a');
  ok(w && w.task && w.task.title === '盯任务' && w.task.cells.map(c => c.k + c.v + c.u).join() === '成功1条,失败2条', '3 运维盯任务｜本周：成功 1 条、失败 2 条（本周一前的不算；实得 ' + JSON.stringify(w && w.task) + '）');
  const none = ['o-b', 'o-bE', 'o-k', 'o-p'];
  let leak = [];
  for (const o of none) { const x = await widgetOf(ai, o); if (x && (x.plan || x.task)) leak.push(o); }
  w = await widgetOf(ai, 'o-sT');
  ok(leak.length === 0 && w && w.plan, '4 盯计划只给业务经理（含贸易分公司），盯任务只给运维，领导／库管／物采没有（泄漏 ' + leak.join() + '）');
  const baseWait = (await (async () => { const sv = S.orders; S.orders = sv.filter(o => !/^V\d$/.test(o._id)); const x = await widgetOf(ai, 'o-p'); S.orders = sv; return x && x.inv ? Number(x.inv.cells[1].v) : -1; })());
  w = await widgetOf(ai, 'o-p');
  ok(w && w.inv && w.inv.title === '盯进项' && w.inv.sub === '本周' && w.inv.cells[0].k === '已收票' && w.inv.cells[0].v === '2' && w.inv.cells[0].u === '张', '11 物采盯进项｜本周：已收票 2 张（按票号去重、上周的不算；实得 ' + JSON.stringify(w && w.inv) + '）');
  ok(w.inv && baseWait >= 0 && Number(w.inv.cells[1].v) === baseWait + 1 && w.inv.cells[1].k === '待收票', '12 待收票＝已结算未核销的采购单数（新增 V4 一单，未结算、作废不算；基线 ' + baseWait + '）');
  let leak2 = [];
  for (const o of ['o-b', 'o-bE', 'o-k', 'o-s', 'o-sT', 'o-a']) { const x = await widgetOf(ai, o); if (x && x.inv) leak2.push(o); }
  ok(leak2.length === 0 && !w.io && !w.plan && !w.task, '13 盯进项只给物采，其余岗位没有，物采也没有盯出入／盯计划／盯任务（泄漏 ' + leak2.join() + '）');
  as('o-p'); const qp = (await ai.main({ action: 'qMine' })).data;
  ok(require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aimine.js')).build('purchase', qp, [], null).io.title === '盯进项', '14 前端把盯进项接到底部左格');
  ok(!/应收|回款|赊|欠款|未付|逾期|金额|万元/.test(JSON.stringify(w.inv)), '15 盯进项只有件数，没有金额和应收类字样');
  w = await widgetOf(ai, 'o-s'); ok(!w.task && !w.io, '5 业务经理没有盯任务、盯出入');
  w = await widgetOf(ai, 'o-a'); ok(!w.plan && !w.io, '6 运维没有盯计划、盯出入');
  ok(!/应收|回款|赊|欠款|未付|逾期|金额|万元/.test(JSON.stringify([await widgetOf(ai, 'o-s'), await widgetOf(ai, 'o-a')])), '7 小组件里只有件数，没有金额和应收类字样');
  const AM = require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aimine.js'));
  as('o-s'); const qs = (await ai.main({ action: 'qMine' })).data;
  const ms = AM.build('sales', qs, [], null);
  ok(ms.io && ms.io.title === '盯计划' && ms.io.cells.length === 2, '8 前端把盯计划接到底部左格（实得 ' + (ms.io && ms.io.title) + '）');
  as('o-a'); const qa = (await ai.main({ action: 'qMine' })).data;
  const ma = AM.build('admin', qa, [], null);
  ok(ma.io && ma.io.title === '盯任务', '9 前端把盯任务接到底部左格（实得 ' + (ma.io && ma.io.title) + '）');
  as('o-b'); const qb = (await ai.main({ action: 'qMine' })).data;
  ok(AM.build('boss', qb, [], null).io.title === '盯出入', '10 公司领导仍是盯出入');
}
(async () => {
  console.log('\n【d2880】我的数小组件：盯计划／盯任务');
  await suite(load('cloudfunctions/ai/index.js'));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const fs = require('fs');
  const rev = async (tag, edits) => {
    const saved = [];
    const back = () => { saved.slice().reverse().forEach(x => { fs.writeFileSync(x.fp, x.orig); delete require.cache[x.fp]; }); };
    let i2;
    try {
      for (const [file, from, to] of edits) {
        const fp = path.join(__dirname, '..', file), orig = fs.readFileSync(fp, 'utf8');
        if (orig.indexOf(from) < 0) throw new Error('找不到原文：' + from);
        saved.push({ fp, orig }); fs.writeFileSync(fp, orig.split(from).join(to)); delete require.cache[fp];
      }
      i2 = load('cloudfunctions/ai/index.js');
    } catch (e) { back(); ok(false, '反证 ' + tag + ' 加载失败：' + e.message); return; }
    const b0 = bad, n0 = n, log = console.log, lines = []; console.log = x => lines.push(x);
    try { await suite(i2); } catch (e) { lines.push('  ❌ 抛错 ' + e.message); }
    console.log = log; back(); const red = lines.filter(l => /❌/.test(l)); bad = b0; n = n0;
    ok(red.length > 0, '反证 ' + tag + '：撤掉后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  const MINE = 'cloudfunctions/ai/mine.js', AMJ = 'miniprogram/pages/aiask/aimine.js';
  await rev('盯计划不限本周', [[MINE, "String(p.planDate || '') >= wk0 && ", ""]]);
  await rev('已下发不看状态', [[MINE, "wk.filter(p => p.status === 'approved')", "wk.filter(p => true)"]]);
  await rev('盯计划给领导（岗位门撤掉）', [[MINE, "if (planW) widgets = { plan: planW };", "if (planW || role === 'boss') widgets = { plan: planW || { title: '盯计划', sub: '本周', cells: [{ k: '新增', v: '0', u: '单' }] } };"]]);
  await rev('盯任务不限本周', [[MINE, "state: 'accepted', updatedAt: cmd.gte(wk0)", "state: 'accepted'"]]);
  await rev('盯任务给所有岗位', [[MINE, "if (role === 'admin' && dbc) {\n    const OB", "if (dbc) {\n    const OB"]]);
  await rev('盯进项不限本周', [[MINE, "d >= weekStart && d <= today", "d >= '0000-00-00'"]]);
  await rev('盯进项给所有岗位', [[MINE, "if (role === 'purchase') {   // 问1297-06 A14", "if (true) {   // 问1297-06 A14"]]);
  await rev('已收票不按票号去重', [[MINE, "nos[String(it.invoiceNo || o._id)] = 1", "nos[o._id + '-' + Object.keys(nos).length] = 1"]]);
  await rev('前端不接盯计划／盯任务', [[AMJ, "['io', 'plan', 'task', 'inv']", "['io', 'plan', 'task']"]]);
  console.log(bad ? ('\n❌ d2880 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d2880 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
