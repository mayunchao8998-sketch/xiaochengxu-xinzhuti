// AI 贸易 · 通知队列与本人提醒偏好（01 T06；02 §2 outbox、§8；03 §2 priorityClass）。
// 站内为准：任务本身就是站内记录；站外（微信订阅）只是附加，任何一项不明（开关 / APPID / 模板 / 名单 / 授权）就不发、留可见原因。
// 每人每版每类一条（outboxId 确定性），无变化不重复发。worker 领用 lease 120 秒＋fence 递增；先置 sending 再调接口，
// 过期的 sending 一律记 unknown、不重发；接口明确拒授权 refused 不重试；旧 fence 提交拒绝。
'use strict';
const cloud = require('wx-server-sdk');
const store = require('./store');
const ids = require('./ids');
const token = require('./token');
const recipients = require('./recipients');
const gate = require('./gate');
const { Rej, rejected } = require('./errors');
const { bjDay, ymdOk } = require('./runtime/bjday.js');
const _ = cloud.database().command;

const LEASE_MS = 120000;
// 站外消息点开的任务详情页；页面缺失时站外一律不发（blocked DETAIL_PAGE_NOT_READY），站内照常
const DETAIL_PAGE = 'pages/aitrade/detail';   // 2026-10-12 用户令「外发通知开」：T07 页面已注册（app.json 分包 pages/aitrade），接上
const MAX_ATTEMPT = 3;
// 旧审批订阅模板（api/index.js SUBSCRIBE_TMPLS）：经营推荐不许借用
const APPROVAL_TMPL_IDS = ['OkjyRpAkO5kCFnX-j7QWh4Yy_6aIUIZpeAfcEXM-Sjw', 'PM1slg6kDSTVihewKuP8sxD4rfkSFkS5RyA_dboF7Ew'];
const CASE_TYPES = ['OLD_STOCK_SALE', 'DEMAND_STOCK_MATCH', 'QUICK_TRADE', 'REPLENISH_GAP', 'HOLD_OPPORTUNITY', 'PLAN_CHANGE', 'STOCK_CHECK',
  'MATERIALS_CHECK', 'CUSTOMER_PLAN_HELP', 'CASH_REVIEW', 'SYSTEM_FAILURE', 'PROFIT_REMIND'];
// 2026-10-16 G15～G20 盈利主动提醒：不是经营任务，只借站外通道；与任务通知共用同一条每人每天上限、同一免打扰窗口。PROFIT_REMIND 可被本人静音
const REMIND_TYPE = 'PROFIT_REMIND', REMIND_PAGE = 'pages/aiask/index';
const REMIND_ROLES = ['boss', 'admin', 'purchase', 'sales'];
const GUEST_NON_COMMERCIAL = ['CUSTOMER_PLAN_HELP'];   // 订单帮助；其余对客户都算商业推荐（M10）

