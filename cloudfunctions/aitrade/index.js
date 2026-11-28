// AI 贸易专项云函数（手册 01 T01：身份、配置、读取边界）。默认不在生产部署。
// 身份只认 SDK 的 OPENID；event 里的 openid / role / company / orgUnit / userId 一律忽略。
// T01 tradeConfig；T03 接 tradeDecide / tradeAssign / tradeRequestStatus；T06 接 tradeList / tradeMarkRead / tradeSavePreference；T09 接定时 aiTradeTick 与 admin 手动 tradeRunScan（tick.js）；其余动作过完鉴权与开关后回 NOT_IMPLEMENTED。
'use strict';
const cloud = require('wx-server-sdk');
const WG = require('./runtime/writegate.js');   // 2026-10-10 T 路（Codex 终审 P1-2）：共同停写闸（shared/writegate.js 的运行副本）
const TIMER_SRC = require('./runtime/timer_source.js');   // 2026-10-03 V1-3 甲⑤
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV, timeout: 38000 });   // 问197-7：SDK 单次请求默认 15 秒，混元一步慢过 15 秒即 request timeout；放到 38 秒（仿 ai/index.js），总时长仍由 llm.js 的 40 秒总预算管
const auth = require('./auth');
const cfgMod = require('./config');
const store = require('./store');
const feedback = require('./feedback');
const writes = require('./writes');
const inbox = require('./inbox');
const notify = require('./notify');
const tick = require('./tick');
const token = require('./token');
const crypto = require('crypto');
const fail = auth.fail;

