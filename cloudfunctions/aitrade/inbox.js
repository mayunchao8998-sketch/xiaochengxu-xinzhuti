// AI 贸易 · 个人任务箱与已读（01 T06；02 §4 tradeList / tradeMarkRead）。
// 只按「本人＋当前岗位」查任务：任务原来给我不等于现在有权。列表与计数用同一个 where（tabWhere），读失败明说，不回空列表 / 0。
// 条目只给任务层字段（类型、优先级、状态、版本、未读）；业务内容按岗位裁剪的投影在 T05（view.js）接入。领导汇总不在这里。
'use strict';
const cloud = require('wx-server-sdk');
const store = require('./store');
const token = require('./token');
const ids = require('./ids');
const view = require('./view');
const { Rej, rejected } = require('./errors');
const { bjDay } = require('./runtime/bjday.js');
const _ = cloud.database().command;

const ACTIVE = ['open', 'read'];
const FINISHED = ['decided', 'done', 'transferred', 'superseded', 'invalid'];
// inbox 站内消息（全部本人任务）／mine 待我办／following 等他人（我这步已交、整件未结）／closed 已完成或失效／watch 观察
const TABS = {
  inbox: () => ({}),
  mine: () => ({ state: _.in(ACTIVE), priorityClass: _.in(['important', 'ordinary']) }),
  following: () => ({ state: 'waiting' }),
  closed: () => ({ state: _.in(FINISHED) }),
  watch: () => ({ state: _.in(ACTIVE), priorityClass: 'watch' })
};
const TYPE_RE = /^[A-Za-z_]{1,40}$/;
// 问444：智能体里只说小程序里的事——系统故障类（SYSTEM_FAILURE／diagnose）任务照常生成留作后台记录，但不进任何岗位的列表、计数和红点
const NOT_SYS = { taskKind: _.neq('diagnose'), type: _.neq('SYSTEM_FAILURE') };
function tabWhere(actor, tab, type, extra, ownOnly) {
  return _.and([tabWhere0(actor, tab, type, extra, ownOnly), NOT_SYS]);
}
function tabWhere0(actor, tab, type, extra, ownOnly) {
  const own = Object.assign({ userId: actor.userId, role: actor.role, recipientScope: actor.scopeKey, recipientOrgUnit: actor.orgUnit || '' }, TABS[tab](), type ? { type: type } : {}, extra || {});
  // 问163-2：运维在现有入口除本人任务外，还能看到公司领导的决策任务和业务/采购/库管各岗任务（只读列表照原样式；代点在详情里）
  if (actor.role !== 'admin' || ownOnly) return own;   // 未读数只算本人任务：运维代看不替领导标已读，不计入
  const more = Object.assign({}, TABS[tab](), type ? { type: type } : {}, extra || {});
  return _.or([own, Object.assign({ role: 'boss', taskKind: 'decide', recipientScope: 'role:boss' }, more),
    Object.assign({ role: 'boss', recipientScope: _.gte('unit:').and(_.lt('unit;')) }, more),   // 单位领导任务（范围 unit:*）
    Object.assign({ role: _.in(['sales', 'purchase', 'keeper']), recipientScope: _.in(['role:sales', 'role:purchase', 'role:keeper']) }, more)]);   // 业务/采购/库管各岗任务（客户任务、单位领导任务不列）
}
// 2026-10-03 审核返修建议 11：游标时间只认 store.iso() 写出的 ISO 串、_id 限长；对象 / 操作符 / 别的格式一律参数不完整
const CUR_U = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const enc = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function dec(s) {
  try { const o = JSON.parse(Buffer.from(String(s), 'base64url').toString('utf8')); return o && typeof o.u === 'string' && CUR_U.test(o.u) && typeof o.i === 'string' && o.i.length > 0 && o.i.length <= 128 ? o : null; } catch (e) { return null; }
}
const item = k => ({ taskId: k._id, caseId: k.caseId, type: k.type || null, taskKind: k.taskKind, priorityClass: k.priorityClass || null,
  state: k.state, version: k.version, unread: !k.readAt, updatedAt: k.updatedAt });