// ---------- 北京时间 ----------
const BJ = 8 * 3600000, DAY = 86400000;
function hm(s) { const m = /^(\d{2}):(\d{2})$/.exec(String(s || '')); if (!m || +m[1] > 23 || +m[2] > 59) return null; return +m[1] * 60 + +m[2]; }
// 2026-10-15 审核 9：免打扰代码默认 22:00～07:00（用户令：22～7 点不推）；配置 quietHoursBJ 只能调整这个窗口，没配、写坏、起止相同都落回默认，不能靠配置关掉
const DEFAULT_QUIET = '22:00-07:00';
function parseQuiet(str) {
  const p = String(str || '').split(/[～~\-–]/);
  if (p.length !== 2) return null;
  const a = hm(p[0].trim()), b = hm(p[1].trim());
  return a === null || b === null || a === b ? null : { a: a, b: b };
}
function quietOf(cfg) { return parseQuiet(cfg && cfg.quietHoursBJ) || parseQuiet(DEFAULT_QUIET); }
// 每人每天站外最多 3 条（北京日）；配置 notify.dailyCap 只能调小
const DAILY_CAP = 3;
function capOf(cfg) { const c = cfg && cfg.notify && cfg.notify.dailyCap; return Number.isInteger(c) && c > 0 ? Math.min(c, DAILY_CAP) : DAILY_CAP; }
const minOfDay = ms => Math.floor(((ms + BJ) % DAY) / 60000);
const dayStart = ms => ms - ((ms + BJ) % DAY);                    // 当天北京 00:00 的 UTC 毫秒
function inQuiet(q, ms) { if (!q) return false; const m = minOfDay(ms); return q.a < q.b ? (m >= q.a && m < q.b) : (m >= q.a || m < q.b); }
function quietEnd(q, ms) { let t = dayStart(ms) + q.b * 60000; if (t <= ms) t += DAY; return t; }
// 2026-10-18 问085：本人提醒偏好（集合 ai_remind_pref，_id＝用户 id，api 的 setAiRemindPref 写）。只许比默认更严：
//   on=false 不推；每天上限取偏好与默认（含配置）里更小的；不打扰时段与默认窗口叠加（偏好起 18～22 点、止 7～10 点才认，其余当没设）
function remindPrefOf(d) {
  const o = { on: true, cap: DAILY_CAP, quiet: null, quiet2: null };
  if (!d || typeof d !== 'object') return o;
  if (d.on === false || d.paused === true) o.on = false;   // 问088 L364：暂停所有提醒等同关
  if (Number.isInteger(d.dailyMax) && d.dailyMax >= 1 && d.dailyMax <= DAILY_CAP) o.cap = d.dailyMax;
  if (Number.isInteger(d.quietFrom) && d.quietFrom >= 18 && d.quietFrom <= 22 && Number.isInteger(d.quietTo) && d.quietTo >= 7 && d.quietTo <= 10) o.quiet = { a: d.quietFrom * 60, b: d.quietTo * 60 };
  const m = d.quietMy;   // 问088 L372：个人静音时段（白天一段），叠加在默认窗口之上，只会更严
  if (m && typeof m === 'object' && Number.isInteger(m.from) && Number.isInteger(m.to) && m.from >= 8 && m.to <= 21 && m.from < m.to) o.quiet2 = { a: m.from * 60, b: m.to * 60 };
  return o;
}
const capWith = (cfg, rp) => Math.min(capOf(cfg), rp ? rp.cap : DAILY_CAP);
function quietEndWith(cfg, rp, ms) {   // 默认窗口与偏好窗口都躲开：顺延到两个窗口都过去
  const qs = [quietOf(cfg)].concat(rp && rp.quiet ? [rp.quiet] : []).concat(rp && rp.quiet2 ? [rp.quiet2] : []);
  let t = ms;
  for (let i = 0; i < 4; i++) { const q = qs.find(x => inQuiet(x, t)); if (!q) break; t = quietEnd(q, t); }
  return t;
}
const inQuietWith = (cfg, rp, ms) => inQuiet(quietOf(cfg), ms) || !!(rp && rp.quiet && inQuiet(rp.quiet, ms)) || !!(rp && rp.quiet2 && inQuiet(rp.quiet2, ms));
function nextDigest(d, ms) { let t = dayStart(ms) + d * 60000; if (t < ms) t += DAY; return t; }
// 普通摘要到点发；重要变化即时；都避开免打扰（配置没有「重要可打断」就不打断）
function plannedAt(cfg, cls, now) {
  const q = quietOf(cfg);
  let t = now;
  if (cls === 'ordinary') { const d = hm(cfg.digestTimeBJ); if (d === null) return null; t = nextDigest(d, now); }
  if (inQuiet(q, t)) t = quietEnd(q, t);
  return t;
}