// 动作表（gen_lists 按 ALLOW 表机械列入清单）：值＝可调岗位。没有闻喜库；没有自动审批 / 自动采购 / 改价动作。
// T01 只接 tradeConfig，其余动作先登记、过完鉴权与开关后回 NOT_IMPLEMENTED，后续任务逐个接上（岗位细分届时随手册 03 收窄）。
const ALL = ['boss', 'sales', 'purchase', 'keeper', 'guest', 'admin'];
const ALLOW = {
  tradeConfig: ALL,
  tradeList: ALL,
  tradeDetail: ALL,
  tradeRequestStatus: ALL,
  tradeResults: ALL,
  tradeMarkRead: ALL,
  tradeFeedback: ALL,
  tradeDecide: ['boss', 'admin'],
  tradeAssign: ['boss', 'admin'],
  tradeLinkBusiness: ['sales', 'guest', 'admin'],
  tradeSaveDemand: ['sales', 'guest', 'admin'],
  tradeSaveQuote: ['purchase', 'admin'],
  tradeSavePreference: ALL,
  tradeWatchList: ['boss', 'keeper', 'purchase', 'admin'],   // J05 规格低于阈值提醒（只给能看库存的岗位）
  tradeWatchSave: ['boss', 'keeper', 'purchase', 'admin'],
  tradeWatchRenew: ['boss', 'keeper', 'purchase', 'admin'],   // 问088补 L330 续盯
  tradeWatchRead: ['boss', 'keeper', 'purchase', 'admin'],
  tradeSaveConfig: ['admin'],
  tradeRunScan: ['admin'],
  tradeOutcomeBook: ['boss', 'admin'],     // 10-16 N09 建议结果账（只读）；10-29 用户令：运维全部功能可用，运维同公司领导可看（单位领导仍拒）
  tradeOutcomeDetail: ['boss', 'admin'],
  tradeVerifyOpen: ['boss', 'admin'],   // 10-09 §三：安排核实（公司决策领导）；10-29 用户令：运维全部功能可用，运维也可发起
  tradeReqVerifyOpen: ALL,     // 10-09 §三：AI 写动作结果未明 → 转运维核实（只认本人请求日志）
  tradeAsk: ['boss', 'sales', 'purchase', 'keeper', 'guest', 'admin']   // 2026-10-04 待办：T09（02 §4 tradeAsk）；10-04 待办 T07 审核裁定：库管（keeper）可追问本人任务（视图本就不含进价毛利），闻喜库（wenxi）没有 AI 入口，仍 UNKNOWN_ACTION
};
const HANDLERS = {
  tradeConfig: tradeConfig,
  tradeRequestStatus: tradeRequestStatus,
  tradeList: (actor, g, ev) => inbox.list(actor, ev),
  tradeDetail: (actor, g, ev) => require('./detail').detail(actor, ev, { cfg: g.cfg }),
  tradeAsk: (actor, g, ev) => require('./ask').ask(actor, g, ev),   // 2026-10-04 待办：T09
  tradeResults: (actor, g, ev) => require('./results').results(actor, ev),   // 2026-10-04 待办：T08（02 §4 tradeResults）
  tradeMarkRead: (actor, g, ev) => inbox.markRead(actor, ev),
  tradeSavePreference: (actor, g, ev) => notify.savePreference(actor, ev),
  tradeWatchList: (actor, g, ev) => require('./watch').list(actor, ev, { cfg: g.cfg }),
  tradeWatchSave: (actor, g, ev) => require('./watch').save(actor, ev),
  tradeWatchRenew: (actor, g, ev) => require('./watch').renew(actor, ev),
  tradeWatchRead: (actor, g, ev) => require('./watch').read(actor, ev),
  tradeDecide: (actor, g, ev) => feedback.decide(actor, ev, { cfg: g.cfg }),
  tradeAssign: (actor, g, ev) => feedback.assign(actor, ev, { cfg: g.cfg }),
  tradeFeedback: (actor, g, ev) => writes.feedback(actor, ev),
  tradeLinkBusiness: (actor, g, ev) => writes.linkBusiness(actor, ev),
  tradeSaveDemand: (actor, g, ev) => writes.saveDemand(actor, ev),
  tradeSaveQuote: (actor, g, ev) => writes.saveQuote(actor, ev),
  tradeSaveConfig: (actor, g, ev) => writes.saveConfig(actor, ev),
  tradeRunScan: tradeRunScan,
  tradeOutcomeBook: (actor, g, ev) => require('./outcome').book(actor, ev),
  tradeOutcomeDetail: (actor, g, ev) => require('./outcome').detail(actor, ev),
  tradeVerifyOpen: (actor, g, ev) => require('./verify').open(actor, ev, { cfg: g.cfg }),
  tradeReqVerifyOpen: (actor, g, ev) => require('./verify').reqVerifyOpen(actor, ev, WRITE_ACTIONS)
};
const SCAN_GAP = 60000;
const worker = () => 'w-' + crypto.randomBytes(6).toString('hex');
// admin 手动扫描：只在站外关着或测试名单环境下（02 §4）；reconcile ＝ 结果回核（reconcile.js）
async function tradeRunScan(actor, g, ev) {
  if (ev.mode !== 'scan' && ev.mode !== 'reconcile') return fail('BAD_REQUEST', '参数不完整');
  if (ev.testRunId !== undefined && !(typeof ev.testRunId === 'string' && /^[A-Za-z0-9_-]{1,40}$/.test(ev.testRunId))) return fail('BAD_REQUEST', '参数不完整');
  const n = g.cfg.notify || {};
  try { token.verify(actor, ev.actionToken, 'tradeRunScan'); } catch (e) { return fail((e && e.code) || 'TOKEN_INVALID', (e && e.msg) || '操作已失效，请刷新后再试'); }   // 2026-10-04 待办：先验令牌再跑
  if (n.externalEnabled === true && n.environment !== 'test') return fail('RUN_SCAN_NOT_ALLOWED', '仅测试环境可手动运行');
  // 手动扫描最短间隔 60 秒（force 会绕过 scanIntervalMinutes，所以这里自己卡）
  // 问092-2 #13：间隔检查与占位放进同一个事务（读 RUN_scan、RUN_reconcile、RUN_manualgate 取最晚者；放行即写 RUN_manualgate.at），并发两次手动触发只有一个能过
  const iso = t => { const x = t ? Date.parse(t) : 0; return isFinite(x) ? x : 0; };
  const pass = await store.txRetry(async t => {
    const R = t.trade('ai_trade_runs');
    const g1 = await store.getDoc(R, 'RUN_scan'), g2 = await store.getDoc(R, 'RUN_reconcile'), g3 = await store.getDoc(R, 'RUN_manualgate');
    const now = Date.now();
    const lastAt = Math.max(iso(g1 && g1.lastStartedAt), iso(g2 && g2.lastStartedAt), g3 && Number(g3.at) > 0 ? Number(g3.at) : 0);   // 10-04 审核补：回核也写 lastStartedAt，间隔取扫描、回核、占位三者较晚者
    if (lastAt && now - lastAt < SCAN_GAP) return false;
    if (g3) await R.doc('RUN_manualgate').update({ data: store.whole({ at: now, updatedAt: store.iso() }) });
    else await R.doc('RUN_manualgate').set({ data: { kind: 'manualgate', at: now, updatedAt: store.iso() } });
    return true;
  }).catch(() => null);
  if (pass === null) return fail('SCAN_GATE_FAILED', '读取失败，请稍后再试');
  if (!pass) return fail('SCAN_TOO_SOON', '刚扫描过，稍后再试');
  if (ev.mode === 'reconcile') return require('./reconcile').run({ owner: worker(), cfg: g.cfg, testRunId: ev.testRunId || null });   // 2026-10-04 待办：T08（结果回核）   // 10-04 待办 T07：间隔检查在前，回核也受 60 秒限制
  return tick.run({ owner: worker(), force: true, testRunId: ev.testRunId || null, rules: [require('./worker').make()], remind: require('./remind') });
}
// 结果未明时查本人该写动作的首次结果（02 §4）；只认登记过的写动作
const WRITE_ACTIONS = ['tradeMarkRead', 'tradeFeedback', 'tradeDecide', 'tradeAssign', 'tradeLinkBusiness', 'tradeSaveDemand', 'tradeSaveQuote', 'tradeSavePreference', 'tradeSaveConfig', 'tradeRunScan', 'tradeVerifyOpen', 'tradeWatchSave', 'tradeWatchRenew'];
async function tradeRequestStatus(actor, g, ev) {
  if (WRITE_ACTIONS.indexOf(ev.writeAction) < 0) return fail('BAD_REQUEST', '参数不完整');
  return store.requestStatus(actor, ev.writeAction, ev.reqId);
}
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