// 2026-10-04 T07：列表行投影——和详情同一份 projectForActor（岗位裁剪一致）。读不到/投不出的行 row=null，页面只显示类型名，不补数字。
// 第一个「数量」事实作主数，其后至多两个事实进数格；期限只有信号类案例带（rules.js 信号候选的 deadline），没有就不出。
const MAIN_PICK = ['availableMilli', 'shortMilli', 'gapMilli', 'physicalMilli', 'uncoveredMilli', 'confirmedUncoveredMilli', 'companyOrderMilli', 'companyDemandMilli'];
function rowOf(actor, task, cs, ver) {
  if (!cs || !ver) return null;
  let v;
  try { v = view.projectForActor(actor, { type: cs.type, scopeKey: cs.scopeKey, version: cs.currentVersion, priorityClass: cs.priorityClass, facts: ver.facts, scenarios: ver.scenarios }); } catch (e) { return null; }
  if (!v) return null;
  const main = MAIN_PICK.map(k => v.facts.find(f => f.field === k)).find(Boolean) || null;
  const grid = v.facts.filter(f => f !== main && f.kind !== 'text').slice(0, 2).map(f => ({ label: f.label, display: f.display }));
  return { title: view.headline(task.taskKind, actor.role, v), deadline: v.deadline, main: main ? { label: main.label, display: main.display } : null, grid: grid };
}

// 问092-2 #15：被范围规则隐藏的任务（scopeOk 不过）不计入各页签计数；最多核最近 200 条，超出部分保持原计数
const TAB_HAS = {
  inbox: k => true,
  mine: k => ACTIVE.indexOf(k.state) >= 0 && (k.priorityClass === 'important' || k.priorityClass === 'ordinary'),
  following: k => k.state === 'waiting',
  closed: k => FINISHED.indexOf(k.state) >= 0,
  watch: k => ACTIVE.indexOf(k.state) >= 0 && k.priorityClass === 'watch'
};
const TRIM_MAX = 1000;
async function trimHidden(actor, type, counts, ev) {
  // 问1300-07 遗留：原来只核最近 200 条、超出的保持原计数，别账任务多于 200 条时角标会带出别账的数；现在分页核到 TRIM_MAX 条为止（单页 100，库单页上限）。
  //   超过 TRIM_MAX 仍未核完的，把没核到的数按「不可见」处理（每个页签计数封顶为已核到的可见数）——宁少不多，不泄别账条数
  let rows = [];
  const K0 = store.trade('ai_trade_tasks'), W0 = tabWhere(actor, 'inbox', type);
  for (let sk = 0; sk < TRIM_MAX; sk += 100) {
    const pg = (await K0.where(W0).orderBy('updatedAt', 'desc').orderBy('_id', 'desc').skip(sk).limit(100).get()).data || [];
    rows = rows.concat(pg);
    if (pg.length < 100) break;
  }
  const scanned = rows.length >= TRIM_MAX && counts.inbox > rows.length ? rows.length : -1;   // -1＝全核完了
  const cids = rows.map(k => k.caseId).filter((x, i, a) => x && a.indexOf(x) === i);
  if (scanned < 0 && !cids.length && !rows.some(k => Array.isArray(k.linkedBusinessRefs) && k.linkedBusinessRefs.length)) return;   // 问1300-20：没有 caseId 的任务也要过账闸，不能因无案例就整体跳过
  const bk = {};   // 问1300-07：挂别家账单据的任务（与列表同一道账闸）也不计入角标
  for (const k of rows) if (Array.isArray(k.linkedBusinessRefs) && k.linkedBusinessRefs.length && await require('./bookfence').denied(actor, k, ev, store.biz)) bk[k._id] = true;
  const byCase = {};
  for (let i = 0; i < cids.length; i += 100) ((await store.trade('ai_trade_cases').where({ _id: _.in(cids.slice(i, i + 100)) }).get()).data || []).forEach(c => { byCase[c._id] = c; });
  rows.forEach(k => {
    const c = byCase[k.caseId];
    if (!bk[k._id] && (!c || store.scopeOk(k, c, store.viewAs(actor, k)))) return;
    Object.keys(TAB_HAS).forEach(t => { if (TAB_HAS[t](k) && counts[t] > 0) counts[t] -= 1; });
    if (!k.readAt && counts.unread > 0) counts.unread -= 1;
  });
  // 问421：同一件事（caseId）分给几个岗位办，界面合成一条，计数也只算一次（只对看得见的任务）
  const seenT = {}, vis = {};   // vis：已核到的可见条数（去重后），超出 TRIM_MAX 没核完时拿它封顶
  rows.forEach(k => {
    const c = byCase[k.caseId];
    if (bk[k._id] || (c && !store.scopeOk(k, c, store.viewAs(actor, k)))) return;
    if (!c) { Object.keys(TAB_HAS).forEach(t => { if (TAB_HAS[t](k)) vis[t] = (vis[t] || 0) + 1; }); if (!k.readAt) vis.unread = (vis.unread || 0) + 1; return; }   // 没案例的任务可见（首轮已按「不隐藏」处理），不去重，只记入封顶数
    const dup = (t, hit) => { if (!hit) return; const key = t + '|' + (k.caseId || k._id); if (seenT[key]) { if (counts[t] > 0) counts[t] -= 1; } else { seenT[key] = 1; vis[t] = (vis[t] || 0) + 1; } };
    Object.keys(TAB_HAS).forEach(t => dup(t, TAB_HAS[t](k)));
    dup('unread', !k.readAt);
  });
  if (scanned >= 0) Object.keys(counts).forEach(t => { counts[t] = Math.min(counts[t], vis[t] || 0); });   // 超出核查上限：没核到的当不可见，计数封顶为已核到的可见数
}