// ---------- 偏好 ----------
const prefId = userId => 'PREF_' + ids.sha('pref', userId);
async function readPref(userId) {
  const d = await store.getDoc(store.trade('ai_trade_config'), prefId(userId));
  return d || { rev: 0, mutedTypes: [], reviewAt: null, externalOptIn: false };
}

// ---------- 能否站外发（任一项不明就不发，留原因） ----------
function tmplOf(cfg, cls) {
  const t = cfg.notify && cfg.notify.templates && cfg.notify.templates[cls];
  if (!t || typeof t.id !== 'string' || !t.id || t.verified !== true || t.purpose !== 'trade') return { err: 'TEMPLATE_NOT_READY' };
  if (APPROVAL_TMPL_IDS.indexOf(t.id) >= 0) return { err: 'TEMPLATE_IS_APPROVAL' };
  if (!t.fields || typeof t.fields.title !== 'string' || typeof t.fields.time !== 'string') return { err: 'TEMPLATE_NOT_READY' };
  return { t: t };
}
// 小程序订阅授权要用的模板 id：配置齐备（外发开、模板已验证、非审批模板）的才下发；前端据此 wx.requestSubscribeMessage，模板 id 不写死在前端
function tmplIdsToAsk(cfg) {
  const n = (cfg && cfg.notify) || {};
  if (n.externalEnabled !== true) return [];
  const out = [];
  ['important', 'ordinary'].forEach(cls => { const r = tmplOf(cfg, cls); if (r.t && out.indexOf(r.t.id) < 0) out.push(r.t.id); });
  return out;
}
function blockReason(cfg, task, pref, appid) {
  const n = cfg.notify || {};
  if (n.externalEnabled !== true) return 'EXTERNAL_OFF';
  if (typeof n.appid !== 'string' || !n.appid || n.appid !== appid) return 'APPID_UNKNOWN';
  const tp = tmplOf(cfg, task.priorityClass);
  if (tp.err) return tp.err;
  if (n.environment !== 'production' && n.environment !== 'test') return 'ENV_UNKNOWN';
  if (n.environment === 'test' && !(Array.isArray(n.allowUserIds) && n.allowUserIds.indexOf(task.userId) >= 0)) return 'NOT_IN_ALLOWLIST';
  if (task.role === 'guest' && GUEST_NON_COMMERCIAL.indexOf(task.type) < 0 && !(cfg.customer && cfg.customer.commercialAdvice === true)) return 'COMMERCIAL_NOT_ALLOWED';
  if (pref.externalOptIn !== true) return 'NOT_OPTED_IN';
  if ((pref.mutedTypes || []).indexOf(task.type) >= 0) return 'MUTED';
  if (task.priorityClass === 'ordinary' && hm(cfg.digestTimeBJ) === null) return 'DIGEST_NOT_SET';
  return null;
}
function runtimeAppid() {
  const e = String(process.env.NOTICE_APPID || '').trim();
  if (e) return e;
  try { return (cloud.getWXContext() || {}).APPID || ''; } catch (e2) { return ''; }
}
const outboxId = (k, ch) => ids.sha('outbox', 'notify', k.caseId, k.version, k._id, k.userId, ch, k.priorityClass);