async function notImplemented() { return fail('NOT_IMPLEMENTED', '该功能尚未开放'); }

// 通过全部开关后才返回 ctx；否则返回 { off: code }
async function gates(actor) {
  const lg = await cfgMod.legacyGate(actor.role);
  if (lg) return { off: lg };
  const t = await cfgMod.tradeGate();
  if (t.code) return { off: t.code };
  if (t.cfg.enabled !== true) return { off: 'TRADE_OFF' };
  if (t.cfg.roles[actor.role] !== true) return { off: 'ROLE_OFF' };
  return { cfg: t.cfg };
}

// 2026-10-04 T07：页头范围胶囊（22 号规格：公司范围／本单位名／我的客户／本公司，一直显示）
const SCOPE_LABEL = { boss: '公司范围', sales: '我的客户', purchase: '公司范围', keeper: '公司范围', guest: '本公司', admin: '公司范围' };   // 审核 10-04：22 §1 只有四种，不另造「采购」「库房」「运维」
function scopeLabelOf(actor) { return actor.role === 'boss' && typeof actor.scopeKey === 'string' && actor.scopeKey.indexOf('unit:') === 0 ? String(actor.orgUnit || '本单位') : (SCOPE_LABEL[actor.role] || ''); }
async function tradeConfig(actor, g) {
  const cfg = g.cfg;
  const data = { enabled: true, role: actor.role, scopeLabel: scopeLabelOf(actor), roleOn: true, executionMode: cfgMod.effectiveMode(cfg), policyReady: cfgMod.policyReady(cfg), quietHours: notify.parseQuiet(cfg.quietHoursBJ) ? cfg.quietHoursBJ : notify.DEFAULT_QUIET };   // 免打扰时段（北京时间，全员共用，只读）
  if (actor.role === 'admin') {
    data.config = cfgMod.adminView(cfg);
    try { const t = token.issue(actor, { action: 'tradeSaveConfig', targetKind: 'config', targetId: 'CONFIG', rev: cfg.rev, caseRev: null, version: 0, generation: cfg.rev }); data.configToken = { actionToken: t.actionToken, bizKey: t.bizKey }; } catch (e) { data.configToken = null; }
  }
  if (actor.role === 'admin') {
    try { const t = token.issue(actor, { action: 'tradeRunScan', targetKind: 'config', targetId: 'SCAN', rev: cfg.rev, caseRev: null, version: 0, generation: cfg.rev }); data.scanToken = { actionToken: t.actionToken }; } catch (e) { data.scanToken = null; }   // 2026-10-04 待办：手动扫描令牌（仅运维）
  }
  data.notifyTmplIds = notify.tmplIdsToAsk(cfg);   // 站外通知要用户授权的订阅模板 id（配置不全为空数组；前端据此请求订阅，不写死）
  // 本人提醒偏好＋保存令牌（读失败如实为 null，不当默认值）
  try {
    const p = await notify.readPref(actor.userId);
    data.preference = { rev: p.rev, mutedTypes: p.mutedTypes || [], reviewAt: p.reviewAt || null, externalOptIn: p.externalOptIn === true };
    data.preferenceToken = notify.prefToken(actor, p);
  } catch (e) { data.preference = null; data.preferenceToken = null; data.preferenceError = 'PREF_READ_FAILED'; }
  return { ok: true, data: data, completion: 'done' };
}