async function list(actor, ev) {
  ev = ev || {};
  const tab = ev.tab === undefined ? 'mine' : ev.tab;
  if (!Object.prototype.hasOwnProperty.call(TABS, tab)) return rejected('BAD_REQUEST', '参数不完整');
  if (ev.type !== undefined && ev.type !== null && !TYPE_RE.test(String(ev.type))) return rejected('BAD_REQUEST', '参数不完整');
  const limit = ev.limit === undefined ? 20 : ev.limit;
  if (!Number.isInteger(limit) || limit < 1 || limit > 20) return rejected('BAD_REQUEST', '参数不完整');
  let cur = null;
  if (ev.cursor !== undefined && ev.cursor !== null) { cur = dec(ev.cursor); if (!cur) return rejected('BAD_REQUEST', '参数不完整'); }
  const type = ev.type || null;
  const base = tabWhere(actor, tab, type);
  // 游标：(updatedAt, _id) 降序；同时间按 _id，翻页不重不漏（索引 tasks(userId,state,updatedAt,_id)）
  const w = cur ? _.and([base, _.or([{ updatedAt: _.lt(cur.u) }, { updatedAt: cur.u, _id: _.lt(cur.i) }])]) : base;
  const K = store.trade('ai_trade_tasks');
  let rows, counts = {};
  try {
    rows = (await K.where(w).orderBy('updatedAt', 'desc').orderBy('_id', 'desc').limit(limit + 1).get()).data || [];
    for (const t of Object.keys(TABS)) counts[t] = (await K.where(tabWhere(actor, t, type)).count()).total;
    counts.unread = (await K.where(tabWhere(actor, 'inbox', type, { readAt: null }, true)).count()).total;
  } catch (e) {
    console.error('[aitrade] list', e && e.message);
    return { ok: false, code: 'LIST_READ_FAILED', msg: '读取失败，请稍后再试', completion: 'unknown' };
  }
  try { await trimHidden(actor, type, counts, ev); } catch (e) { console.error('[aitrade] list counts 过滤', e && e.message); }   // 问092-2 #15：counts 与 items 同过滤（读失败保留原计数）
  const more = rows.length > limit;
  const page = rows.slice(0, limit);
  const rowMap = {}, hide = {};
  try {   // 行投影读失败不拖垮列表：该行 row=null
    const cids = page.map(k => k.caseId).filter((x, i, a) => x && a.indexOf(x) === i);
    if (cids.length) {
      const cases = (await store.trade('ai_trade_cases').where({ _id: _.in(cids) }).get()).data || [];
      const byCase = {}; cases.forEach(c => { byCase[c._id] = c; });
      const vids = page.map(k => byCase[k.caseId] ? ids.versionId(k.caseId, byCase[k.caseId].currentVersion) : null).filter((x, i, a) => x && a.indexOf(x) === i);
      const vers = vids.length ? ((await store.trade('ai_trade_versions').where({ _id: _.in(vids) }).get()).data || []) : [];
      const byVer = {}; vers.forEach(x => { byVer[x._id] = x; });
      page.forEach(k => { const c = byCase[k.caseId]; if (c && !store.scopeOk(k, c, store.viewAs(actor, k))) hide[k._id] = true; else if (c) rowMap[k._id] = rowOf(store.viewAs(actor, k), k, c, byVer[ids.versionId(k.caseId, c.currentVersion)]); });   // 审核 10-04：案例范围对不上当前身份（换公司／换单位后）的条目不出，不只丢 row
    }
  } catch (e) { console.error('[aitrade] list rows', e && e.message); }
  try { for (const k of page) if (!hide[k._id] && Array.isArray(k.linkedBusinessRefs) && k.linkedBusinessRefs.length && await require('./bookfence').denied(actor, k, ev, store.biz)) hide[k._id] = true; } catch (e) { console.error('[aitrade] list 账闸', e && e.message); }   // 问1300-07：站内信列表也不出挂别家账单据的任务（点进详情另有闸）
  const last = page[page.length - 1];
  // 问421：同一件事（caseId）合成一条，各岗位的办理状态放 parts（运维代看领导／库管等任务时才会有多条）
  const merged = [], byKey = {};
  page.filter(k => !hide[k._id]).forEach(k => {
    const key = k.caseId || k._id, part = { role: k.role, taskKind: k.taskKind, type: k.type || null, state: k.state };
    if (byKey[key]) {
      const cur = byKey[key], parts = cur.parts.concat([part]);
      if (k.role === 'boss' && cur.parts[0].role !== 'boss') { const bi = merged.indexOf(cur); byKey[key] = Object.assign(item(k), { row: rowMap[k._id] || null, parts: parts }); merged[bi] = byKey[key]; }   // 合成的一条以领导任务为主
      else cur.parts = parts;
      if (!k.readAt) byKey[key].unread = true;
      return;
    }
    byKey[key] = Object.assign(item(k), { row: rowMap[k._id] || null, parts: [part] });
    merged.push(byKey[key]);
  });
  return { ok: true, data: { tab: tab, items: merged, nextCursor: more && last ? enc({ u: last.updatedAt, i: last._id }) : null,
    counts: counts, asOfBJ: bjDay(Date.now()) } };
}