// 扫描 / 出新版本后调：给这些任务各排一条站外通知（watch 只在站内）。重复调用不重复排。
async function enqueue(taskIds, cfg, deps) {
  const appid = (deps && deps.appid !== undefined) ? deps.appid : runtimeAppid();
  const K = store.trade('ai_trade_tasks'), O = store.trade('ai_trade_outbox');
  const out = [];
  for (const tid of taskIds || []) {
    const k = await store.getDoc(K, tid);
    if (!k || !k.userId || ['open', 'read'].indexOf(k.state) < 0 || k.priorityClass === 'watch') continue;
    if (k.taskKind === 'diagnose' || k.type === 'SYSTEM_FAILURE') continue;   // 问444：系统故障不推送，只留后台记录
    const id = outboxId(Object.assign({ _id: tid }, k), 'wechat');
    if (await store.getDoc(O, id)) { out.push({ id: id, state: 'exists' }); continue; }
    const why = blockReason(cfg, k, await readPref(k.userId), appid);
    const now = Date.now();
    const doc = { _id: id, kind: 'notify', caseId: k.caseId, version: k.version, taskId: tid, userId: k.userId, role: k.role, channel: 'wechat',
      notificationType: k.priorityClass, idempotencyKey: id, state: why ? 'blocked' : 'pending', reason: why, lease: null, fence: 0, attempt: 0,
      nextAt: why ? null : plannedAt(cfg, k.priorityClass, now), createdAt: store.iso(), updatedAt: store.iso() };
    try { await O.add({ data: doc }); out.push({ id: id, state: doc.state, reason: why }); }
    catch (e) { if (Number(e && e.errCode) === -502001) out.push({ id: id, state: 'exists' }); else throw e; }
  }
  return out;
}

// 盈利主动提醒入队：items=[{userId, role, key}]，key 是提醒的稳定标识（如 G15|Φ14|2026-10-16）。每人每天每个 key 一条；
// 入队只落库，真正发之前 processOne 再按「每人每天 3 条（与任务通知合计）」和免打扰顺延。非站外可发的人不入队。
async function enqueueRemind(items, cfg, deps) {
  const appid = (deps && deps.appid !== undefined) ? deps.appid : runtimeAppid();
  const O = store.trade('ai_trade_outbox'), out = [];
  const now = (deps && deps.now) || Date.now(), day = bjDay(now);
  for (const it of items || []) {
    if (!it || !it.userId || !it.key || REMIND_ROLES.indexOf(it.role) < 0) continue;
    const id = ids.sha('outbox', 'remind', it.userId, it.key, day);
    if (await store.getDoc(O, id)) { out.push({ id: id, state: 'exists' }); continue; }
    const why = blockReason(cfg, { userId: it.userId, role: it.role, type: REMIND_TYPE, priorityClass: 'important' }, await readPref(it.userId), appid);
    // 2026-10-16 审查补口 G：入队时记下收件人当时的单位，发之前 processOne 再核一次没换（提醒内容是按当时单位算的，换了单位就不该再发）
    let org = typeof it.orgUnit === 'string' ? it.orgUnit : null;
    if (org === null) { try { const ru = await store.biz.findOne('users', { _id: it.userId }); org = ru ? recipients.orgOf(ru) : ''; } catch (e) { org = ''; } }
    const doc = { _id: id, kind: 'notify', remind: true, recipientOrgUnit: org, remindKey: String(it.key), remindContent: String(it.content || ''), caseId: null, version: 0, taskId: null, userId: it.userId, role: it.role, channel: 'wechat',
      notificationType: 'important', idempotencyKey: id, state: why ? 'blocked' : 'pending', reason: why, lease: null, fence: 0, attempt: 0,
      nextAt: why ? null : plannedAt(cfg, 'important', now), createdAt: store.iso(), updatedAt: store.iso() };
    try { await O.add({ data: doc }); out.push({ id: id, state: doc.state, reason: why, nextAt: doc.nextAt }); }
    catch (e) { if (Number(e && e.errCode) === -502001) out.push({ id: id, state: 'exists' }); else throw e; }
  }
  return out;
}

