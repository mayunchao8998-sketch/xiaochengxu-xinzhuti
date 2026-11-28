// 2026-10-17 AI 页「我的数」：按岗位拼几张卡的数，全部复用 assistant.answer 里已有的工具（不调模型、不新造金额算法）。
//   岗位与隔离全部沿用工具自己的判断：库存只给公司领导（含贸易分公司领导）和贸易分公司业务经理，分公司／科室领导没有；
//   额度只给公司领导、贸易分公司领导、运维（credit 工具自己再认一次）；业务经理的待开票、我的计划只算自己名下。
const orgunits = require('./orgunits.js');
const T3 = n => Number(n || 0).toFixed(3);
// 2026-10-19 问085 y3：吨数一律从订单明细行（items.weight）求和，三位小数；不走出库工具的两位取整值
const wOf = o => (o.items || []).reduce((a, it) => a + Number((it && it.weight) || 0), 0);
const sumT = (os, pred) => Math.round(os.filter(pred).reduce((a, o) => a + wOf(o), 0) * 1000) / 1000;
const isOut = o => !!o && !o.voided && (o.mode === 'out' || o.mode === 'direct');
const isIn = o => !!o && !o.voided && o.mode === 'in';
const inSpan = (o, a, b) => String(o.date || '') >= a && String(o.date || '') <= b;
function isUnitBoss(me, data) { return !!(me && me.role === 'boss' && data.unitScope(me)); }
async function build(me, today, env, asst, data, db) {
  const role = me && me.role;
  const cards = [];
  const ub = isUnitBoss(me, data);
  const tradeSales = role === 'sales' && String(me.orgUnit || '') === '贸易分公司';
  let planW = null, taskW = null;   // 问085 y3：盯计划（业务经理）、盯任务（运维）小组件，定稿「我的数」底部左格
  const safe = async f => { try { return await f(); } catch (e) { return null; } };
  const ask = (intent, args) => safe(() => asst.answer(me, intent, args || {}, today, env));
  // 库存：公司领导（含贸易分公司领导）、贸易分公司业务经理
  //   公司领导展开三格（定稿）：今日出库（吨）＝今天的出库＋直发吨数；在途（吨）＝已批准计划里还没出库的吨数（计划吨数减去挂着该计划号的未作废出库吨数）；批次＝在库还剩货的入库单数
  //   业务经理（贸易分公司）的出库按名下算、与全公司在库不同口径，仍只给「在库」一格
  if ((role === 'boss' && !ub) || tradeSales) {
    const r = await ask('stock');
    const c = r && r.data && Array.isArray(r.data.cells) ? r.data.cells[0] : null;
    if (c && c.v !== undefined) {
      let cells = [{ k: '在库', v: String(c.v), u: '吨' }];
      if (role === 'boss') {
        cells = [];
        let osAll = null;
        try { osAll = await env.orders(); } catch (e) { osAll = null; }
        if (osAll) cells.push({ k: '今日出库', v: T3(sumT(osAll, o => isOut(o) && inSpan(o, today, today))), u: '吨' });
        let ps = null;
        try { ps = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (e) { ps = null; }
        if (osAll && ps) {
          const cut = require('./core.js').ymdAdd(today, -30);   // 同计划进度工具：批准满 30 天仍无出库挂靠的老计划不再算在途
          const shipped = {};
          osAll.filter(o => isOut(o) && o.planId).forEach(o => { shipped[String(o.planId)] = (shipped[String(o.planId)] || 0) + wOf(o); });
          const left = ps.filter(p => p && p.status === 'approved' && String(p.planDate || '') >= cut).reduce((a, p) => a + Math.max(0, Number(p.totalWeight || 0) - (shipped[String(p._id)] || 0)), 0);
          cells.push({ k: '在途', v: T3(Math.round(left * 1000) / 1000), u: '吨' });
        }
        if (Array.isArray(c.src)) { const ids = {}; c.src.forEach(x => { if (x) ids[String(x.id || x.code)] = 1; }); cells.push({ k: '批次', v: String(Object.keys(ids).length), u: '' }); }
      }
      cards.push({ key: 'stock', title: '库存', main: { v: String(c.v), u: '吨' }, cells: cells });
    }
  }
  // 待开票：领导、业务经理（业务只算自己客户，工具内部已按本人过滤）
  if (role === 'boss' || role === 'sales') {
    const r = await ask('unbilled');
    if (r && !r.refused && Array.isArray(r.table)) {
      const n = r.more && Number(r.more.total) ? Number(r.more.total) : r.table.length;
      cards.push({ key: 'unbilled', title: '待开票', main: { v: String(n), u: '单' }, cells: [{ k: '待开票', v: String(n), u: '单' }] });
    }
  }
  // 我的计划：业务经理（待审批＝待领导审批＋客户提交待你确认；已下发＝已批准）
  if (role === 'sales') {
    let ps = null;
    try { ps = await (env.plansStrict ? env.plansStrict() : env.plans()); } catch (e) { ps = null; }
    if (ps) {
      const mine = asst.minePlans(ps, me);
      const pend = mine.filter(p => p.status === 'pending' || p.status === 'customer_submitted').length;
      const appr = mine.filter(p => p.status === 'approved').length;
      cards.push({ key: 'plans', title: '我的计划', main: null, cells: [{ k: '待审批', v: String(pend), u: '' }, { k: '已下发', v: String(appr), u: '' }] });
      // 盯计划｜本周：本人名下本周新提的计划单数、其中已下发（已批准）的单数；只数 minePlans（本人名下）
      const wk0 = require('./core.js').ymdAdd(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));
      const wk = mine.filter(p => String(p.planDate || '') >= wk0 && String(p.planDate || '') <= today);
      planW = { title: '盯计划', sub: '本周', cells: [{ k: '新增', v: String(wk.length), u: '单' }, { k: '已下发', v: String(wk.filter(p => p.status === 'approved').length), u: '单' }] };
    }
  }
  // 额度：公司领导、贸易分公司领导、运维（credit 工具自己再认一次，分公司／科室领导拒）
  if ((role === 'boss' && !ub) || role === 'admin' || role === 'sales') {   // 问736：业务经理也给额度卡（只读；credit 工具按单位判据自己再认一次，不够格的拒、不出卡）
    const r = await ask('credit');
    if (r && !r.refused && Array.isArray(r.table) && r.table.length >= 3) {
      const g = k => { const x = r.table.filter(t => t['项目'] === k)[0]; return x ? String(x['万元']) : ''; };
      if (g('额度')) cards.push({ key: 'credit', title: '额度', main: { v: g('额度'), u: '万元' }, cells: [{ k: '额度', v: g('额度'), u: '万元' }, { k: '已用', v: g('已用'), u: '万元' }, { k: '可用', v: g('可用'), u: '万元' }], low: !!(r.cash && r.cash.low) });
    }
  }
  { const lk = require('./lockslot.js').mineCard(me, asst); if (lk) cards.push(lk); }   // 问088 L363：业务经理看不到预付额度，位置给锁形＋岗位名
  // 2026-10-17 审核退回三：计数类小项（只读、只数件数，不算金额；每项只给对应岗位，其余岗位拿不到）
  const dbc = db ? db() : null, cmd = dbc ? dbc.command : null;
  const cnt = async f => { try { const r = await f(); return Number(r && r.total) || 0; } catch (e) { return null; } };
  const weekStart = require('./core.js').ymdAdd(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));   // 本周一
  // 库管：今日出库车数（沿用出库工具自己的口径：更正单不算车、作废不算）
  if (role === 'keeper') {
    const r = await ask('outbound');
    const n = r && r.data && Number.isFinite(Number(r.data.cars)) ? Number(r.data.cars) : null;
    if (n !== null) cards.push({ key: 'cars', title: '今日出库车数', main: { v: String(n), u: '车' }, cells: [{ k: '今日出库', v: String(n), u: '车' }] });
  }
  // 物采：有效询价数＝本人名下、仍待办（open／read）的询价任务（ai_trade_tasks 的 quote；只数本人 userId＋本岗位）
  if (role === 'purchase' && dbc) {
    const n = await cnt(() => dbc.collection('ai_trade_tasks').where({ userId: me._id, role: 'purchase', taskKind: 'quote', state: cmd.in(['open', 'read']) }).count());
    if (n !== null) cards.push({ key: 'inquiry', title: '有效询价', main: { v: String(n), u: '条' }, cells: [{ k: '有效询价', v: String(n), u: '条' }] });
  }
  // 运维：智能体失败任务＝外发通知（ai_trade_outbox）——今日失败＝终态失败（failed／blocked／unknown）且今天更新；待重试＝发送失败后排队重试（pending 且原因码 RETRY_）；累计＝终态失败总条数
  if (role === 'admin' && dbc) {
    const OB = () => dbc.collection('ai_trade_outbox');
    const FAILS = cmd.in(['failed', 'blocked', 'unknown']);
    const a = await cnt(() => OB().where({ state: FAILS, updatedAt: cmd.gte(today) }).count());
    const rt = await cnt(() => OB().where({ state: 'pending', reason: dbc.RegExp({ regexp: '^RETRY_' }) }).count());
    const all = await cnt(() => OB().where({ state: FAILS }).count());
    const wk0 = require('./core.js').ymdAdd(today, -((new Date(today + 'T00:00:00Z').getUTCDay() + 6) % 7));
    const okN = await cnt(() => OB().where({ state: 'accepted', updatedAt: cmd.gte(wk0) }).count());
    const failN = await cnt(() => OB().where({ state: FAILS, updatedAt: cmd.gte(wk0) }).count());
    if (okN !== null && failN !== null) taskW = { title: '盯任务', sub: '本周', cells: [{ k: '成功', v: String(okN), u: '条' }, { k: '失败', v: String(failN), u: '条' }] };   // 盯任务｜本周：外发通知本周成功／终态失败条数
    if (a !== null && rt !== null && all !== null) cards.push({ key: 'fail', title: '智能体失败任务', main: { v: String(a), u: '条' }, cells: [{ k: '今日失败', v: String(a), u: '' }, { k: '待重试', v: String(rt), u: '' }, { k: '累计', v: String(all), u: '' }] });
  }
  // 盯出入｜本周（小组件）：库管、公司领导（不含单位领导）。本周一到今天的入库吨数、出库吨数（出库含直发，更正单按负吨并入；吨数取明细行，三位小数）
  let widgets = null;
  if (role === 'keeper' || (role === 'boss' && !ub)) {
    let outT = null, inT = null;
    try { const os = await env.orders(); outT = sumT(os, o => isOut(o) && inSpan(o, weekStart, today)); inT = sumT(os, o => isIn(o) && inSpan(o, weekStart, today)); } catch (e) { outT = null; inT = null; }
    if (outT !== null && inT !== null) widgets = { io: { title: '盯出入', sub: '本周', cells: [{ k: '入库', v: T3(inT), u: '吨' }, { k: '出库', v: T3(outT), u: '吨' }] } };
  }
  // 盯进项｜本周（物采，问085 y3）：已收票＝本周核销的进项票张数（按票号去重，取采购单明细的核销日期）；待收票＝已结算、进项票还没核销的采购单数（同待办口径，单位按单）
  if (role === 'purchase') {   // 问1297-06 A14（11-22 用户令）：集采、本部的物采也出「盯进项」（推翻问358 的整块不出）
    try {
      const os = await env.orders();
      const ins = os.filter(o => o && !o.voided && o.mode === 'in' && !o.correctsCode);
      const nos = {};
      ins.forEach(o => (o.items || []).forEach(it => { const d = String((it && it.invoiceDate) || '').slice(0, 10); if (it && it.invoiced === true && d >= weekStart && d <= today) nos[String(it.invoiceNo || o._id)] = 1; }));
      const wait = ins.filter(o => o.settleStatus === 'settled' && o.invoiceStatus !== 'invoiced').length;
      widgets = Object.assign(widgets || {}, { inv: { title: '盯进项', sub: '本周', cells: [{ k: '已收票', v: String(Object.keys(nos).length), u: '张' }, { k: '待收票', v: String(wait), u: '单' }] } });
    } catch (e) { /* 读不到不凑 */ }
  }
  if (planW) widgets = { plan: planW };
  if (taskW) widgets = { task: taskW };
  return { role, today, cards, widgets };
}
module.exports = { build, T3 };