// 已读：只记 readAt、open→read；不加 rev（不让已发的决定 / 反馈令牌失效），不算完成
async function markRead(actor, ev) {
  ev = ev || {};
  if (typeof ev.taskId !== 'string' || !ev.taskId) return rejected('BAD_REQUEST', '参数不完整');
  return store.runWrite(actor, 'tradeMarkRead', ev, {
    payload: { taskId: ev.taskId },
    verify: async () => {
      const c = token.verify(actor, ev.actionToken, 'tradeMarkRead');
      if (c.targetKind !== 'task' || c.targetId !== ev.taskId) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
      if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
      return c;
    },
    body: async (t) => {
      const K = t.trade('ai_trade_tasks');
      const task = await store.getDoc(K, ev.taskId);
      if (!task || task.userId !== actor.userId || task.role !== actor.role || !store.scopeOk(task, null, actor)) throw new Rej('TASK_NOT_FOUND', '没有找到这条任务');   // 审核返修二#10：不存在与不是你的同一个回答
      const now = store.iso();
      const patch = { readAt: task.readAt || now };
      if (task.state === 'open') patch.state = 'read';
      if (!task.readAt || patch.state) await K.doc(ev.taskId).update({ data: patch });
      return { data: { taskId: ev.taskId, state: patch.state || task.state, readAt: patch.readAt },
        audit: { objectRef: ev.taskId, beforeRev: task.rev, afterRev: task.rev } };
    }
  });
}
module.exports = { list: list, markRead: markRead, tabWhere: tabWhere, TABS: TABS };