// ---------- worker ----------
const leaseOk = (d, owner, fence) => d && d.fence === fence && d.lease && d.lease.owner === owner;
// 领：到点的 pending，或 lease 过期的 leased（接手，fence+1）。过期的 sending 结果未明 → unknown，不重发
async function claim(owner, limit) {
  const O = store.trade('ai_trade_outbox'), now = Date.now();
  const ready = (await O.where({ state: 'pending', nextAt: _.lte(now) }).orderBy('nextAt', 'asc').limit(limit || 10).get()).data || [];
  const stale = (await O.where({ state: _.in(['leased', 'sending']), 'lease.until': _.lt(now) }).limit(limit || 10).get()).data || [];
  const got = [];
  for (const d0 of ready.concat(stale)) {
    const r = await store.txRetry(async t => {
      const T = t.trade('ai_trade_outbox');
      const d = await store.getDoc(T, d0._id);
      if (!d) return null;
      const n = Date.now();
      if (d.state === 'sending' && d.lease && d.lease.until < n) {
        await T.doc(d0._id).update({ data: { state: 'unknown', reason: 'SEND_RESULT_UNKNOWN', fence: d.fence + 1, lease: null, updatedAt: store.iso() } });
        return null;
      }
      const free = (d.state === 'pending' && d.nextAt <= n) || (d.state === 'leased' && d.lease && d.lease.until < n);
      if (!free) return null;
      const fence = d.fence + 1;
      await T.doc(d0._id).update({ data: store.whole({ state: 'leased', lease: { owner: owner, until: n + LEASE_MS }, fence: fence, attempt: d.attempt + 1, updatedAt: store.iso() }) });
      return { id: d0._id, fence: fence };
    });
    if (r) got.push(r);
  }
  return got;
}
// 带 fence 的状态推进：旧 worker（fence 已被接手递增）提交一律拒
async function advance(id, owner, fence, patch, needState) {
  return store.txRetry(async t => {
    const T = t.trade('ai_trade_outbox');
    const d = await store.getDoc(T, id);
    if (!leaseOk(d, owner, fence) || (needState && d.state !== needState)) throw new Rej('FENCE_STALE', '已由其他处理接手');
    await T.doc(id).update({ data: store.whole(Object.assign({ updatedAt: store.iso() }, patch)) });
    return true;
  });
}
async function renew(id, owner, fence) { return advance(id, owner, fence, { lease: { owner: owner, until: Date.now() + LEASE_MS } }, 'leased'); }

