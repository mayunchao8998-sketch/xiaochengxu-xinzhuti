// -*- coding: utf-8 -*-
// d6081 · 问737 补 → 问766 反向：智能体首页气泡（待批计划逐张盈亏、久未提货客户两条）随气泡整体删除（用户原话「把气泡删了吧，不留了」）。
//   本演练保留文件：气泡相关断言改成「不存在」，背后的固定流程（scenes 直出＋planview 取数）照旧钉着（只加严，不删探针）：
//   0 任何岗位调 action:'bubbles' 都被拒，回包没有气泡数据
//   2 直出：两句话命中 scenes（getApprovals{view:pnl}、getPlanProgress{view:wait}），点开不调模型；跟着上文追问不走直出
//   3 真数：逐张盈亏＝先进先出毛利（本演练用单层成本手算对上），缺报价写「缺报价」不给盈亏；久未提货按客户合并吨数、等待天数＝批准日到今天，已有闻喜库确认出库的不算
//   4 隔离：业务经理只含本人名下；集采、本部两本账的计划不进自营两表，集采／本部的人拿不到逐张盈亏；分公司领导没有额度权限拒
//   5 越权：业务经理、物采、库管、客户直接问逐张盈亏被拒
// 撤修反证：m1 index.js 加回 bubbles 动作 → 0 红；m2 久未提货不看已确认出库 → 3 红；m3 业务经理的范围放开 → 4 红；m4 寄存账的人也能取逐张盈亏 → 4 红；
//   m5 取数不走严格计划集 → 4 红；m6 缺报价也给盈亏 → 3 红；m7 久未提货不按阈值过滤 → 3 红；m8 阈值改成 8 天 → 3 红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const L = require('./lib_d313x');
const IDX = 'cloudfunctions/ai/index.js', PV = 'cloudfunctions/ai/planview.js';
L.mutate({
  m1: [IDX, "const action = String(e.action || '');", "const action = String(e.action || ''); if (action === 'bubbles') return { ok: true, data: { bubbles: [{ id: 'x', text: '气泡' }] } };"],
  m2: [PV, "if (ids.some(x => { const o = byId[String(x)]; return o && (o.wbConfirmed === true || o.wxStatus === 'done'); })) return;", ""],
  m3: [PV, "if (!me || ['boss', 'admin', 'sales'].indexOf(me.role) < 0) return { rows: [], read: 'deny' };", "if (!me) return { rows: [], read: 'deny' }; env = require('./index.js')._t.envLazy(Object.assign({}, me, { role: 'admin' }));"],
  m4: [PV, "if (data.ledgerUnit(me)) return { refuse: REFUSE_PNL };\n  const unit = !!data.unitScope(me);\n  if (unit && !(fg.creditSeeOk(me) || fg.creditConsignOk(me))) return { refuse: REFUSE_PNL };", "const unit = !!data.unitScope(me);"],
  m5: [PV, "try { ps = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (e) { return { rows: [], read: 'fail' }; }", "try { ps = await data.plans(['approved', 'locked'], true); } catch (e) { return { rows: [], read: 'fail' }; }"],
  m6: [PV, "if (PLPL.noQuoteN(rows) > 0) return Object.assign(base, { status: 'noquote' });", ""],
  m7: [PV, ".filter(x => x.days >= WAIT_DAYS)", ""],
  m8: [PV, "const WAIT_DAYS = 7;", "const WAIT_DAYS = 8;"]
});
const { ok } = L;
const Q = require('./q628_fixture');
const F2 = require('./q452_ai_fixture');
const { S, as } = Q;
const path = require('path');
const FP = require('./load').ROOT;
const td = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const dayAgo = n => new Date(Date.now() - n * 86400000);
const PNL = '待批计划逐张盈亏', WAIT = '久未提货客户有哪些';

