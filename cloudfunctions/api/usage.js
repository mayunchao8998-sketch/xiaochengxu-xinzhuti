// 2026-10-16 N03 使用记录周表：只记「谁（岗位）做了哪个动作、几次、用了几步几秒」，不记任何单据内容、客户名、价格；运维一人看。
// 记录点在 api 分发层办完之后（见 index.js 的 USAGE.note），客户端不改（客户端 api.js 与闻喜库共用，闻喜库前端零改动）。
// 客户、闻喜库只计「打开次数」（身份确认那一次调用），不记动作名。AI 建议采纳＝读 ai_trade_tasks 的决定类任务（给出＝建出的数，采纳＝决定为批准的数），不另存。
// 集合（仅云函数读写）：usage_week（_id＝周一日期_岗位_动作；n 次数、steps 步数合计、secs 秒数合计）、usage_active（_id＝周一日期_用户；本周活跃）。
'use strict';
const { bjDay, bjDayNo, dayOfNo, addDays, ymdOk } = require('./bjday.js');

const COLL_W = 'usage_week', COLL_A = 'usage_active';
const STAFF = ['sales', 'keeper', 'purchase', 'boss', 'admin'];
const ROLE_NAME = { sales: '业务经理', keeper: '库管', purchase: '物采', boss: '公司领导', admin: '运维', guest: '客户', wenxi: '闻喜库' };
// 不算「做了事」的动作（登录、已读、配置读取之类）
const SKIP = { me: 1, login: 1, logout: 1, markNoticeRead: 1, openIntent: 1, seenIntent: 1, getConfig: 1, resolveBiz: 1, register: 1, bindPhone: 1, bindTicket: 1, auditDupCode: 1 };   // 2026-10-17 审核：auditDupCode 是运维只读查重（d347 证库一字不写），不算做事
const LABEL = { submitPlan: '提计划', addOrder: '登记出入库', reviewPlan: '审批计划', savePrices: '录入价格', settleItem: '采购结算', markSaleInvoice: '开销售发票',
  settleSale: '销售结算', verifyOrder: '核对单据', keeperConfirmBill: '确认单据', issuePickup: '开提货单', uploadWarehouseBill: '传仓库单据', reviewRequest: '审批申请',
  applyRequest: '提申请', confirmPlan: '确认计划', reviewCustStock: '审批客户存货', submitCustStock: '提交存货', reviewUnitOut: '审批寄存出库', submitUnitOut: '提寄存出库',
  submitUnitIn: '提寄存入库', confirmUnitIn: '确认寄存入库', confirmUnitOut: '确认寄存出库', savePlanTrucks: '填车辆', fillLockTrucks: '锁货填车', fillPlanPrice: '补价', confirmPlanPrice: '确认价', resealOrder: '重封单据',
  addFundBatch: '加资金批次', setFundLimit: '设资金额度', carMedia: '车辆照片', reviewUser: '审批用户', handoverUser: '交接用户' };
const GAP = 180e3;   // 两次调用相隔超过 3 分钟＝另起一段操作

function weekOf(ms) { const d = bjDay(ms); const n = bjDayNo(d); return dayOfNo(n - ((n + 3) % 7)); }   // 北京周一
const burst = {};   // uid → { start, last, n }（本实例内存；跨实例会拆段，数是估计值）
const seen = {};    // week_uid → 1（本实例已写过的活跃标记）

async function bump(db, _, id, fields, inc) {
  const cmd = {}; Object.keys(inc).forEach(function (k) { cmd[k] = _.inc(inc[k]); });
  const u = await db.collection(COLL_W).doc(id).update({ data: cmd });
  if (u && u.stats && u.stats.updated > 0) return;
  const first = Object.assign({}, fields, inc);
  try { await db.collection(COLL_W).add({ data: Object.assign({ _id: id }, first) }); }
  catch (e) { await db.collection(COLL_W).doc(id).update({ data: cmd }); }   // 并发另一个先建了：改成累加
}
async function markActive(db, week, me) {
  const k = week + '_' + me._id;
  if (seen[k]) return;
  seen[k] = 1;
  try { await db.collection(COLL_A).add({ data: { _id: k, week: week, role: me.role, uid: String(me._id) } }); } catch (e) { /* 已有＝已记过 */ }
}

// 分发层办完调一次：event 只用来认动作名；res.ok 为真才算做成
// 问584-①3：me 是真人原身份（换账前）；book＝这次看的是哪本账（换账读才有，自己的账为空），记进单独一条，不和本人账混
async function note(db, _, me, action, res, nowMs, t0, book) {
  if (!me || !me._id || !action || SKIP[action]) return;
  const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now();
  const week = weekOf(now), role = String(me.role || '');
  const b = burst[me._id] = (burst[me._id] && now - burst[me._id].last <= GAP) ? burst[me._id] : { start: t0 > 0 ? t0 : now, last: now, n: 0 };
  b.n += 1; b.last = now;
  if (role === 'guest' || role === 'wenxi') return;           // 这两个岗位只数打开次数（见 noteOpen），不记动作
  if (!res || !res.ok) return;
  if (/^(q[A-Z]|my[A-Z]|list[A-Z])/.test(action)) return;       // 只记做事的动作，读不记
  await markActive(db, week, me);
  const bk = typeof book === 'string' && book ? book : '';
  await bump(db, _, week + '_' + role + '_' + action + (bk ? '_' + bk : ''), bk ? { week: week, role: role, action: action, book: bk } : { week: week, role: role, action: action }, { n: 1, steps: b.n, secs: Math.max(0, Math.round((now - b.start) / 1000)) });
}
// 身份确认那一次调用＝打开一次；客户、闻喜库记次数，其余岗位只记本周活跃
async function noteOpen(db, _, me, nowMs) {
  if (!me || !me._id) return;
  const now = Number(nowMs) > 0 ? Number(nowMs) : Date.now(), week = weekOf(now), role = String(me.role || '');
  if (role === 'guest' || role === 'wenxi') { await bump(db, _, week + '_' + role + '_open', { week: week, role: role, action: 'open' }, { n: 1, steps: 0, secs: 0 }); return; }
  await markActive(db, week, me);
}