function bjText(ms) { const d = new Date(ms + BJ).toISOString(); return d.slice(0, 10) + ' ' + d.slice(11, 16); }
async function defaultSend(msg) { return cloud.openapi.subscribeMessage.send(msg); }
// 处理一条已领的：发送前重核任务 / 人 / 版本 / 配置 / 免打扰，再置 sending、调接口、按结果落状态
async function processOne(job, owner, deps) {
  const cfg = deps.cfg, send = deps.send || defaultSend;
  const appid = deps.appid !== undefined ? deps.appid : runtimeAppid();
  const d = await store.getDoc(store.trade('ai_trade_outbox'), job.id);
  if (!leaseOk(d, owner, job.fence) || d.state !== 'leased') return { id: job.id, state: 'stale' };
  const end = (state, extra) => advance(job.id, owner, job.fence, Object.assign({ state: state, lease: null }, extra || {}), 'leased').then(() => ({ id: job.id, state: state, reason: (extra && extra.reason) || null }));
  let k, u;
  if (d.remind === true) {   // 盈利主动提醒：无任务，只核人还在、岗位没变
    k = { userId: d.userId, role: d.role, type: REMIND_TYPE, priorityClass: 'important' };
    u = await store.biz.findOne('users', { _id: d.userId });
    if (!u || u.role !== d.role || REMIND_ROLES.indexOf(u.role) < 0 || !recipients.valid(u, d.role, 'remind', await gate.newGateOn(store.biz))) return end('cancelled', { reason: 'RECIPIENT_INVALID' });   // 与任务通知同一道门：在岗(active)、没登出、岗位没变、手机号门槛；已移出(removed)／退休(retired)／申请中(pending)都不发
    if (typeof d.recipientOrgUnit === 'string' && recipients.orgOf(u) !== d.recipientOrgUnit) return end('cancelled', { reason: 'RECIPIENT_SCOPE_CHANGED' });   // 2026-10-16 审查补口 G：入队后换了单位，不发并记原因
  } else {
  k = await store.getDoc(store.trade('ai_trade_tasks'), d.taskId);
  if (!k || k.userId !== d.userId || k.version !== d.version || ['open', 'read'].indexOf(k.state) < 0) return end('cancelled', { reason: 'TASK_CHANGED' });
  u = await store.biz.findOne('users', { _id: d.userId });
  if (!recipients.valid(u, k.role, k.taskKind, await gate.newGateOn(store.biz))) return end('cancelled', { reason: 'RECIPIENT_INVALID' });
  if (recipients.scopeOf(u) !== k.recipientScope || recipients.orgOf(u) !== (k.recipientOrgUnit || '')) return end('cancelled', { reason: 'RECIPIENT_SCOPE_CHANGED' });
  }   // 2026-10-04 待办 T10（A05）：换公司／换单位后旧任务的旧通知不再发
  const why = blockReason(cfg, k, await readPref(d.userId), appid);
  if (why) return end('blocked', { reason: why });
  const now = Date.now();
  let rp;
  try { rp = remindPrefOf(await store.biz.findOne('ai_remind_pref', { _id: d.userId })); } catch (e) { return end('pending', { nextAt: now + 5 * 60000, reason: 'PREF_READ_FAIL', attempt: Math.max(0, d.attempt - 1) }); }   // 读不到本人偏好就不发，稍后再核
  if (!rp.on) return end('blocked', { reason: 'USER_REMIND_OFF' });
  if (inQuietWith(cfg, rp, now)) return end('pending', { nextAt: quietEndWith(cfg, rp, now), reason: 'QUIET_HOURS', attempt: Math.max(0, d.attempt - 1) });   // 顺延不算一次失败的尝试（与每日上限顺延同）
  const detail = d.remind === true ? REMIND_PAGE : (deps.detailPage !== undefined ? deps.detailPage : DETAIL_PAGE);
  if (typeof detail !== 'string' || !detail) return end('blocked', { reason: 'DETAIL_PAGE_NOT_READY' });
  // 每人每天上限：按收件人＋北京日数「已走到发送」的站外通知（sentDay 在置 sending 时写入），满了顺延到次日免打扰结束后，任务不丢
  const today = bjDay(now);
  const sentRows = (await store.trade('ai_trade_outbox').where({ userId: d.userId, kind: 'notify', sentDay: today }).limit(100).get()).data || [];
  if (sentRows.filter(o => o._id !== job.id).length >= capWith(cfg, rp)) {
    const nt = quietEndWith(cfg, rp, dayStart(now) + DAY);
    return end('pending', { nextAt: nt, reason: 'DAILY_CAP', attempt: Math.max(0, d.attempt - 1) });   // 领用时 attempt+1，这里还回去：顺延不算一次失败的尝试
  }
  // 2026-10-23 问092-2 #17（审核裁）：每天 3 条上限不变，任务通知优先占名额——提醒发之前，先给今天还在途（待发／已领）的任务通知留位，
  //   「已发条数＋在途任务通知条数」已到上限就让提醒顺延 5 分钟（任务发出后进 sentRows，名额自然腾不出来则提醒顺延到次日）
  if (d.remind === true) {
    const sentN = sentRows.filter(o => o._id !== job.id).length;
    const rows = (await store.trade('ai_trade_outbox').where({ userId: d.userId, kind: 'notify' }).limit(100).get()).data || [];
    const endOfDay = dayStart(now) + DAY;
    const taskWait = rows.filter(o => o._id !== job.id && o.remind !== true && (o.state === 'pending' || o.state === 'leased') && !o.sentDay && !(Number(o.nextAt) >= endOfDay)).length;
    if (sentN + taskWait >= capWith(cfg, rp)) return end('pending', { nextAt: now + 5 * 60000, reason: 'TASK_FIRST', attempt: Math.max(0, d.attempt - 1) });
  }
  // 问088 L320：每小时上限（全体收件人合计）。满了顺延到下个整点，任务不丢；本小时只提示一次（云日志＋capNoticeHour 标记），上限数值走 cfg.notify.hourCap
  const HC = require('./hourcap.js'), hk = HC.hourKey(now);
  {
    const hrows = (await store.trade('ai_trade_outbox').where({ kind: 'notify', sentHour: hk }).limit(100).get()).data || [];
    const noticed = (await store.trade('ai_trade_outbox').where({ kind: 'notify', capNoticeHour: hk }).limit(1).get()).data || [];
    const hd = HC.decide({ sentRows: hrows, noticed: noticed.length > 0, jobId: job.id, now: now, cap: HC.capOf(cfg) });
    if (hd.hold) {
      if (hd.notice) console.error('[问088 L320] 站外通知本小时已达上限 ' + HC.capOf(cfg) + ' 条，暂停到下个整点');
      return end('pending', Object.assign({ nextAt: hd.nextAt, reason: 'HOUR_CAP', attempt: Math.max(0, d.attempt - 1) }, hd.notice ? { capNoticeHour: hk } : {}));
    }
  }
  const tp = tmplOf(cfg, k.priorityClass).t;
  const data = {}; data[tp.fields.title] = { value: d.remind === true ? '有新的盈利提醒' : '有新的经营任务' }; data[tp.fields.time] = { value: bjText(now) };
  const msg = { touser: u._openid || u.uid, templateId: tp.id, page: d.remind === true ? detail : detail + '?taskId=' + encodeURIComponent(d.taskId), data: data };
  await advance(job.id, owner, job.fence, { state: 'sending', sentDay: today, sentHour: hk }, 'leased');
  const fin = (state, extra) => advance(job.id, owner, job.fence, Object.assign({ state: state, lease: null }, extra || {}), 'sending').then(() => ({ id: job.id, state: state, reason: (extra && extra.reason) || null }));
  let res, err = null;
  try { res = await send(msg); } catch (e) { err = e; }
  const code = err ? Number(err.errCode) : Number(res && res.errCode);
  if (!err && !res) return fin('unknown', { reason: 'SEND_RESULT_UNKNOWN' });                   // 平台没回任何东西：结果未明，走对账，不记已接受
  if (!err && !code) return fin('accepted', { acceptedAt: store.iso() });
  if (!(code > 0)) return fin('unknown', { reason: 'SEND_RESULT_UNKNOWN' });            // 网络 / 超时 / 系统繁忙：结果未明，不自动重发
  if (code === 43101) return fin('refused', { reason: 'USER_REFUSED' });                // 用户没授权 / 拒收：不再重试
  if ([40037, 47003, 41030, 40003].indexOf(code) >= 0) return fin('blocked', { reason: 'TEMPLATE_REJECTED_' + code });
  if (d.attempt >= MAX_ATTEMPT) return fin('failed', { reason: 'SEND_FAILED_' + code });
  return fin('pending', { nextAt: now + 5 * 60000 * d.attempt, reason: 'RETRY_' + code });
}