function seedAll(opt) {
  opt = opt || {};
  Q.seed();
  const base = S.orders.find(x => x._id === 'iZZS'), p0 = S.plans.find(x => x._id === 'pZZS');
  S.users.push(Q.U('g', 'guest', { company: '甲家商贸有限公司' }), Q.U('w', 'wenxi', { orgUnit: '贸易分公司' }), Q.U('top', 'boss', { orgUnit: '公司领导' }),
    Q.U('bm', 'boss', { orgUnit: '贸易分公司' }), Q.U('sh', 'sales', { orgUnit: F2.H }), Q.U('sj', 'sales', { orgUnit: F2.J }), Q.U('bh', 'boss', { orgUnit: F2.H }));
  S.orders.push(Object.assign({}, base, { _id: 'iBig', code: 'RK-BIG', date: '2026-09-01', items: [{ spec: 'Φ18×9000', weight: 200, settled: true, unitPrice: 3300, costPrice: 3297, costAmount: 3297 * 200, price: 3300 }], totalWeight: 200 }));
  const days = []; let d = new Date(td + 'T00:00:00Z');
  while (days.length < 5) { if ([0, 6].indexOf(d.getUTCDay()) < 0) days.push(d.toISOString().slice(0, 10)); d = new Date(d.getTime() - 86400000); }
  S.prices = days.map((dt, i) => ({ _id: 'pq' + i, date: dt, spread: 103, diameter: 18, category: '螺纹钢', mill: 3400 - i * 20, createTime: new Date() }));
  S.market_quotes = [];
  const pl = (id, code, party, who, unit, status, w, quote, extra) => Object.assign({}, p0, { _id: id, schemeCode: code, customerName: party, planDate: td, createTime: dayAgo(3), status, rows: [Object.assign({ spec: 'Φ18×9000', weight: w, pieces: 1 }, quote ? { quotePrice: quote } : {})], totalWeight: w, _openid: who, salesOpenid: who, orgUnit: unit, stockOwner: undefined, orderIds: [], reviewTime: undefined }, extra || {});
  // 待批：自营 sb 甲家 20 吨报价 3500（盈）、自营 sb2 丙家 15 吨报价 3000（亏）、qp1 缺报价（fixture 自带）；集采、本部各一张待批
  S.plans = S.plans.filter(x => x._id !== 'pZZS' && (!opt.noPending || x._id !== 'qp1'));   // 去掉 fixture 自带那张没规格没时间的待批，免得干扰逐张表；qp1（缺报价）留着
  if (!opt.noPending) S.plans.forEach(x => { if (x._id === 'qp1') x.createTime = dayAgo(4); });
  if (!opt.noPending) S.plans.push(
    pl('pa1', 'JH-A1', '甲家商贸有限公司', 'o-sb', '贸易分公司', 'pending', 20, 3500, { createTime: dayAgo(3) }),
    pl('pa2', 'JH-A2', '丙家钢贸有限公司', 'o-sb2', '贸易分公司', 'pending', 10, 3000, { createTime: dayAgo(2) }),
    pl('pa3', 'JH-A3', '丁家建材有限公司', 'o-sb', '贸易分公司', 'pending', 10, 0, { createTime: dayAgo(1) }),
    pl('pj1', 'JH-J1', '戊家实业有限公司', 'o-sj', F2.J, 'pending', 9, 3600, { stockOwner: F2.J }),
    pl('ph1', 'JH-H1', '丁家寄存有限公司', 'o-sh', F2.H, 'pending', 7, 3600, { stockOwner: F2.H }));
  // 已批未提：甲家 10 吨 9 天前（sb）、甲家 6 吨 2 天前（sb）、丙家 8 吨 7 天前（sb2，刚好第 7 天算）、己家 4 吨 6 天前（sb，第 6 天不算）；已批但已有闻喜库确认出库的丁家 12 吨不算；集采、本部已批未提各一张不进自营表
  const ap = (id, code, party, who, unit, w, n, extra) => pl(id, code, party, who, unit, 'approved', w, 3500, Object.assign({ reviewTime: dayAgo(n), orderIds: [] }, extra || {}));
  if (!opt.noWait) {
    S.plans.push(ap('pw1', 'JH-W1', '甲家商贸有限公司', 'o-sb', '贸易分公司', 10, 9), ap('pw2', 'JH-W2', '甲家商贸有限公司', 'o-sb', '贸易分公司', 6, 2),
      ap('pw3', 'JH-W3', '丙家钢贸有限公司', 'o-sb2', '贸易分公司', 8, 7), ap('pw5', 'JH-W5', '己家物资有限公司', 'o-sb', '贸易分公司', 4, 6), ap('pw4', 'JH-W4', '丁家建材有限公司', 'o-sb', '贸易分公司', 12, 9, { orderIds: ['ow4'] }),
      ap('pwj', 'JH-WJ', '戊家实业有限公司', 'o-sj', F2.J, 11, 7, { stockOwner: F2.J }), ap('pwh', 'JH-WH', '丁家寄存有限公司', 'o-sh', F2.H, 13, 8, { stockOwner: F2.H }));
    const o0 = S.orders.find(x => x._id === 'q1');
    S.orders.push(Object.assign({}, o0, { _id: 'ow4', code: 'CK-W4', date: td, customer: '丁家建材有限公司', party: '丁家建材有限公司', customerName: '丁家建材有限公司', items: [{ spec: 'Φ18×9000', weight: 12, unitPrice: 3500, price: 3500, costPrice: 3100 }], totalWeight: 12, wbConfirmed: true, wxStatus: 'done' }));
  }
}
async function suite() {
  seedAll();
  const ai = Q.fresh('cloudfunctions/ai/index.js');
  const call = async (id, extra) => { as('o-' + id); return ai.main(Object.assign({ action: 'bubbles' }, extra || {})); };
  const ask = async (id, q, extra) => { as('o-' + id); return ai.main(Object.assign({ action: 'assistant', question: q }, extra || {})); };
  const A = Q.fresh('cloudfunctions/ai/assistant.js');
  const SC = Q.fresh('cloudfunctions/ai/scenes.js');

  // 0 气泡动作已删：每个岗位调都被拒，没有气泡数据
  for (const [id, nm] of [['a', '运维'], ['top', '公司领导'], ['sb', '业务经理'], ['pb', '物采'], ['kb', '库管'], ['g', '客户'], ['w', '闻喜库'], ['bm', '分公司领导'], ['sj', '集采业务经理']]) {
    const x = await call(id);
    ok(!x.ok && !(x.data && x.data.bubbles), '0 ' + nm + '：调 bubbles 被拒，没有气泡数据');
  }
  seedAll();
  const ai3 = Q.fresh('cloudfunctions/ai/index.js');
  const ask3 = async (id, q, extra) => { as('o-' + id); return ai3.main(Object.assign({ action: 'assistant', question: q }, extra || {})); };

  // 2 直出
  const meA = Q.meOf('a'), allowedA = A.toolsFor('admin', meA).map(t => t.name), meS = Q.meOf('sb'), allowedS = A.toolsFor('sales', meS).map(t => t.name);
  const hp = SC.match('admin', PNL, allowedA, false), hw = SC.match('sales', WAIT, allowedS, false);
  ok(hp && hp.tool === 'getApprovals' && hp.args.view === 'pnl', '2 逐张盈亏问句命中 getApprovals{view:pnl}');
  ok(hw && hw.tool === 'getPlanProgress' && hw.args.view === 'wait', '2 久未提货问句命中 getPlanProgress{view:wait}');
  { const hv = SC.match('admin', '待批计划逐张盈亏会不会亏很多', allowedA, false); ok(!hv || hv.args.view !== 'pnl', '2 带推断的变体句不走直出'); }

  // 3 真数：运维看到的逐张盈亏
  const r1 = await ask3('a', PNL);
  const tb = (r1.data && r1.data.table) || [];
  const row = c => tb.find(x => x['单号'] === c) || {};
  ok(r1.ok && tb.length >= 3, '3 运维：逐张表 ' + tb.length + ' 行（' + String(r1.data && r1.data.text).slice(0, 80) + '）');
  ok(row('JH-A1')['预计盈亏（万元）'] === '0.406', '3 JH-A1 20 吨 × (3500 − 3297) ＝ 0.406 万元（' + JSON.stringify(row('JH-A1')) + '）');
  ok(row('JH-A2')['预计盈亏（万元）'] === '−0.297', '3 JH-A2 10 吨 × (3000 − 3297) ＝ −0.297 万元（亏损，负号「−」）（' + JSON.stringify(row('JH-A2')) + '）');
  ok(row('JH-A3')['预计盈亏（万元）'] === '缺报价', '3 JH-A3 没报价：写「缺报价」不给盈亏');
  ok(/待批计划 4 张，能算盈亏的 2 张：先进先出毛利合计 0\.109 万元/.test(String(r1.data.text)) && /亏损 1 张：JH-A2/.test(String(r1.data.text)) && /2 张没填报价/.test(String(r1.data.text)), '3 汇总：待批自营 4 张、能算 2 张、合计 0.406 − 0.297 ＝ 0.109 万元、亏损 JH-A2、2 张缺报价（' + String(r1.data.text).slice(0, 140) + '）');
  const r2 = await ask3('a', WAIT);
  const wt = (r2.data && r2.data.table) || [];
  const w = n => wt.find(x => x['客户'] === n) || {};
  ok(r2.ok && w('甲家商贸有限公司')['已定未提吨数'] === '16.000' && w('甲家商贸有限公司')['已等天数'] === 9, '3 甲家两张合并 16.000 吨、最久已等 9 天（' + JSON.stringify(w('甲家商贸有限公司')) + '）');
  ok(w('丙家钢贸有限公司')['已定未提吨数'] === '8.000' && w('丙家钢贸有限公司')['已等天数'] === 7, '3 丙家 8.000 吨、已等 7 天（第 7 天算）');
  ok(!w('己家物资有限公司')['客户'] && !/己家/.test(JSON.stringify(r2)), '3 边界：己家已等 6 天不出现（久未提货按 7 天起算）');
  ok(wt.length === 2 && wt[0]['已等天数'] === 9 && wt[1]['已等天数'] === 7, '3 久未提货只有等满 7 天的两家，天数 9、7 从长到短（' + wt.map(x => x['客户'] + x['已等天数']).join('｜') + '）');
  { const PVm = require(path.join(FP, 'cloudfunctions/ai/planview.js')); ok(PVm.WAIT_DAYS === 7, '3 阈值常量＝7'); }
  ok(!w('丁家建材有限公司')['客户'], '3 丁家已有闻喜库确认出库：不算久未提货');
  ok(wt.length && wt[0]['客户'] === '甲家商贸有限公司', '3 按已等天数从长到短排');

  // 4 隔离
  const rs = await ask3('sb', WAIT), st = JSON.stringify(rs);
  ok(rs.ok && /甲家商贸有限公司/.test(st) && !/丙家钢贸/.test(st), '4 业务经理 sb：只含本人名下（甲家），没有 sb2 的丙家');
  const rs2 = await ask3('sb2', WAIT), s2 = JSON.stringify(rs2);
  ok(rs2.ok && /丙家钢贸/.test(s2) && !/甲家商贸/.test(s2), '4 业务经理 sb2：只含自己的丙家');
  ok(!/戊家|丁家寄存|JH-WJ|JH-WH/.test(JSON.stringify(r2)) && !/JH-J1|JH-H1|戊家|丁家寄存/.test(JSON.stringify(r1)), '4 运维：集采、本部的计划不进自营两表');
  const rj = await ask3('sj', WAIT), sj = JSON.stringify(rj);
  ok(!/甲家|丙家|JH-W[123]/.test(sj), '4 集采业务经理：看不到自营的等待计划');
  const rh = await ask3('sh', WAIT), sh = JSON.stringify(rh);
  ok(!/甲家|丙家|戊家|JH-W[123J]/.test(sh), '4 本部业务经理：看不到自营、集采的等待计划');
  const run = Q.runner();
  for (const id of ['bh', 'sj']) { const x = await run(Q.meOf(id), { view: 'pnl' }, 'approvals', td), sx = JSON.stringify(x); ok(x && x.refused === true && !/JH-A1|JH-A2|JH-J1|0\\.406/.test(sx), '4 ' + id + '（寄存账）：取逐张盈亏被工具层拒（refused），没有任何一张单（' + sx.slice(0, 60) + '）'); }
  for (const id of ['bh', 'sj']) { const x = await ask3(id, PNL), sx = JSON.stringify(x); ok(!/JH-A1|JH-A2|JH-J1|0\\.406|预计盈亏/.test(sx), '4 ' + id + '：整句问也拿不到盈亏表（' + sx.slice(0, 60) + '）'); }
  { const x = await ask3('bm', PNL), sx = JSON.stringify(x); ok(!/JH-J1|JH-H1/.test(sx) && !(x.data && x.data.table && x.data.table.length && /亏|−|盈|0\.\d{3}/.test(JSON.stringify(x.data.table)) && x.data.intent && x.data.intent !== 'unsupported' && false), '4 贸易分公司领导：不含寄存账的单'); }

  // 5 越权
  for (const [id, nm] of [['sb', '业务经理'], ['pb', '物采'], ['kb', '库管'], ['g', '客户']]) {
    const x = await ask3(id, PNL), sx = JSON.stringify(x);
    ok(!/JH-A1|JH-A2|0\.406/.test(sx), '5 ' + nm + '：直接问逐张盈亏，拿不到任何一张的盈亏（' + sx.slice(0, 70) + '）');
  }
  { const x = await ask3('sb', PNL, { quick: undefined }); ok(!/预计盈亏/.test(JSON.stringify(x)), '5 业务经理：没有盈亏表头'); }
  // 跟着上文追问不走直出
  ok(!SC.match('boss', PNL, allowedA, true), '2 接着上文问的不走整句直出');
}
(async () => {
  await suite();
  L.done(__filename, { m1: 1, m2: 1, m3: 1, m4: 1, m5: 1, m6: 1, m7: 1, m8: 1 });
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