function rangeOf(range, nowMs) {
  const w0 = weekOf(nowMs);
  if (range === 'last') return { weeks: [addDays(w0, -7)], prev: [addDays(w0, -14)], labels: ['上周', '前一周'] };
  if (range === '4w') return { weeks: [0, 7, 14, 21].map(d => addDays(w0, -d)), prev: [28, 35, 42, 49].map(d => addDays(w0, -d)), labels: ['近 4 周', '前 4 周'] };
  return { weeks: [w0], prev: [addDays(w0, -7)], labels: ['本周', '上周'] };
}
const isoOf = function (day) { return new Date(Date.parse(day + 'T00:00:00+08:00')).toISOString(); };

async function readList(q) { const out = []; for (let i = 0; i < 20; i++) { const r = await q.orderBy('_id', 'asc').skip(i * 1000).limit(1000).get(); const d = (r && r.data) || []; out.push.apply(out, d); if (d.length < 1000) break; } return out; }

async function weekTable(db, _, range, nowMs, usersColl) {
  const rg = rangeOf(range, Number(nowMs) > 0 ? nowMs : Date.now());
  const all = rg.weeks.concat(rg.prev);
  const wk = await readList(db.collection(COLL_W).where({ week: _.in(all) }));
  const ac = await readList(db.collection(COLL_A).where({ week: _.in(all) }));
  const roster = [];
  for (const r of STAFF) {
    let reg = 0;
    try { const c = await db.collection(usersColl).where({ role: r, status: 'active', demo: _.neq(true) }).count(); reg = Number((c && c.total) || 0); } catch (e) { reg = 0; }
    const uniq = function (ws) { const s = {}; ac.filter(a => a.role === r && ws.indexOf(a.week) >= 0).forEach(a => { s[a.uid] = 1; }); return Object.keys(s).length; };
    roster.push({ role: r, name: ROLE_NAME[r], reg: reg, cur: uniq(rg.weeks), prev: uniq(rg.prev) });
  }
  const agg = {};
  wk.filter(x => rg.weeks.indexOf(x.week) >= 0 && x.action !== 'open').forEach(function (x) {
    const k = x.role + '|' + x.action; const a = agg[k] || (agg[k] = { role: x.role, action: x.action, n: 0, steps: 0, secs: 0 });
    a.n += Number(x.n) || 0; a.steps += Number(x.steps) || 0; a.secs += Number(x.secs) || 0;
  });
  const top = Object.keys(agg).map(k => agg[k]).sort((a, b) => b.n - a.n || (a.action < b.action ? -1 : 1)).slice(0, 12).map(a => ({
    role: a.role, roleName: ROLE_NAME[a.role] || a.role, action: a.action, label: LABEL[a.action] || a.action,
    n: a.n, steps: a.n ? Math.round(a.steps / a.n) : 0, secs: a.n ? Math.round(a.secs / a.n) : 0 }));
  const opens = {};
  ['guest', 'wenxi'].forEach(function (r) {
    const s = function (ws) { return wk.filter(x => x.role === r && x.action === 'open' && ws.indexOf(x.week) >= 0).reduce((t, x) => t + (Number(x.n) || 0), 0); };
    opens[r] = { name: ROLE_NAME[r], cur: s(rg.weeks), prev: s(rg.prev) };
  });
  // AI 建议：决定类任务，按建出的时间落在哪一周；采纳＝已决定且决定是批准
  const lo = isoOf(rg.weeks[rg.weeks.length - 1]), hi = isoOf(addDays(rg.weeks[0], 7));
  let tasks = [];
  try { tasks = await readList(db.collection('ai_trade_tasks').where({ taskKind: 'decide', createdAt: _.gte(lo) })); } catch (e) { tasks = []; }
  tasks = tasks.filter(t => String(t.createdAt || '') < hi);
  const byRole = {};
  tasks.forEach(function (t) {
    if (t.state === 'superseded' || t.state === 'invalid') return;   // 被新建议顶掉或作废的不算给出
    const r = String(t.role || ''); const a = byRole[r] || (byRole[r] = { given: 0, adopted: 0 });
    a.given += 1; if (t.state === 'decided' && t.result && t.result.decision === 'approve') a.adopted += 1;
  });
  const ai = Object.keys(byRole).sort().map(r => ({ role: r, name: ROLE_NAME[r] || r, given: byRole[r].given, adopted: byRole[r].adopted,
    rate: byRole[r].given ? Math.round(byRole[r].adopted * 100 / byRole[r].given) : 0 }));
  const gv = ai.reduce((t, x) => t + x.given, 0), ad = ai.reduce((t, x) => t + x.adopted, 0);
  return { range: range === 'last' || range === '4w' ? range : 'cur', labels: rg.labels, roster: roster, top: top, opens: opens,
    ai: { given: gv, adopted: ad, rejected: gv - ad, byRole: ai } };
}

function resetMemory() { Object.keys(burst).forEach(function (k) { delete burst[k]; }); Object.keys(seen).forEach(function (k) { delete seen[k]; }); }   // 演练用：清本实例内存

module.exports = { resetMemory, COLL_W, COLL_A, STAFF, SKIP, LABEL, note, noteOpen, weekTable, weekOf };