// 2026-10-12 诊断：无 OPENID 且鉴别没通过（!ts.ok）才打一行，放行成功不再每 5 分钟打（只记键名、typeof、几个白名单键的短字符串值；不记其他值、不记用户数据）
const NOID_VAL_KEYS = ['Type', 'TriggerName', 'type', 'triggerName', 'Time'];
function NOID_DIAG(rawType, ctx, event, ts) {
  try {
    const types = {}, vals = {};
    Object.keys(event).forEach(k => { types[k] = typeof event[k]; });
    NOID_VAL_KEYS.forEach(k => { if (Object.prototype.hasOwnProperty.call(event, k) && typeof event[k] === 'string') vals[k] = event[k].slice(0, 60); });
    console.log('[aitrade] 无身份调用诊断', JSON.stringify({ rawType: rawType, source: ctx.SOURCE === undefined ? null : ctx.SOURCE, ctxKeys: Object.keys(ctx), eventKeys: Object.keys(event), eventTypes: types, eventVals: vals, ok: ts.ok, reason: ts.reason || null, via: ts.via || null }));
  } catch (e) { /* 诊断失败不影响鉴别 */ }
}

exports.main = async (event) => {
  try {
    const rawType = { typeof: typeof event, isArray: Array.isArray(event), isNull: event === null, strLen: typeof event === 'string' ? event.length : null };   // 2026-10-12 诊断：规整前先记原始入参形状
    event = event && typeof event === 'object' ? event : {};
    const ctx = cloud.getWXContext() || {};
    if (!ctx.OPENID) {
      // 定时：只信 SDK 的 SOURCE（客户端改不了），且触发器名、类型都对；event 自报的 Type / TriggerName 单独不算数（02 §1 定时边界）
      { const ts = TIMER_SRC.identify('aitrade', ctx, event); if (!ts.ok) NOID_DIAG(rawType, ctx, event, ts); if (ts.ok && ts.trigger === 'aiTradeTick') { if (await WG.stopped(cloud.database(), 'aitrade', 'aiTradeTick')) return { ok: true, skipped: 'PAUSED', completion: 'done' }; return await tick.run({ owner: worker(), rules: [require('./worker').make()], remind: require('./remind') }); } }   // 2026-10-03 甲⑤：改走共用的来源鉴别＋登记表，这里仍要求触发器名

      return fail('NO_IDENTITY', '无法确认身份');
    }
    const r = await auth.resolveActor(ctx.OPENID);
    if (r.error) return r.error;
    const action = event.action;
    const actor = r.actor;
    if (typeof action !== 'string' || !has(ALLOW, action) || ALLOW[action].indexOf(actor.role) < 0) return fail('UNKNOWN_ACTION', '未知操作');
    // 2026-10-10 T 路（Codex 终审 P1-2）：共同停写闸——全停或 pause.<动作名>：决策、指派、反馈、关联、需求、报价、核实、扫描回维护中；读、个人设置、运维配置照常。在开关、令牌、读库之前，零业务副作用；开关读不到按停
    if (await WG.stopped(cloud.database(), 'aitrade', action)) return fail('PAUSED', WG.MSG);
    const g = await gates(actor);
    // 开关没开：tradeConfig 如实回「关着、为什么」，其余动作直接拒
    if (g.off) return action === 'tradeConfig' ? { ok: true, data: { enabled: false, reason: g.off, role: actor.role }, completion: 'done' } : fail(g.off, '功能未开放');
    return await (has(HANDLERS, action) ? HANDLERS[action] : notImplemented)(actor, g, event);
  } catch (e) {
    console.error('[aitrade]', e && e.message);
    return { ok: false, code: 'INTERNAL', msg: '暂时无法处理，请稍后再试', completion: 'unknown' };
  }
};

// 问1301-04：定时触发（aiTradeTick）跑完记一笔心跳
exports.main = require('./opsbeat.js').wrap(exports.main, { fn: 'aitrade', cloud, identify: TIMER_SRC.identify, isTimer: TIMER_SRC.isTimerType, db: () => cloud.database() });
