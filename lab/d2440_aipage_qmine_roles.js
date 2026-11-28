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
const UB = (id, sOpen, party) => ({ _id: id, code: id, mode: 'out', wxStatus: 'done', date: '2026-10-09', voided: false, party, salesOpenid: sOpen, saleSettleStatus: 'settled', saleInvoiceStatus: 'none', totalWeight: 5, totalSale: 50000, items: [{ spec: 'Φ25×12000', weight: 5, saleAmount: 50000 }] });
const PL = (id, st, open) => ({ _id: id, schemeCode: 'FA-' + id, status: st, _openid: open, salesOpenid: open, planDate: '2026-10-09', totalWeight: 5, createTime: new Date('2026-10-09T01:00:00Z') });
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'), U('bE', 'boss', { orgUnit: '贸易分公司' }), U('s', 'sales', { orgUnit: '建投物贸' }), U('sB', 'sales', { orgUnit: '物资贸易总部' }), U('sT', 'sales', { orgUnit: '贸易分公司' }), U('s2', 'sales'), U('k', 'keeper'), U('p', 'purchase'), U('p2', 'purchase'), U('a2', 'admin'), U('w', 'wenxi'), U('g', 'guest', { companyKey: 'c1', company: '演练客户' })];
  const OUT = (id, date, truck, extra) => Object.assign({ _id: id, code: id, mode: 'out', wxStatus: 'done', date, voided: false, truck, party: '客户甲', totalWeight: 5, items: [{ spec: 'Φ25×12000', weight: 5, truck }] }, extra || {});
  const INN = (id, date, extra) => Object.assign({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: 20, items: [{ spec: 'Φ25×12000', weight: 20 }] }, extra || {});
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: true, fundLimit: 5000000 }];
  S.orders = F.orders().map(o => (o.mode === 'out' ? Object.assign({ wxStatus: 'done' }, o) : o)).concat([UB('U1', 'o-s', '客户甲'), UB('U2', 'o-s', '客户甲'), UB('U3', 'o-sT', '客户乙'), UB('U4', 'o-s2', '客户丙')]);
  S.orders = S.orders.concat([OUT('K1', '2026-10-15', '晋A11111'), OUT('K2', '2026-10-15', '晋A22222'), OUT('K3', '2026-10-15', '晋A33333', { voided: true }), OUT('K4', '2026-10-14', '晋A44444'), OUT('K5', '2026-10-05', '晋A55555'),
    INN('KI1', '2026-10-13'), INN('KI2', '2026-10-14'), INN('KI3', '2026-10-08')]);   // 今天（10-15 周四）出库 2 车（作废 1 不算）；本周（10-12 起）出库 3 车、入库 2 车
  S.ai_trade_tasks = [{ _id: 't1', userId: 'u-p', role: 'purchase', taskKind: 'quote', state: 'open' }, { _id: 't2', userId: 'u-p', role: 'purchase', taskKind: 'quote', state: 'read' }, { _id: 't3', userId: 'u-p', role: 'purchase', taskKind: 'quote', state: 'done' },
    { _id: 't4', userId: 'u-p2', role: 'purchase', taskKind: 'quote', state: 'open' }, { _id: 't5', userId: 'u-p', role: 'purchase', taskKind: 'verify', state: 'open' },
    { _id: 't6', userId: 'u-a', role: 'admin', taskKind: 'verify', state: 'open' }, { _id: 't7', userId: 'u-a2', role: 'admin', taskKind: 'verify', state: 'open' }, { _id: 't8', userId: 'u-a', role: 'admin', taskKind: 'verify', state: 'done' }];
  S.ai_trade_outbox = [{ _id: 'x1', state: 'failed', updatedAt: '2026-10-14T01:00:00.000Z' }, { _id: 'x2', state: 'blocked', updatedAt: '2026-10-13T01:00:00.000Z' }, { _id: 'x3', state: 'unknown', updatedAt: '2026-09-01T01:00:00.000Z' },
    { _id: 'x4', state: 'accepted', updatedAt: '2026-10-14T01:00:00.000Z' }, { _id: 'x5', state: 'refused', updatedAt: '2026-10-14T01:00:00.000Z' },
    { _id: 'x7', state: 'unknown', updatedAt: '2026-10-15T01:00:00.000Z' }, { _id: 'x8', state: 'pending', reason: 'RETRY_-1', updatedAt: '2026-10-15T01:00:00.000Z' }, { _id: 'x9', state: 'pending', reason: 'DAILY_CAP', updatedAt: '2026-10-15T01:00:00.000Z' }];   // 问085 y3：今日失败只有 x7；待重试只有 x8（x9 是顺延不算）；累计终态失败 x1、x2、x3、x7 共 4（accepted／refused／pending 不算）
  S.prices = F.prices ? F.prices() : [];
  S.plans = [PL('Q1', 'pending', 'o-s'), PL('Q2', 'customer_submitted', 'o-s'), PL('Q3', 'approved', 'o-s'), PL('Q4', 'approved', 'o-s'), PL('Q5', 'approved', 'o-s'), PL('Q6', 'pending', 'o-s2')];
};
const keys = r => (r.ok ? r.data.cards.map(c => c.key).join(',') : 'X');
const card = (r, k) => r.ok ? r.data.cards.filter(c => c.key === k)[0] : null;
async function suite(ai) {
  seed();
  for (const o of ['o-w', 'o-g', 'o-nobody']) { as(o); const r = await ai.main({ action: 'qMine' }); ok(!r.ok, '1 ' + o + ' 被拒'); }
  as('o-b'); let r = await ai.main({ action: 'qMine' });
  ok(keys(r) === 'stock,unbilled,credit', '2 公司领导三张：库存／待开票／额度（实得 ' + keys(r) + '）');
  ok(card(r, 'stock') && card(r, 'stock').main.u === '吨' && /^\d+\.\d{3}$/.test(card(r, 'stock').main.v), '3 库存吨 3 位小数');
  ok(card(r, 'credit') && card(r, 'credit').cells.length === 3 && /^\d+\.\d{3}$/.test(card(r, 'credit').main.v), '4 额度三格、万元 3 位小数');
  ok(card(r, 'unbilled').main.v === '4', '5 领导待开票看全公司 4 单（实得 ' + card(r, 'unbilled').main.v + '）');
  as('o-a'); r = await ai.main({ action: 'qMine' });
  ok(keys(r) === 'credit,fail', '6 运维：额度＋智能体失败任务，没有库存、待开票（实得 ' + keys(r) + '）');
  as('o-bE'); r = await ai.main({ action: 'qMine' });
  ok(!/stock|credit/.test(keys(r)), '7 非贸易分公司领导没有库存、额度（实得 ' + keys(r) + '）');
  as('o-sB'); r = await ai.main({ action: 'qMine' });
  ok(r.ok === false && !r.data, '8z 物资贸易总部业务经理的我的数被拦（问200 本部账不出全公司口径），不给任何卡（实得 ok=' + r.ok + '）');
  as('o-s'); r = await ai.main({ action: 'qMine' });
  ok(keys(r) === 'unbilled,plans,credit' && !!card(r, 'credit').main && !card(r, 'credit').lock, '8 其他业务经理（建投物贸，自营账单位）：待开票／我的计划／额度（问737 用户令不分单位，额度是真数不是锁；集采、本部寄存账业务经理的表里没有额度项，不出卡，见 d6079）；实得 ' + keys(r) + '）');
  ok(card(r, 'unbilled').main.v === '2', '9 业务经理只算自己名下待开票 2 单，不含别人的（实得 ' + card(r, 'unbilled').main.v + '）');
  const pc = card(r, 'plans').cells;
  ok(pc[0].k === '待审批' && pc[0].v === '2' && pc[1].k === '已下发' && pc[1].v === '3', '10 我的计划：待审批 2（待审批＋客户提交）、已下发 3，不含别人的（实得 ' + pc.map(x => x.v).join('/') + '）');
  as('o-sT'); r = await ai.main({ action: 'qMine' });
  ok(keys(r) === 'stock,unbilled,plans,credit' && !!card(r, 'credit').main && card(r, 'credit').cells.length === 3 && !card(r, 'credit').lock, '11 贸易分公司业务经理（问736 放开额度只读）：库存／待开票／我的计划／额度，额度是真数不是锁（实得 ' + keys(r) + '）');
  as('o-s2'); r = await ai.main({ action: 'qMine' });
  ok(card(r, 'unbilled').main.v === '1' && card(r, 'plans').cells[0].v === '1', '12 另一位业务经理只看到自己的 1 单、1 张待审');
  ok(!/应收|回款|赊|欠款|未付|逾期/.test(JSON.stringify(r)), '13 先款后货：回包里没有应收类字样');
  ok(ai._t.NO_QUOTA.indexOf('qMine') >= 0, '14 qMine 不占模型额度');
  ok(JSON.stringify(ai._t.ALLOW.qMine) === '["boss","admin","sales","keeper","purchase"]', '15 岗位表（实得 ' + JSON.stringify(ai._t.ALLOW.qMine) + '）');
  // —— 16～ 计数类小项：每项只给对应岗位
  as('o-k'); r = await ai.main({ action: 'qMine' });
  ok(keys(r) === 'cars' && card(r, 'cars').main.v === '2' && card(r, 'cars').main.u === '车', '16 库管只有今日出库车数 2 车（作废、昨天、更早的不算；实得 ' + keys(r) + '/' + (card(r, 'cars') && card(r, 'cars').main.v) + '）');
  const io = r.ok && r.data.widgets && r.data.widgets.io;
  ok(io && io.cells.map(c => c.k + c.u).join() === '入库吨,出库吨' && io.cells[0].v === '40.000' && io.cells[1].v === '15.000', '17 库管盯出入｜本周：入库 40.000 吨、出库 15.000 吨（本周一起算，作废不算，吨取明细行三位小数；实得 ' + (io ? io.cells.map(c => c.v).join('/') : '无') + '）');
  as('o-p'); r = await ai.main({ action: 'qMine' });
  ok(keys(r) === 'inquiry' && card(r, 'inquiry').main.v === '2' && Object.keys(r.data.widgets || {}).join() === 'inv', '18 物采只有有效询价 2 条（只数本人名下待办询价；别的物采、已办结、核实任务不算；实得 ' + keys(r) + '/' + (card(r, 'inquiry') && card(r, 'inquiry').main.v) + '）');
  as('o-p2'); r = await ai.main({ action: 'qMine' });
  ok(card(r, 'inquiry').main.v === '1', '19 另一位物采只数到自己的 1 条');
  as('o-a'); r = await ai.main({ action: 'qMine' });
  const fc = card(r, 'fail');
  ok(fc && fc.main.v === '1' && fc.cells.map(c => c.k + c.v).join() === '今日失败1,待重试1,累计4' && Object.keys(r.data.widgets || {}).join() === 'task', '20 运维智能体失败任务（问085 y3 定稿）：今日失败 1、待重试 1（RETRY_ 原因，顺延不算）、累计 4（终态失败，accepted／refused 不算；实得 ' + (fc ? fc.main.v + '/' + fc.cells.map(c => c.v).join('/') : '无') + '）');
  const allr = {};
  for (const o of ['o-b', 'o-bE', 'o-s', 'o-sT', 'o-s2', 'o-a', 'o-p', 'o-k']) { as(o); allr[o] = await ai.main({ action: 'qMine' }); }
  const has = (o, k) => allr[o].ok && allr[o].data.cards.some(c => c.key === k);
  ok(!['o-b', 'o-bE', 'o-s', 'o-sT', 'o-s2', 'o-a', 'o-p'].some(o => has(o, 'cars')), '21 只有库管拿得到今日出库车数');
  ok(!['o-b', 'o-bE', 'o-s', 'o-sT', 'o-s2', 'o-a', 'o-k'].some(o => has(o, 'inquiry')), '22 只有物采拿得到有效询价');
  ok(!['o-b', 'o-bE', 'o-s', 'o-sT', 'o-s2', 'o-p', 'o-k'].some(o => has(o, 'fail')), '23 只有运维拿得到智能体失败任务');
  const hasW = o => !!(allr[o].ok && allr[o].data.widgets && allr[o].data.widgets.io);
  ok(hasW('o-k') && hasW('o-b') && !['o-bE', 'o-s', 'o-sT', 'o-s2', 'o-a', 'o-p'].some(hasW), '24 盯出入｜本周只给库管和公司领导（单位领导、业务经理、物采、运维没有；实得 ' + Object.keys(allr).filter(hasW).join(',') + '）');
  ok(allr['o-b'].data.widgets.io.cells[0].v === '40.000' && allr['o-b'].data.widgets.io.cells[1].v === '15.000', '25 公司领导看到全公司本周入库 40.000 吨、出库 15.000 吨');
  ok(!/应收|回款|赊|欠款|未付|逾期|金额|万元/.test(JSON.stringify([allr['o-k'], allr['o-p']])), '26 库管、物采回包里没有金额和应收类字样（计数只数件数）');
  // —— 27～ 前端整形（aimine.js）：服务端给的计数卡和盯出入小组件要真的上屏
  const AM = require(path.join(__dirname, '..', 'miniprogram/pages/aiask/aimine.js'));
  as('o-k'); const qk = (await ai.main({ action: 'qMine' })).data;
  const mk = AM.build('keeper', qk, [{ go: 'planexport', n: 2 }], null);
  ok(mk.cards.map(c => c.key).join(',') === 'out' && mk.big.key === 'out' && mk.cards[0].cells.map(c => c.k).join() === '待出库确认,资料缺项,今日出库车数' && mk.io && mk.io.cells.length === 2, '27 库管我的数（问085 y3 定稿）：待出库确认一卡三格（待出库确认／资料缺项／今日出库车数），大数取待出库确认，盯出入小组件有（实得 ' + mk.cards.map(c => c.key) + '/' + (mk.io ? 'io' : '无') + '）');
  as('o-p'); const qp = (await ai.main({ action: 'qMine' })).data;
  const mp = AM.build('purchase', qp, [{ go: 'settle', n: 1 }], null);
  ok(mp.cards.map(c => c.key).join(',') === 'recon' && mp.cards[0].cells.map(c => c.k).join() === '待对账结算单,待收进项票,有效询价' && mp.big.label === '待对账结算单（张）' && !!mp.io && mp.io.title === '盯进项', '28 物采我的数（问085 y3 定稿）：采购一卡三格，大数标签待对账结算单，底部左格只是盯进项、没有盯出入（实得 ' + mp.cards.map(c => c.key) + '）');
  const ma = AM.build('admin', { cards: [{ key: 'credit', title: '额度', main: { v: '1.000', u: '万元' }, cells: [] }, { key: 'fail', title: '智能体失败任务', main: { v: '3', u: '条' }, cells: [{ k: '外发失败', v: '2', u: '' }] }] }, [], { runKnown: true, bad: 0, callsKnown: true, calls: 128 });
  ok(ma.big.key === 'fail' && ma.big.label === '智能体失败任务（条）', '30 运维大数取智能体失败任务（问085 y3 定稿，单位「条」）');
  ok(AM.build('sales', qk, [], null).io === null || !AM.build('sales', { cards: [] }, [], null).io, '29 服务端没给小组件，前端不自己造');
}
(async () => {
  console.log('\n【d2440】qMine 岗位与隔离');
  await suite(load('cloudfunctions/ai/index.js'));
  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  const fs = require('fs');
  // edits：[[文件, 原文, 换成]]，可同时撤多层防线（库存、待开票各有两层：mine.js 一层、assistant 工具自己再认一次，单撤一层不会红，要一起撤）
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
    ok(red.length > 0, '反证 ' + tag + '：去掉修复后红了 ' + red.length + ' 条（' + (red[0] || '').replace(/^\s*❌\s*/, '').slice(0, 56) + '…）');
  };
  const IDX = 'cloudfunctions/ai/index.js', MINE = 'cloudfunctions/ai/mine.js', ASST = 'cloudfunctions/ai/assistant.js';
  await rev('客户、闻喜库也给', [[IDX, "qMine:        ['boss', 'admin', 'sales', 'keeper', 'purchase'],", "qMine:        ['boss', 'admin', 'sales', 'keeper', 'purchase', 'wenxi', 'guest'],"]]);
  await rev('出库车数不分岗位都给', [[MINE, "if (role === 'keeper') {\n    const r = await ask('outbound');", "if (true) {\n    const r = await ask('outbound');"]]);
  await rev('有效询价不按本人（别的物采的也数）', [[MINE, "where({ userId: me._id, role: 'purchase', taskKind: 'quote'", "where({ role: 'purchase', taskKind: 'quote'"]]);
  await rev('有效询价不分岗位都给', [[MINE, "if (role === 'purchase' && dbc) {", "if (dbc) {"]]);
  await rev('失败任务不分岗位都给', [[MINE, "if (role === 'admin' && dbc) {\n    const OB", "if (dbc) {\n    const OB"]]);
    await rev('今日失败不限今天', [[MINE, "state: FAILS, updatedAt: cmd.gte(today) }", "state: FAILS }"]]);
  await rev('待重试把顺延也数', [[MINE, "reason: dbc.RegExp({ regexp: '^RETRY_' }) }", "reason: dbc.RegExp({ regexp: '^(RETRY_|DAILY_CAP)' }) }"]]);
  await rev('盯出入不分岗位都给', [[MINE, "if (role === 'keeper' || (role === 'boss' && !ub)) {\n    let outT", "if (true) {\n    let outT"]]);
  await rev('盯出入单位领导也给', [[MINE, "(role === 'boss' && !ub)) {\n    let outT", "role === 'boss') {\n    let outT"]]);
  await rev('前端不把服务端车数并进待出库确认（库管）', [['miniprogram/pages/aiask/aimine.js', "const cars = cellsOfKey(qm, 'cars');", "const cars = null;"]]);
  await rev('前端不把询价并进采购（物采）', [['miniprogram/pages/aiask/aimine.js', "const inq = cellsOfKey(qm, 'inquiry');", "const inq = null;"]]);
  await rev('运维大数不取失败任务', [['miniprogram/pages/aiask/aimine.js', "role === 'admin' ? cards.filter", "false ? cards.filter"]]);
  await rev('前端不接盯出入小组件', [['miniprogram/pages/aiask/aimine.js', "empty: !cards.length, io: io", "empty: !cards.length, io: null"]]);
  await rev('占额度', [[IDX, "'qPriority', 'qMine', 'qLossRisk'", "'qPriority', 'qLossRisk'"]]);
  await rev('分公司领导也给库存（mine 与工具两层一起撤）', [[MINE, "(role === 'boss' && !ub) || tradeSales", "role === 'boss' || tradeSales"], [ASST, "bkTag, UB || asOf !== today ? {} :", "bkTag, asOf !== today ? {} :"]]);
  await rev('其他业务经理也给库存', [[MINE, "|| tradeSales) {\n    const r = await ask('stock');", "|| role === 'sales') {\n    const r = await ask('stock');"]]);
  console.log(bad ? ('\n❌ d2440 有 ' + bad + ' 处不对（共 ' + n + ' 条）') : ('\n✅ d2440 全部通过（共 ' + n + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