// ---------- 本人偏好（tradeSavePreference） ----------
function prefToken(actor, pref) {
  try { return token.issue(actor, { action: 'tradeSavePreference', targetKind: 'pref', targetId: prefId(actor.userId), rev: pref.rev, caseRev: null, version: 0, generation: pref.rev }); }
  catch (e) { return null; }
}
async function savePreference(actor, ev) {
  ev = ev || {};
  const has = k => ev[k] !== undefined;
  if (!has('mutedTypes') && !has('reviewAt') && !has('externalOptIn')) return rejected('BAD_REQUEST', '参数不完整');
  if (has('mutedTypes') && !(Array.isArray(ev.mutedTypes) && ev.mutedTypes.length <= CASE_TYPES.length && ev.mutedTypes.every(x => CASE_TYPES.indexOf(x) >= 0))) return rejected('BAD_REQUEST', '参数不完整');
  if (has('reviewAt') && ev.reviewAt !== null && !(typeof ev.reviewAt === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(ev.reviewAt) && ymdOk(ev.reviewAt))) return rejected('BAD_REVIEW_AT', '日期不对');
  if (has('externalOptIn') && typeof ev.externalOptIn !== 'boolean') return rejected('BAD_REQUEST', '参数不完整');
  if (!Number.isInteger(ev.expectedRev) || ev.expectedRev < 0) return rejected('BAD_REQUEST', '参数不完整');
  const pid = prefId(actor.userId);
  const patch = {};
  ['mutedTypes', 'reviewAt', 'externalOptIn'].forEach(k => { if (has(k)) patch[k] = k === 'mutedTypes' ? ev[k].slice().sort() : ev[k]; });
  return store.runWrite(actor, 'tradeSavePreference', ev, {
    payload: patch,
    verify: async () => {
      if (patch.reviewAt && !(patch.reviewAt > bjDay(Date.now()))) throw new Rej('BAD_REVIEW_AT', '复查日期要在今天之后');
      const c = token.verify(actor, ev.actionToken, 'tradeSavePreference');
      if (c.targetKind !== 'pref' || c.targetId !== pid) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
      if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
      return c;
    },
    body: async (t, cl) => {
      const C = t.trade('ai_trade_config');
      const cur = await store.getDoc(C, pid);
      const rev = cur ? cur.rev : 0;
      if (ev.expectedRev !== rev || cl.rev !== rev) throw new Rej('REV_CONFLICT', '设置已变化，请刷新');
      const next = Object.assign({ userId: actor.userId, mutedTypes: [], reviewAt: null, externalOptIn: false }, cur ? store.strip(cur) : {}, patch, { rev: rev + 1, updatedAt: store.iso() });
      await C.doc(pid).set({ data: next });
      // 本人不想收的，已排队的站外通知撤掉（站内任务不动）
      if (patch.externalOptIn === false || patch.mutedTypes) {
        const O = t.trade('ai_trade_outbox');
        const q = (await store.trade('ai_trade_outbox').where({ userId: actor.userId, state: 'pending' }).limit(100).get()).data || [];
        for (const o of q) {
          const k = o.remind === true ? { type: REMIND_TYPE } : await store.getDoc(t.trade('ai_trade_tasks'), o.taskId);
          if (patch.externalOptIn === false || (k && next.mutedTypes.indexOf(k.type) >= 0)) await O.doc(o._id).update({ data: { state: 'cancelled', reason: 'USER_PREFERENCE', updatedAt: store.iso() } });
        }
      }
      return { data: { rev: next.rev, mutedTypes: next.mutedTypes, reviewAt: next.reviewAt, externalOptIn: next.externalOptIn },
        audit: { objectRef: pid, beforeRev: rev, afterRev: rev + 1 } };
    }
  });
}

module.exports = { tmplIdsToAsk: tmplIdsToAsk, enqueue: enqueue, enqueueRemind: enqueueRemind, REMIND_TYPE: REMIND_TYPE, REMIND_ROLES: REMIND_ROLES, claim: claim, renew: renew, processOne: processOne, savePreference: savePreference, readPref: readPref, prefToken: prefToken,
  prefId: prefId, parseQuiet: parseQuiet, DAILY_CAP: DAILY_CAP, DEFAULT_QUIET: DEFAULT_QUIET, remindPrefOf: remindPrefOf, capWith: capWith, quietEndWith: quietEndWith, inQuietWith: inQuietWith, capOf: capOf, plannedAt: plannedAt, inQuiet: inQuiet, quietOf: quietOf, blockReason: blockReason, outboxId: outboxId,
  APPROVAL_TMPL_IDS: APPROVAL_TMPL_IDS, CASE_TYPES: CASE_TYPES, LEASE_MS: LEASE_MS };
