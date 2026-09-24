// AI 云函数（2026-09-17，精简版）：前台不同步等大模型，全部后台预算或异步，页面只读结果。
// 独立部署，不改 api/export/settle/dailyExportMail 的任何行为。
//
// 硬原则（验收标准，lab/d74 逐条守）：
//   1. AI 只提建议，所有实质操作由人完成：本函数对业务集合（orders/plans/prices/millstock/users/requests…）
//      零写入，只写 AI 自己的集合：ailogs / aichecks / aipredicts / aidocs / aidaily / aiconfig；
//   2. 校对、导表、规格归一只做标记和预填，采纳由人点，并走原有写接口；
//   3. 车牌不符、凭证疑似问题、审批风险只提醒，不拦截、不驳回、不改单；
//   4. 预判、参考区间、利润情景、资金预警、异常巡检只读展示；
//   5. 每日批量结果不外发；日报要点只作参考段落；
//   6. AI 不可用时一律降级（fallback:true），人工流程照常；
//   7. 钱数、区间、命中与否全由程序（core.js）算，模型只写解释；每次调用留痕（ailogs，保存 90 天）。
const cloud = require('wx-server-sdk');
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const core = require('./core.js');
const llm = require('./llm.js');
const ocr = require('./ocr.js');
const doc = require('./doc.js');
const data = require('./data.js');
const { SPEC_NAMES, normSpec } = require('./specs.js');
const price = require('./price.js');   // 在库货值按全系统同一口径算（stockRemain）

const C = { logs: 'ailogs', checks: 'aichecks', preds: 'aipredicts', docs: 'aidocs', daily: 'aidaily', cfg: 'aiconfig' };
const AI_COLLS = Object.values(C);
const RETAIN_DAYS = 90;
const DEFAULT_DAILY = 200;
// 2026-09-23 待办 1.5⑤：同 api，改用同目录 orgunits.js（与小程序 utils 逐字镜像）
const { INTERNAL_COMPANY, INTERNAL_ROLES, ORG_UNITS } = require('./orgunits.js');
// 每人每天限额（马超 2026-09-18：除库管、领导外都要限量，特别是客户）。领导、库管、运维不限。
// calls = 调模型的次数（快捷问题、读缓存不算）；tokens = 当天累计消耗的 token。运维可在 aiconfig.roleLimits 里改。
// 2026-09-18 马超：「不同角色每日 AI 次数限制，特别是客户，随便注册一个就能用，token 消耗不起」。
// 「不限」这个档取消了：通用能力放开 + 长回答之后，无限额度等于没有任何东西能拦住失控调用。
// 领导、库管、运维改成很高的上限（够用，但拦得住 bug 循环和误用）。
const NO_LIMIT_ROLES = [];
// 用户 2026-09-18 拍板的初始额度（不是随手的默认值）：
//   领导 / 运维 / 库管 500 次 · 150 万 token；业务经理 / 物采 100 次 · 30 万；客户 10 次 · 1 万；闻喜库无入口。
//   全局熔断 200 万 token/天（约合 6000 万/月、240 元/月）。运维可在「AI 使用统计」里调，调了以库里的为准。
const HIGH_LIMIT = { calls: 500, tokens: 1500000 };
// 全局熔断：所有人加起来每天的 token 上限。按岗位限额只防得住单个人，防不住十个客户一起用。
const DAY_TOKEN_CAP = 2000000;   // 用户 2026-09-18 拍板
const CAP_WARN_AT = 0.8;         // 用到八成就提醒运维，别等停了才知道
const ROLE_CN = { boss: '领导', admin: '运维', keeper: '库管', sales: '业务经理', purchase: '物采', guest: '客户', wenxi: '闻喜库' };
// 闻喜库不用 AI（2026-09-18 马超定）：不给问答入口、不列额度、不计调用
const ROLE_ORDER = ['boss', 'admin', 'keeper', 'sales', 'purchase', 'guest'];
const ROLE_LIMITS = {
  boss:     HIGH_LIMIT,
  admin:    HIGH_LIMIT,
  keeper:   HIGH_LIMIT,
  // 客户：只开跟他自己业务相关的，通用能力（行情解读、写材料、算账）不给——那是给内部员工提效的，
  // 也正是最烧 token 的部分。次数和 token 都按最紧的给。
  guest:    { calls: 10,  tokens: 10000 },
  sales:    { calls: 100, tokens: 300000 },
  purchase: { calls: 100, tokens: 300000 }
};
const INTERNAL = ['boss', 'admin', 'keeper', 'purchase', 'sales'];

const ALLOW = {
  aiConfig:     INTERNAL.concat(['guest']),
  ping:         ['admin'],
  setAiConfig:  ['admin'],
  runDaily:     ['admin'],
  aiStats:      ['boss', 'admin'],
  aiAudit:      ['boss', 'admin'],   // 2026-09-23 待办 4.8：动作里再按「公司领导」限
  // A1 车牌 + A3 规则质检（闻喜库上传成功后异步触发；库管等读结果）
  // 这两行里的 wenxi 是**故意留的**，别当「闻喜库不用 AI」的残留删掉（2026-09-18）：
  // 口径是「闻喜库页面上不出现 AI，但后台照常核对车牌，结果只给库管看」。
  // 删了的话，闻喜库一传凭证就没人核车牌了。
  plateCheck:   ['wenxi', 'keeper', 'admin'],
  qChecks:      ['keeper', 'admin', 'boss', 'sales', 'wenxi'],
  // A2 AI 校对（规则结果先显示，后台再比对）
  docShadow:    ['purchase', 'sales', 'keeper', 'admin'],
  qDoc:         ['purchase', 'sales', 'keeper', 'admin'],
  docConfirm:   ['purchase', 'sales', 'keeper', 'admin'],
  // E1 / E2：规则失败时才调
  sheetKind:    ['purchase', 'sales', 'keeper', 'admin'],
  specNorm:     ['sales', 'keeper', 'purchase', 'admin'],
  // L4 审批风险：提交/确认后异步生成，审批页读
  approveRisk:  ['sales', 'boss', 'admin', 'guest'],
  qRisk:        ['boss', 'admin'],
  // 每日批量结果（按岗位裁剪）
  qDaily:       INTERNAL.concat(['guest']),
  // AI 助手：一次模型调用做意图识别，数据由程序按岗位查
  assistant:    INTERNAL.concat(['guest']),
  quickList:    INTERNAL.concat(['guest'])
};
// 这些动作不调模型、不计入每日限额
// plateCheck 调付费车牌识别，算进限额（按照片签名缓存的重复核对也算一次，闻喜库一天几十车远到不了上限）
const NO_QUOTA = ['aiConfig', 'setAiConfig', 'runDaily', 'aiStats', 'aiAudit', 'qChecks', 'qDoc', 'docConfirm', 'qRisk', 'qDaily', 'quickList'];
// 前端上传目录白名单：AI 只读这些目录下的文件（导出文件、别人的单据照片一律不碰）。
// 小程序端 wx.cloud.uploadFile 的 cloudPath 前缀，见 import / millstock / saleinvoice / detail / lookup 页
const UPLOAD_DIRS = { price: ['ocr/'], mill: ['millocr/'], saleInvoice: ['saleinvocr/'], outBill: ['outbill/'], saleQuote: [], lookup: ['lookup/'],
  sheetKind: ['ship/'], specNorm: ['lookup/'] };
function fileOk(fileID, dirs) {
  const m = /^cloud:\/\/[^/]+\/([^?#]+)$/.exec(String(fileID || ''));
  if (!m || m[1].indexOf('..') >= 0) return false;
  return (dirs || []).some(d => m[1].indexOf(d) === 0);
}
// 业务经理的单：归属判断与 api.ownsSales **逐字同一份**（preflight 查）。
// 2026-09-24 第 3-4 批 3-9 / F10-4b（审核定）：只认 salesOpenid（交接后认接手人），不再认本人提交 p._openid——交接转走的原人问不到
function ownsSales(me, o) {
  if (!o) return false;
  const oid = String(o.salesOpenid || '');
  // 换过微信（搬家账号）的业务经理：老单上记的是 oldOpenid，同样算自己的（同 meIds）
  if (oid) return oid === me._openid || (!!me.oldOpenid && oid === me.oldOpenid);
  return false;   // 2026-09-23 待办 0.9：无账号归属不按名字认
}
const ownsPlan = ownsSales;
// 闻喜库只碰发给它的出库单（与 api.qWenxiTasks 同口径：已发库房的出库单）
function wenxiMay(o) { return !!o && o.mode === 'out' && o.exported === true && o.voided !== true; }

function fail(msg, extra) { return Object.assign({ ok: false, msg }, extra || {}); }
function done(d) { return { ok: true, data: d === undefined ? null : d }; }
function today() { return new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10); }
function db() { return cloud.database(); }
// 只许写 AI 自己的集合：所有写入都经这里，lab 再对 STORE 做一遍全量比对
function aiColl(name) {
  if (AI_COLLS.indexOf(name) < 0) throw new Error('AI 不写业务集合：' + name);
  return db().collection(name);
}
const clip = (s, n) => String(s === undefined ? '' : (typeof s === 'string' ? s : JSON.stringify(s))).slice(0, n);
const NUMBERS_ONLY = '只能引用给出的数字和事实，不得编造、推算或补充任何数字、客户、原因；数据不足就直接说「数据不足以判断」。不用 Markdown 标题和表格。不要写「仅供参考」「以上建议仅作参考」之类的免责话，界面会统一标注。';

async function newGateOn() {
  try { const r = await db().collection('switches').where({ _id: 'newGate' }).limit(1).get(); return (((r && r.data) || [])[0] || {}).open === true; }
  catch (e) { return false; }
}
async function findActive(openid) {
  if (!openid) return null;
  let r = await db().collection('users').where({ _openid: openid, status: 'active' }).limit(1).get();
  let u = (r.data && r.data[0]) || null;
  if (!u) { r = await db().collection('users').where({ uid: openid, status: 'active' }).limit(1).get(); u = (r.data && r.data[0]) || null; if (u) u._openid = openid; }
  if (u && ((u.loggedOut === true && u.role !== 'wenxi') || (u.role !== 'admin' && u.phoneVerified !== true))) return null;   // 2026-09-23 返修 B5：闻喜库不受退出标记影响（同 api）
  if (u && u.role === 'settle') u.role = 'keeper';
  // 只锁新注册缺资料的（orgProfileGate，与 api 的 orgProfileBlocked 同一判据）；老账号缺资料照常用
  // E8 §十五 新门槛 5：资料门槛只在 switches.newGate 开着时锁（默认关、读不到按关，同 api gateMode）
  if (u && u.orgProfileGate === true && u.role !== 'admin' && u.role !== 'wenxi' && await newGateOn()) {
    const incomplete = u.role === 'guest' ? !String(u.company || '').trim()
      : (INTERNAL_ROLES.indexOf(u.role) >= 0
        && (String(u.company || '') !== INTERNAL_COMPANY || ORG_UNITS.indexOf(String(u.orgUnit || '')) < 0));
    if (incomplete) return null;
  }
  return u;
}
async function aiCfg() {
  const r = await aiColl(C.cfg).doc('CONFIG').get().catch(() => null);
  const c = (r && r.data) || {};
  const limits = {};
  Object.keys(ROLE_LIMITS).forEach(k => {
    const o = (c.roleLimits && c.roleLimits[k]) || {};
    limits[k] = { calls: Number(o.calls) > 0 ? Number(o.calls) : ROLE_LIMITS[k].calls, tokens: Number(o.tokens) > 0 ? Number(o.tokens) : ROLE_LIMITS[k].tokens };
  });
  return { enabled: c.enabled !== false, guestEnabled: c.guestEnabled === true,
    dailyLimit: Number(c.dailyLimit) > 0 ? Number(c.dailyLimit) : DEFAULT_DAILY,
    dayTokenCap: Number(c.dayTokenCap) > 0 ? Number(c.dayTokenCap) : DAY_TOKEN_CAP, limits };
}
// 2026-09-23 待办 4.8（L2）：这个人这次能看到的数据范围，写进 AI 审计（同服务端各读接口的口径）
function aiScopeOf(me) {
  if (!me) return '';
  if (me.role === 'sales') return '业务经理名下:' + me._openid;
  if (me.role === 'guest') return '客户公司:' + String(me.companyKey || me.company || me._openid);
  const u = data.unitScope(me);
  if (me.role === 'boss') return u ? ('单位:' + u) : '公司领导:全部';
  return '岗位:' + me.role;
}
// 2026-09-23 待办 4.8（L2）：查「谁查了谁的数据」。运维、公司领导能查（分公司领导不能——会看到别单位的人在查什么）
async function actAiAudit(me, e) {
  if (!(me.role === 'admin' || (me.role === 'boss' && !data.unitScope(me)))) return fail('AI 查询审计只有运维和公司领导能看');
  const from = String(e.from || today()).slice(0, 10), to = String(e.to || today()).slice(0, 10);
  const _ = db().command;
  const rows = await data.all(C.logs, { day: _.gte(from).and(_.lte(to)) }).catch(() => []);
  const dir = await peopleDir();   // 2026-09-23 待办 1.10（D13）
  const who = String(e.who || '').trim(), kw = String(e.kw || '').trim();
  const out = rows.filter(l => !l.pending && ((l.toolArgs && l.toolArgs.length) || (l.calls || []).some(c => c.prompt)))   // 问过话、调过工具的
    .filter(l => !who || String(l.user || '').indexOf(who) >= 0 || String(l.openid || '') === who)
    .filter(l => !kw || JSON.stringify(l.toolArgs || []).indexOf(kw) >= 0 || String((l.calls || []).map(c => c.prompt || '').join(' ')).indexOf(kw) >= 0)
    .sort((a, b) => (String(b.at || '') > String(a.at || '') ? 1 : -1)).slice(0, 200)
    .map(l => ({ at: l.at, day: l.day, user: l.user ? pLbl(dir, l.user, l.role) : '', role: l.role || '', dataScope: l.dataScope || '', tools: (l.toolArgs || []).map(t => t.tool + (t.denied ? '（被拒）' : '')),
      // 个人信息出口 #48：老留痕里可能还有没打码的——公司领导那支再跑一遍打码；运维照原样（新留痕落库前已打码）
      args: (l.toolArgs || []).map(t => me.role === 'admin' ? t.args : scrubDeep(t.args)), q: (me.role === 'admin' ? (s => s) : PII.maskText)(String(((l.calls || []).filter(c => c.prompt).pop() || {}).prompt || '').slice(0, 120)), refused: !!l.refused }));
  return done({ from: from, to: to, rows: out });
}
// 2026-09-24 个人信息出口 #47（审核定）：ailogs 只存打码版——留痕里所有文字（提示词、输出、工具参数）落库前过 pii.maskText
const PII = require('./pii.js');
function scrubDeep(v) {
  if (typeof v === 'string') return PII.maskText(v);
  if (Array.isArray(v)) return v.map(scrubDeep);
  if (v && typeof v === 'object' && !(v instanceof Date) && Object.getPrototypeOf(v) === Object.prototype) { const o = {}; Object.keys(v).forEach(function (k) { o[k] = scrubDeep(v[k]); }); return o; }
  return v;
}
async function logCall(me, action, rec) {
  rec = scrubDeep(rec);
  try {
    await aiColl(C.logs).add({ data: Object.assign({ action, day: today(), openid: (me && me._openid) || '', user: (me && me.name) || '', role: (me && me.role) || '', at: db().serverDate() }, rec) });
  } catch (e) { console.warn('[ai] 留痕失败', e && e.message); }
}
// 占位：先写一条 pending 留痕（计入当日次数），跑完再补全
async function reserveSlot(me, action) {
  try {
    const r = await aiColl(C.logs).add({ data: { action, day: today(), openid: me._openid, user: me.name || '', role: me.role || '', pending: true, at: db().serverDate() } });
    return (r && r._id) || '';
  } catch (e) { console.warn('[ai] 占位失败', e && e.message); return ''; }
}
async function finishLog(slot, me, action, rec) {
  rec = scrubDeep(rec);   // #47
  if (!slot) return logCall(me, action, rec);
  try { await aiColl(C.logs).doc(slot).update({ data: Object.assign({ pending: false }, rec) }); }
  catch (e) { console.warn('[ai] 留痕失败', e && e.message); }
}
async function usedToday(me) {
  const r = await aiColl(C.logs).where({ openid: me._openid, day: today() }).count().catch(() => ({ total: 0 }));
  return r.total || 0;
}
// 全库今天用掉的 token（全局熔断用）。只数当天的留痕，取 1000 条封顶——
// 真到了这个量级早就熔断了，不会漏。
async function tokensTodayAll() {
  const r = await aiColl(C.logs).where({ day: today() }).field({ tokens: true }).limit(1000).get().catch(() => ({ data: [] }));
  return (r.data || []).reduce((a, x) => a + (Number(x.tokens) || 0), 0);
}
async function tokensToday(me) {
  const r = await aiColl(C.logs).where({ openid: me._openid, day: today() }).field({ tokens: true }).limit(1000).get().catch(() => ({ data: [] }));
  return (r.data || []).reduce((a, x) => a + (Number(x.tokens) || 0), 0);
}
// 本岗位今天的额度：不限的岗位返回 null
function limitOf(me, cfg) {
  if (NO_LIMIT_ROLES.indexOf(me.role) >= 0) return null;
  return cfg.limits[me.role] || { calls: cfg.dailyLimit, tokens: 300000 };
}
// 模型偶尔还是会在末尾自带免责语，界面组件已统一加，这里去掉，免得一条提示里出现两个免责括号
const DISCLAIM = /\s*[（(]\s*(?:仅作参考|仅供参考|以上(?:内容|建议)?仅供参考|仅为建议|AI\s*建议[^）)]{0,12})\s*[）)]\s*[。.]?\s*$|\s*(?:以上(?:内容|建议|分析)?仅供参考|仅供参考)[。.!！]?\s*$/;
function stripDisclaimer(t) {
  const s0 = String(t || '');
  let s = s0;
  for (let i = 0; i < 3 && DISCLAIM.test(s); i++) s = s.replace(DISCLAIM, '');
  if (s !== s0 && s && !/[。！？.!?」）)]$/.test(s)) s += '。';
  return s;
}
// 调模型的统一口子：失败抛 AIDOWN，由调用方降级
async function ask(ctx, p) {
  try {
    const r = await llm.chat(p);
    if (r && typeof r.text === 'string') r.text = stripDisclaimer(r.text);
    ctx.calls.push({ provider: r.provider, model: r.model, ms: r.ms, tokens: r.usage ? (r.usage.total_tokens || 0) : 0, prompt: clip(p.user, 4000), output: clip(r.text, 2000) });
    return r;
  } catch (e) {
    ctx.calls.push({ error: clip(e && e.message, 200), prompt: clip(p.user, 1000) });
    const err = new Error('AIDOWN'); err.cause = e; throw err;
  }
}
// 模型挂了也要能出结果的地方用它：失败返回 ''，不抛
async function askSoft(ctx, p) { try { return (await ask(ctx, p)).text; } catch (e) { return ''; } }

// ================= A1 车牌 + A3 规则质检 =================
async function actPlateCheck(me, e, ctx) {
  const id = String(e.orderId || '');
  if (!id) return fail('缺少单据标识');
  const r = await db().collection('orders').doc(id).get().catch(() => null);
  const o = r && r.data;
  if (!o || (me.role === 'wenxi' && !wenxiMay(o))) return fail('单据不存在');
  const bills = (Array.isArray(o.wenxiBills) ? o.wenxiBills : []).filter(b => b && (!e.truck || b.truck === e.truck));
  const out = [];
  const force = e.force === true && me.role === 'admin';
  for (const b of bills) {
    // 车牌识别、通用 OCR 都按次计费：同一车、同一组照片只核一次，已有结果直接返回；
    // 闻喜库重拍 / 补传后照片变了才重核（运维可 force 重跑）
    const cid = 'plate_' + id + '_' + core.normPlate(b.truck);
    const sig = ['head', 'tail', 'stamp', 'bill'].map(k => (b[k] || []).join(',')).join('|');
    if (!force) {
      const had = await aiColl(C.checks).doc(cid).get().catch(() => null);
      if (had && had.data && had.data.sig === sig) { out.push({ truck: b.truck, status: had.data.status, reason: had.data.reason, qa: had.data.qa || [], cached: true }); continue; }
    }
    const reads = [];
    for (const side of ['head', 'tail']) {
      for (const f of (b[side] || []).slice(0, 3)) {
        try { (await ocr.readPlates(f)).forEach(p => reads.push({ side, plate: p.plate, conf: p.conf })); }
        catch (err) { ctx.calls.push({ error: 'plate:' + clip(err.message, 80) }); }
      }
    }
    const cmp = core.comparePlate(b.truck, reads);
    const qa = [];
    for (const [kind, list] of [['stamp', b.stamp || []], ['bill', b.bill || []]]) {
      for (const f of list.slice(0, 2)) {
        try {
          const buf = await ocr.b64(f);
          const stats = await require('./qa.js').imageStats(buf);
          const texts = (await ocr.readText(f, buf)).map(c => c.text);
          require('./qa.js').judge(kind, stats, texts).forEach(i => qa.push({ kind, code: i.code, text: i.text }));
        } catch (err) { ctx.calls.push({ error: 'qa:' + clip(err.message, 80) }); }
      }
    }
    const rec = { type: 'plate', orderId: id, code: o.code || '', truck: b.truck, sig, reads, status: cmp.status, reason: cmp.reason, qa,
                  by: me.name, day: today(), at: db().serverDate() };
    await aiColl(C.checks).doc(cid).set({ data: rec });
    out.push({ truck: b.truck, status: cmp.status, reason: cmp.reason, qa });
  }
  return done({ orderId: id, results: out });
}
async function actQChecks(me, e) {
  const ids = (Array.isArray(e.orderIds) ? e.orderIds : []).map(String).slice(0, 100);
  if (!ids.length) return done([]);
  const _ = db().command;
  let r = await aiColl(C.checks).where({ type: 'plate', orderId: _.in(ids) }).limit(1000).get().catch(() => ({ data: [] }));
  if (me.role === 'wenxi') {
    const os = await db().collection('orders').where({ _id: _.in(ids) }).field({ mode: true, exported: true, voided: true }).limit(100).get().catch(() => ({ data: [] }));
    const okIds = (os.data || []).filter(wenxiMay).map(o => o._id);
    r = { data: (r.data || []).filter(x => okIds.indexOf(x.orderId) >= 0) };
  }
  // 2026-09-23 待办 0.9 补：业务经理只拿自己名下单子的车牌核对结果——原来传任意 orderId 都能读到别人单上的车牌
  if (me.role === 'sales') {
    const os = await db().collection('orders').where({ _id: _.in(ids) }).field({ _openid: true, salesOpenid: true }).limit(100).get().catch(() => ({ data: [] }));
    const okIds = (os.data || []).filter(o => ownsPlan(me, { salesOpenid: o.salesOpenid })).map(o => o._id);
    r = { data: (r.data || []).filter(x => okIds.indexOf(x.orderId) >= 0) };
  }
  // 2026-09-23 返修 I7：分公司 / 科室领导的车牌核对结果只给本单位的单
  if (me.role === 'boss' && data.unitScope(me)) {
    const os = await db().collection('orders').where({ _id: _.in(ids) }).field({ orgUnit: true }).limit(100).get().catch(() => ({ data: [] }));
    const okIds = (os.data || []).filter(o => String(o.orgUnit || '公司领导') === data.unitScope(me)).map(o => String(o._id));
    r = { data: (r.data || []).filter(x => okIds.indexOf(String(x.orderId)) >= 0) };
  }
  return done((r.data || []).map(x => ({ orderId: x.orderId, truck: x.truck, status: x.status, reason: x.reason, qa: x.qa || [] })));
}

// ================= A2 AI 校对 =================
// 规则识别（settle）先出结果、先显示；前端再把 fileID 和规则结果丢给这里（不等返回），
// 后台 OCR + 模型整理，逐字段和规则结果比，差异存进 aidocs；前端轮询 qDoc。
// 按人分开存：别人拿同一个 fileID 来跑，写的是他自己的那条，读不到、也盖不掉原主的结果
function docKey(kind, fileID, openid) {
  return 'doc_' + kind + '_' + require('crypto').createHash('sha1').update(kind + '|' + fileID + '|' + (openid || '')).digest('hex').slice(0, 32);
}
function legacyToNew(kind, old) {
  if (!old || kind !== 'mill') return old || null;
  return Object.assign({}, old, { rows: (old.rows || []).map(r => {
    const m = String(r.name || '').match(/Φ(\d+)(?:×(\d+))?/);
    return r.multi ? { cat: r.cat, dia: m ? Number(m[1]) : null, len: m && m[2] ? Number(m[2]) : 0, e4: r.e4, e5: r.e5, ty: r.ty }
      : { cat: r.cat, dia: m ? Number(m[1]) : null, stock: r.stock };
  }) });
}
function diffFields(rule, ai, kind) {
  const a = doc.flatten(kind ? doc.alignRows(kind, rule, ai) : ai), b = doc.flatten(rule);
  const keys = Array.from(new Set(Object.keys(a).concat(Object.keys(b))));
  return keys.filter(k => {
    const x = a[k], y = b[k];
    if ((x === null || x === undefined || x === '') && (y === null || y === undefined || y === '')) return false;
    if (typeof x === 'number' || typeof y === 'number') return !(Math.abs(Number(x) - Number(y)) < 0.0015);
    return String(x === undefined ? '' : x).replace(/\s/g, '') !== String(y === undefined ? '' : y).replace(/\s/g, '');
  }).map(k => ({ field: k, rule: b[k] === undefined ? null : b[k], ai: a[k] === undefined ? null : a[k] }));
}
async function actDocShadow(me, e, ctx) {
  const kind = String(e.kind || '');
  const K = doc.KINDS[kind];
  if (!K) return fail('不支持的单据类型');
  if (K.roles.indexOf(me.role) < 0) return fail('无权识别这类单据');
  const fileID = String(e.fileID || '');
  if (!fileID) return fail('缺少图片');
  if (!fileOk(fileID, UPLOAD_DIRS[kind])) return fail('只能识别本页刚上传的图片');
  const key = docKey(kind, fileID, me._openid);
  const rule = legacyToNew(kind, e.rule || null);
  await aiColl(C.docs).doc(key).set({ data: { kind, fileID, status: 'running', rule, openid: me._openid, user: me.name, day: today(), at: db().serverDate() } });
  let result = null, status = 'done', note = '';
  try {
    const cells = await ocr.readText(fileID);
    const lines = ocr.toLines(cells);
    const r = await ask(ctx, { system: doc.sysPrompt(kind), user: '下面是 OCR 按行识别出的文字（每行内按从左到右）：\n' + lines.join('\n').slice(0, 6000) });
    const raw = llm.pickJson(r.text);
    if (!raw) { status = 'failed'; note = '模型没按格式返回'; }
    else result = doc.normalize(kind, raw);
  } catch (err) { status = 'failed'; note = clip(err.cause ? err.cause.message : err.message, 80); }
  const diffs = result && rule ? diffFields(rule, result, kind) : [];
  await aiColl(C.docs).doc(key).update({ data: { status, note, ai: result, diffs, low: result ? result.low : [], doneAt: db().serverDate() } });
  return done({ key, status, diffs: diffs.length });
}
async function actQDoc(me, e) {
  const key = docKey(String(e.kind || ''), String(e.fileID || ''), me._openid);
  const r = await aiColl(C.docs).doc(key).get().catch(() => null);
  const d = r && r.data;
  if (!d || (d.openid !== me._openid && me.role !== 'admin')) return done({ status: 'none' });
  return done({ status: d.status, diffs: d.diffs || [], low: d.low || [], ai: d.status === 'done' ? d.ai : null });
}
// 人按「确认」后：规则结果、AI 结果、最终值三方比对，两边准确率各记一笔
async function actDocConfirm(me, e) {
  const key = docKey(String(e.kind || ''), String(e.fileID || ''), me._openid);
  const r = await aiColl(C.docs).doc(key).get().catch(() => null);
  const d = r && r.data;
  if (!d) return done({ recorded: false });
  if (d.openid !== me._openid && me.role !== 'admin') return fail('只能确认自己的识别');
  const final = legacyToNew(d.kind, e.final || {});
  const ruleAcc = d.rule ? doc.accuracy(d.rule, final, d.kind) : null;
  const aiAcc = d.ai ? doc.accuracy(d.ai, final, d.kind) : null;
  const adopted = (Array.isArray(e.adopted) ? e.adopted : []).map(String).slice(0, 100);
  await aiColl(C.docs).doc(key).update({ data: { final, ruleAcc, aiAcc, adopted, confirmedBy: me.name, confirmedAt: db().serverDate() } });
  return done({ recorded: true, ruleAcc, aiAcc });
}

// ================= E1 导表 / E2 规格（规则失败时才调） =================
const SHEET_KINDS = { settlement: '建龙结算单', shipment: '建龙发货表', plan: '提货计划表', price: '每日指导价表', outlist: '出库清单', quote: '客户定价单', invoice: '开票数据表' };
const SHEET_FIELDS = ['spec', 'pieces', 'weight', 'price', 'amount', 'date', 'truck', 'party', 'code', 'no'];
async function sheetHead(fileID, n) {
  const XLSX = require('xlsx');
  const r = await cloud.downloadFile({ fileID });
  const wb = XLSX.read(r.fileContent, { type: 'buffer' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' }).slice(0, n || 8);
}
async function actSheetKind(me, e, ctx) {
  let src = Array.isArray(e.rows) ? e.rows : [];
  if (!src.length && e.fileID) {
    if (!fileOk(e.fileID, UPLOAD_DIRS.sheetKind)) return fail('只能识别本页刚上传的表格');
    try { src = await sheetHead(String(e.fileID)); } catch (err) { return fail('表格读不出来'); }
  }
  const head = src.slice(0, 8).map(r => (Array.isArray(r) ? r : []).slice(0, 20).map(c => String(c === null || c === undefined ? '' : c).slice(0, 30)));
  if (!head.length) return fail('表头为空');
  const r = await ask(ctx, { system: '你在判断一张 Excel 表是哪类业务表。可选类型：' + JSON.stringify(SHEET_KINDS) + '。只输出 JSON：{"kind":"类型键或unknown","headerRow":表头所在行号从0起,"columns":{"字段名":列号},"confidence":0到1}。字段名只能用：' + SHEET_FIELDS.join(','),
    user: '表的前几行：\n' + head.map((row, i) => i + ': ' + row.join(' | ')).join('\n') });
  const j = llm.pickJson(r.text) || {};
  const kind = SHEET_KINDS[j.kind] ? j.kind : 'unknown';
  const width = Math.max(0, ...head.map(x => x.length));
  const cols = {};
  Object.keys(j.columns || {}).forEach(k => { const c = Number(j.columns[k]); if (SHEET_FIELDS.indexOf(k) >= 0 && Number.isInteger(c) && c >= 0 && c < width) cols[k] = c; });
  const hr = Number(j.headerRow);
  return done({ kind, kindName: SHEET_KINDS[kind] || '认不出', headerRow: Number.isInteger(hr) && hr >= 0 && hr < head.length ? hr : null,
    columns: cols, confidence: Math.max(0, Math.min(1, Number(j.confidence) || 0)), needConfirm: true });
}
async function actSpecNorm(me, e, ctx) {
  let src = Array.isArray(e.items) ? e.items : [];
  const fromFile = !src.length && !!e.fileID;
  if (fromFile) {
    if (!fileOk(e.fileID, UPLOAD_DIRS.specNorm)) return fail('只能识别本页刚上传的清单');
    try { src = (await sheetHead(String(e.fileID), 60)).map(r => (Array.isArray(r) ? r : []).map(c => String(c)).filter(Boolean).join(' ')).filter(t => /\d/.test(t)); }
    catch (err) { return fail('表格读不出来'); }
  }
  const items = src.map(String).filter(Boolean).slice(0, 30);
  if (!items.length) return fail('没有要归一的内容');
  const r = await ask(ctx, { system: '把客户随手写的钢筋规格归一到标准名称。标准名称只能从这个列表选：' + SPEC_NAMES.join('、') + '。只输出 JSON 数组：[{"input":"原文","spec":"标准名称或null","weight":吨数或0,"pieces":件数或0,"confidence":0到1,"note":"缺长度等说明"}]。没写长度的螺纹钢 spec 给 null。',
    user: items.map((x, i) => (i + 1) + '. ' + x).join('\n') });
  const arr = llm.pickJson(r.text);
  const list = items.map((input, i) => {
    const x = (Array.isArray(arr) ? arr[i] : null) || {};
    const spec = SPEC_NAMES.indexOf(x.spec) >= 0 ? x.spec : null;
    // 从文件读的行不回原文：只回归一后的标准规格和数
    return { input: fromFile ? '' : input, spec, weight: Number(x.weight) > 0 ? Number(x.weight) : 0, pieces: Number(x.pieces) > 0 ? Math.round(Number(x.pieces)) : 0,
             confidence: spec ? Math.max(0, Math.min(1, Number(x.confidence) || 0)) : 0, note: clip(x.note || '', 20), needConfirm: true };
  });
  return done({ items: list });
}

// ================= L4 审批风险（异步生成，存 aichecks，不碰计划） =================
// 客户提交计划时由前端顺手触发：即使客户侧开关关着也会跑（结果只给领导看、不回客户），
// 所以它算「内部审批辅助」，不算客户侧 AI。
async function riskFor(plan, env, ctx) {
  const rows = (plan.rows && plan.rows.length) ? plan.rows : [].concat(...((plan.trucks || []).map(t => t.rows || [])));
  const exp = core.customerExposure(env.os, String(plan.customerName || ''));
  const hits = core.approveRisk({ rows, stock: env.stock, fundLimit: env.fundLimit, fundUsed: env.fundUsed, unpaid: exp.unpaid, uninvoiced: exp.uninvoiced });
  const text = hits.length ? await askSoft(ctx, { system: '你在给审批的领导写一句提醒。把命中的风险合成 1~2 句话，先说最重要的。只提示，不要建议驳回。' + NUMBERS_ONLY,
    user: JSON.stringify({ 客户: plan.customerName || '', 计划吨数: plan.totalWeight, 风险: hits.map(h => h.text) }) }) : '';
  const rec = { type: 'risk', planId: plan._id, hits, text: text.slice(0, 200) || hits.map(h => h.text).join('；'), aiText: !!text, day: today(), at: db().serverDate() };
  await aiColl(C.checks).doc('risk_' + plan._id).set({ data: rec });
  return rec;
}
async function envForRisk() {
  const [os, ps, cfg] = await Promise.all([data.orders(), data.prices(), data.config()]);
  return { os, ps, stock: core.stockBySpec(os, ps, today()), fundLimit: data.fundLimitOf(cfg), fundUsed: core.fundUsed(os, ps) };
}
// 2026-09-24 C7 批 E4（审核派，设计 preflight 扫 ai 查出）：不存在、别家、别人名下、别单位——一律「无权限或不存在」，拿别人的计划号试不出存不存在
const NOPE_MSG = '无权限或不存在';
async function actApproveRisk(me, e, ctx) {
  const id = String(e.planId || '');
  const r0 = id ? await db().collection('plans').doc(id).get().catch(() => null) : null;
  const plan = r0 && r0.data;
  if (!plan) return fail(NOPE_MSG);   // 2026-09-24 C7 批 E4：无权与不存在同一句
  const boss = me.role === 'boss' || me.role === 'admin';
  // 2026-09-23 返修 I7：客户按公司（员工同主账号，me._coIds 入口算好）；原来只认本人提交
  // 2026-09-23 I8 根治（同 api coDocOk）：单上有 companyKey 的只认它，老单照旧按提交人
  // 2026-09-24 I8 返修 3：老单按人认时排除内部岗建的（同 api coDocOk / data.guestPlansFrom）
  // 2026-09-24 隔离返修（r95_hash）：哨兵对象（业务经理录的）和 # 打头的 key 显式排除
  if (me.role === 'guest' && ((plan.companyKey && typeof plan.companyKey === 'object') || String(me._coKey || me.companyKey || '').charAt(0) === '#')) return fail(NOPE_MSG);
  if (me.role === 'guest' && (plan.companyKey ? plan.companyKey !== String(me._coKey || me.companyKey || '')
    : (['sales', 'boss', 'keeper', 'admin', 'purchase', 'wenxi'].indexOf(String(plan.byRole || '')) >= 0 || (me._coIds || [me._openid]).indexOf(String(plan._openid || '')) < 0))) return fail(NOPE_MSG);   // 2026-09-24 C7 批 E4：无权与不存在同一句
  if (me.role === 'sales' && !ownsPlan(me, plan)) return fail(NOPE_MSG);
  // 2026-09-23 返修 I6：分公司 / 科室领导只看本单位计划的风险（保本价、客户欠款这些钱的事）
  if (me.role === 'boss' && data.unitScope(me) && String(plan.orgUnit || '公司领导') !== data.unitScope(me)) return fail(NOPE_MSG);
  const rec = await riskFor(plan, await envForRisk(), ctx);
  // 风险内容（保本价、客户欠款、资金占用）只给领导/运维；客户、业务经理触发只回「已排队」
  return done(boss ? { hits: rec.hits, text: rec.text } : { queued: true });
}
async function actQRisk(me, e) {
  const ids = (Array.isArray(e.planIds) ? e.planIds : []).map(String).slice(0, 100);
  if (!ids.length) return done([]);
  const _ = db().command;
  let r = await aiColl(C.checks).where({ type: 'risk', planId: _.in(ids) }).limit(200).get().catch(() => ({ data: [] }));
  // 2026-09-23 返修 I6：分公司 / 科室领导只拿本单位计划的风险提示（原来传别单位的计划号照样读到）
  const unit = data.unitScope(me);
  if (unit) {
    const ps = await db().collection('plans').where({ _id: _.in(ids) }).field({ orgUnit: true }).limit(100).get().catch(() => ({ data: [] }));
    const okIds = (ps.data || []).filter(p => String(p.orgUnit || '公司领导') === unit).map(p => String(p._id));
    r = { data: (r.data || []).filter(x => okIds.indexOf(String(x.planId)) >= 0) };
  }
  return done((r.data || []).map(x => ({ planId: x.planId, hits: x.hits || [], text: x.text || '' })));
}

// ================= 每日批量（每天 06:00 定时 + 运维手动） =================
// E5 日报要点、B1 价格区间、B2 参考报价区间、B3 利润情景、资金预警、E3 出库建议说明、
// E6 行情解读、C1 周/月研判、异常操作巡检、给待审批计划补风险提示。全部写 aidaily，不外发。
function ymdShift(d, n) { return core.ymdAdd(d, n); }
function flowSum(os, st, en, ps) {
  // 与经营报告页 win() 同一算法（core.bizWindow）：出库成本按截至期末的加权均价，直发按当日指导价/结算价
  const r = core.bizWindow(os, ps || [], st, en);
  const w = x => core.r2(x);
  return { start: st, end: en, 入库吨: w(r.inW), 出库吨: w(r.outW), 直发吨: w(r.dW), 销售额万元: core.r2(r.sale / 10000), 毛利万元: core.r2(r.gross / 10000),
           毛利率: r.rate === null ? null : core.r2(r.rate), 暂估行: r.estLines, inT: w(r.inW), outT: w(r.outW) };
}
function fundForecast(os, ps, limit, day) {
  // 近 14 天出入库带来的额度净变化，线性外推「还能撑几天」；样本不足不预测
  const used = core.fundUsed(os, ps);
  const past = core.fundUsed(os.filter(o => String(o.date) <= ymdShift(day, -14)), ps);
  const perDay = (used - past) / 14;
  const left = limit - used;
  return { limit, used: core.r2(used), left: core.r2(left), pct: limit > 0 ? core.r2(used / limit * 100) : null,
           perDay: core.r2(perDay), daysLeft: perDay > 1 && left > 0 ? Math.floor(left / perDay) : null, warn: limit > 0 && used / limit >= 0.85 };
}
// 2026-09-23 待办 1.10（D13）：巡检提示、查询审计里的「谁」按「单位 · 姓名」/「公司 · 姓名」（名录同 api loadPeople）
const CN = require('./custname.js');
async function peopleDir() {
  try { const r = await db().collection('users').field({ name: true, role: true, orgUnit: true, company: true }).limit(1000).get(); return CN.buildPeople(r.data || []); }
  catch (err) { return {}; }
}
function pLbl(dir, name, role) { const n = String(name || '').trim(); const p = dir[n] || {}; return CN.whoLabel(n, role || p.role, p.company, p.orgUnit); }
async function patrol(day) {
  const dir = await peopleDir();
  // 夜里动手那条要看前一晚，所以整体窗口仍从前一天 0 点起
  const since = new Date(Date.parse(ymdShift(day, -1) + 'T00:00:00+08:00'));
  const logs = await data.all('oplogs', { t: db().command.gte(since) }).catch(() => []);
  const out = [];
  const hourOf = t => (new Date(t).getUTCHours() + 8) % 24;
  logs.forEach(l => { const h = hourOf(l.t); if ((h >= 22 || h < 6) && !/登录|退出|查看/.test(l.act || '')) out.push({ rule: 'night', text: pLbl(dir, l.by, l.byRole) + ' 在 ' + h + ' 点「' + (l.act || '') + '」', at: l.t }); });
  // 「一天内作废/撤销 ≥3 次」按自然日数：整段窗口是 30 小时（前一天 0 点 → 今天 6 点跑），
  // 直接数会把两天的合起来算，凑够 3 次就误报（2026-09-18 审查）。
  const voids = {};
  const ymdOf = t => new Date(new Date(t).getTime() + 8 * 3600000).toISOString().slice(0, 10);
  logs.filter(l => /作废|撤销/.test(l.act || '')).forEach(l => {
    const k = (l.by ? pLbl(dir, l.by, l.byRole) : '?') + '|' + ymdOf(l.t);
    voids[k] = (voids[k] || 0) + 1;
  });
  Object.keys(voids).forEach(k => {
    if (voids[k] < 3) return;
    const p2 = k.split('|');
    out.push({ rule: 'voids', text: p2[0] + ' 在 ' + p2[1] + ' 一天内作废/撤销 ' + voids[k] + ' 次' });
  });
  return out.slice(0, 30);
}
async function dailyJob(force) {
  const day = today();
  const exist = await aiColl(C.daily).doc(day).get().catch(() => null);
  if (exist && exist.data && exist.data.status === 'done' && !force) return { day, skipped: true };
  const ctx = { calls: [] };
  const [os, ps, pls, cfg] = await Promise.all([data.orders(), data.prices(), data.plans(), data.config()]);
  const stock = core.stockBySpec(os, ps, day);
  const limit = data.fundLimitOf(cfg);
  // B1：每个有样本的规格出区间（纯程序），存 aipredicts 供回测
  const specs = Array.from(new Set(Object.keys(stock).concat(SPEC_NAMES.filter(s => /×9000$/.test(s)))));
  const bands = specs.map(s => core.priceBand(ps, s, day, 5)).filter(b => b.enough);
  await Promise.all(bands.map(b => aiColl(C.preds).doc('band_' + day + '_' + b.spec.replace(/[^0-9A-Za-z]/g, ''))
    .set({ data: { kind: 'band', spec: b.spec, source: 'daily', band: b, day, at: db().serverDate() } })));
  // B2：参考报价区间（不分客户）
  const advices = Object.keys(stock).map(s => {
    const b = bands.find(x => x.spec === s);
    const a = core.pricingAdvice({ stock: stock[s], hist: core.dealHistory(os, s, '', 10), band: b, freight: 0, quote: 0 });
    return Object.assign({ spec: s, bal: stock[s].bal, age: stock[s].age }, a);
  });
  await Promise.all(advices.filter(a => a.low > 0).map(a => aiColl(C.preds).doc('adv_' + day + '_' + a.spec.replace(/[^0-9A-Za-z]/g, ''))
    .set({ data: { kind: 'advice', spec: a.spec, party: '', source: 'daily', advice: a, day, at: db().serverDate() } })));
  const scenario = core.profitScenario(stock, ps, day);
  const fund = fundForecast(os, ps, limit, day);
  // 区间与经营报告页同口径：周报 = 本周一到今天，上期整体前推 7 天；月报 = 本月 1 号到今天，上期 = 上月同期
  const [wa, wb] = asst.period({ period: 'week' }, day);
  const week = flowSum(os, wa, wb, ps), weekPrev = flowSum(os, ymdShift(wa, -7), ymdShift(wb, -7), ps);
  const monthStart = day.slice(0, 8) + '01';
  const month = flowSum(os, monthStart, day, ps);
  const py = Number(day.slice(0, 4)), pm = Number(day.slice(5, 7));
  const ppy = pm === 1 ? py - 1 : py, ppm = pm === 1 ? 12 : pm - 1;
  const pLast = new Date(Date.UTC(ppy, ppm, 0)).getUTCDate();
  const p2 = n => (n < 10 ? '0' : '') + n;
  const monthPrev = flowSum(os, ppy + '-' + p2(ppm) + '-01', ppy + '-' + p2(ppm) + '-' + p2(Math.min(Number(day.slice(8, 10)), pLast)), ps);
  const todo = {
    pending: pls.filter(p => p.status === 'pending').length,
    customer: pls.filter(p => p.status === 'customer_submitted').length,
    locked: pls.filter(p => p.status === 'locked').length,
    uninvoiced: os.filter(o => (o.mode === 'out' || o.mode === 'direct') && o.saleSettleStatus === 'settled' && o.saleInvoiceStatus !== 'invoiced').length,
    unverified: os.filter(o => o.mode === 'in' && o.verified !== true).length
  };
  const alerts = await patrol(day);
  const oldest = Object.values(stock).sort((a, b) => b.age - a.age).slice(0, 3);
  // 在库货值按全系统唯一口径（加权平均 stockRemain）报给领导：情景测算内部用的是 FIFO 批次成本，
  // 两个数差一截，领导在日报和看板上会看到两个「在库货值」（2026-09-18 审查）
  const remain = price.stockRemain(os, ps);
  const stockValue = core.r2(Object.keys(remain).reduce((a, k) => a + Number(remain[k].cost || 0), 0));
  const facts = { 日期: day, 本周: week, 上周: weekPrev, 本月: month, 在库吨数: scenario.tons,
    在库货值: stockValue, 资金占用: stockValue, 账面盈亏: scenario.markPnl,
    预付额度: fund, 待办: todo, 挂牌走势: bands.slice(0, 8).map(b => ({ 规格: b.spec, 最新: b.last, 近5期: b.chg5, 走势: b.trend })), 异常操作: alerts.length };
  // 先把程序算的落盘（partial）：后面模型再慢、再超时，页面也有数可读
  const rec = { day, status: 'partial', facts, digest: '', weekInsight: '', monthInsight: '', market: '', bandNote: '', batchNote: '', scenarioNote: '',
    bands: bands.map(b => ({ spec: b.spec, last: b.last, lastDate: b.lastDate, low: b.low, high: b.high, trend: b.trend, n: b.n, chg5: b.chg5 })),
    advices: advices.map(a => ({ spec: a.spec, bal: a.bal, age: a.age, even: a.even, low: a.low, high: a.high, recentAvg: a.recentAvg, recentN: a.recentN, flags: a.flags })),
    scenario, fund, oldest, alerts, todo, aiOk: false, at: db().serverDate() };
  await aiColl(C.daily).doc(day).set({ data: rec });
  // 7 段文字并发生成
  const S = (sys, user) => askSoft(ctx, { system: sys + NUMBERS_ONLY, user: JSON.stringify(user) });
  // 走查 M22：读者是领导、只扫一眼。要点必须写清数字、单位、该找谁；全文 150 字内、一句 40 字内。
  // 「每个数字带单位」在 assistant.js 的系统提示第 7 条已有一份，这里是日报这条链自己的提示词，
  // 两处不冲突（那条管问答，这条管日报），但用词保持一致，别叠出两套说法。
  const ANALYST = '你在给公司领导写日报。先一句总体好坏，再列最多 3 条最该先办的事：'
    + '每条写清数字、单位（吨 / 元 / 万元 / 车 / 张）和该找谁（库管、业务经理、物采）。'
    + '全文 150 字以内，一句不超过 40 字。';
  const texts = await Promise.all([
    // 走查 M23：去掉「（AI 参考）」这种自我标注，改成能直接印在页面上的要点
    S('你在给公司领导写「今日要点」，3 条以内，每条一句、带数字和单位，不超过 25 字。', facts),
    S(ANALYST, { 周期: '周', 本期: week, 上期: weekPrev, 资金: fund, 情景: scenario.rows, 待办: todo }),
    S(ANALYST, { 周期: '月', 本期: month, 上月同期: monthPrev, 资金: fund, 情景: scenario.rows, 待办: todo }),
    bands.length ? S('你在给钢材客户写一段行情解读（不超过 80 字），只基于建龙挂牌价走势，不提成本、库存和利润，不承诺价格。', bands.slice(0, 6).map(b => ({ 规格: b.spec, 最新挂牌价: b.last, 近5期涨跌: b.chg5, 走势: b.trend }))) : Promise.resolve(''),
    bands.length ? S('你是行情分析助手，用 2 句话说明挂牌价整体走势和依据。', bands.slice(0, 10)) : Promise.resolve(''),
    // 走查 M24：写清压了多少天、每天多压一天多花多少钱，并点名该找谁
    oldest.length ? S('你在提醒库管和业务经理先出哪几个规格的存货，2 句话：写清压了多少天、每天多压一天多花多少钱（元）。', oldest.map(s => ({ 规格: s.spec, 在库吨: s.bal, 库龄天: s.age, 每天资金成本元: core.r2(s.bal * core.HOLD) }))) : Promise.resolve(''),
    S('你是风险提示助手，根据在库货值情景写 2 条风险提示。', { 在库: scenario.tons, 占用: scenario.occupied, 情景: scenario.rows, 资金: fund })
  ]);
  const [digest, weekInsight, monthInsight, market, bandNote, batchNote, scenarioNote] = texts;
  await aiColl(C.daily).doc(day).update({ data: { status: 'done', digest: digest.slice(0, 400), weekInsight: weekInsight.slice(0, 600), monthInsight: monthInsight.slice(0, 600),
    market: market.slice(0, 160), bandNote: bandNote.slice(0, 200), batchNote: batchNote.slice(0, 200), scenarioNote: scenarioNote.slice(0, 300),
    aiOk: !ctx.calls.some(c => c.error), doneAt: db().serverDate() } });
  rec.aiOk = !ctx.calls.some(c => c.error);
  // L4 兜底：待审批计划还没有风险提示的补上，一次最多 10 张，并发
  const env = { os, ps, stock, fundLimit: limit, fundUsed: fund.used };
  const pend = pls.filter(x => x.status === 'pending');
  const need = [];
  for (const p of pend) { if (need.length >= 10) break; const has = await aiColl(C.checks).doc('risk_' + p._id).get().catch(() => null); if (!(has && has.data)) need.push(p); }
  await Promise.all(need.map(p => riskFor(p, env, ctx).catch(() => null)));
  const risks = need.length;
  await logCall({ name: '每日批量', role: 'system' }, 'daily', { ok: true, calls: ctx.calls, tokens: ctx.calls.reduce((s, c) => s + (c.tokens || 0), 0), fallback: ctx.calls.some(c => c.error) });
  // 90 天前的调用留痕清掉
  await aiColl(C.logs).where({ at: db().command.lt(new Date(Date.now() - RETAIN_DAYS * 86400000)) }).remove().catch(() => {});
  return { day, bands: bands.length, advices: advices.length, risks, aiOk: rec.aiOk };
}
// 按岗位裁剪：客户只拿行情解读（且要开关打开）；业务经理拿行情和参考报价；物采拿行情和资金；库管拿出库建议
async function actQDaily(me, e) {
  const cfg = await aiCfg();
  let r = await aiColl(C.daily).doc(today()).get().catch(() => null);
  if (!(r && r.data)) r = await aiColl(C.daily).doc(core.ymdAdd(today(), -1)).get().catch(() => null);
  const d = r && r.data;
  if (!d) return done(null);
  const base = { day: d.day, aiOk: d.aiOk, at: d.doneAt || d.at || null };
  // 2026-09-24 审核（越权 ③，09-19 口径「客户只给涨跌、不给绝对价」）：客户那一路 bands 不带 last（最新挂牌价绝对值），只给涨跌额 chg5 和方向 trend
  if (me.role === 'guest') return done(cfg.guestEnabled ? Object.assign(base, { bands: d.bands.map(b => ({ spec: b.spec, chg5: b.chg5, trend: b.trend })) }) : null);   // 2026-09-24 审核定：客户不下发 market（AI 写的行情解读，文字里可能带绝对价、控制不住）；看行情走行情页的涨跌
  const pick = {
    boss: ['digest', 'weekInsight', 'monthInsight', 'bands', 'bandNote', 'advices', 'scenario', 'scenarioNote', 'fund', 'alerts', 'todo', 'oldest', 'batchNote', 'market'],
    admin: ['digest', 'weekInsight', 'monthInsight', 'bands', 'bandNote', 'advices', 'scenario', 'scenarioNote', 'fund', 'alerts', 'todo', 'oldest', 'batchNote', 'market'],
    sales: ['bands', 'bandNote', 'advices', 'market', 'oldest', 'batchNote'],
    purchase: ['bands', 'bandNote', 'fund', 'market'],
    keeper: ['oldest', 'batchNote']
  }[me.role] || [];
  // 2026-09-23 待办 4.7（L1）：每日批量是全公司一份。分公司 / 科室领导按 D9 只看本单位的钱——
  // 综述、周 / 月研判、情景推演、待办汇总都是全公司口径（销售额、毛利、别单位的活），不给；
  // 行情、出库建议、资金额度环、最老库存本来就是全公司口径（同看板规格：预付环、在库不隔），照给。
  // 本单位的钱请在看板 / 经营报告看（那两处已按单位算）。按单位另跑一份批量要多花一次大模型，先不做，报审核。
  const unit = data.unitScope(me);
  const UNIT_OK = ['bands', 'bandNote', 'advices', 'fund', 'oldest', 'batchNote', 'market'];
  (unit ? pick.filter(k => UNIT_OK.indexOf(k) >= 0) : pick).forEach(k => { base[k] = d[k]; });
  // 2026-09-24 隔离复核 Q1：库管不看钱——压库最久只留 spec / bal / age（avg、even、noPriceW 能反推成本）
  if (me.role === 'keeper' && Array.isArray(base.oldest)) base.oldest = base.oldest.map(x => ({ spec: x.spec, bal: x.bal, age: x.age }));
  // 2026-09-24 隔离复核 Q3：参考报价的近期成交按本人范围重算（业务经理名下、分公司领导本单位）；样本不足 3 笔不出 recentAvg，只出按指导价的区间
  if (Array.isArray(base.advices) && (me.role === 'sales' || unit)) {
    try {
      const mine = await data.scopedOrders(me), ps0 = await data.prices(), t0 = today();
      base.advices = base.advices.map(a => {
        const hist = core.dealHistory(mine.filter(o => me.role !== 'sales' || data.ownSales(me, o)), a.spec, '', 10);
        const x = { spec: a.spec, bal: a.bal, age: a.age, even: a.even, flags: (a.flags || []).filter(f => !/成交/.test(f)) };
        if (hist.all.length >= 3) {
          const avg = core.r2(hist.all.slice(0, 5).reduce((s0, h) => s0 + h.price, 0) / Math.min(5, hist.all.length));
          return Object.assign(x, { recentAvg: avg, recentN: Math.min(5, hist.all.length), low: core.r10(Math.max(a.even || 0, avg - 20)), high: core.r10(avg + 30) });
        }
        const g = require('./price.js').priceOf(ps0, a.spec, t0);
        return Object.assign(x, g > 0 ? { low: core.r10(g), high: core.r10(g + 60), basis: '指导价' } : { low: 0, high: 0 });
      });
    } catch (e5) { base.advices = []; }
  }
  // 2026-09-24 AI 开放 §六-6：不再指页，按单位另算一份给他（本单位待审批计划、本周经营数）
  if (unit) {
    try {
      const os = await data.scopedOrders(me), ps = await data.prices(), pl = await data.scopedPlans(me);
      const t0 = today(), dow = (new Date(t0 + 'T00:00:00Z').getUTCDay() + 6) % 7, a = core.ymdAdd(t0, -dow);
      const r = core.bizWindow(os, ps, a, t0, null, await data.orders());   // Q9：成本按全公司加权均价
      const pend = pl.filter(p => p.status === 'pending').length;
      base.unitNote = unit + '本周销售 ' + (r.saleW || 0).toFixed(3) + ' 吨、' + ((r.sale || 0) / 10000).toFixed(3) + ' 万元，毛利 ' + ((r.gross || 0) / 10000).toFixed(3) + ' 万元；待审批计划 ' + pend + ' 张。';
    } catch (e4) { base.unitNote = unit + '本周经营数暂时没算出来。'; }
  }
  return done(base);
}

// ================= 运维 / 统计 =================
async function actSetAiConfig(me, e) {
  const cur = await aiColl(C.cfg).doc('CONFIG').get().catch(() => null);
  const c = Object.assign({}, (cur && cur.data) || {});
  delete c._id;
  if (typeof e.enabled === 'boolean') c.enabled = e.enabled;
  if (typeof e.guestEnabled === 'boolean') c.guestEnabled = e.guestEnabled;
  if (Number(e.dailyLimit) > 0) c.dailyLimit = Math.min(2000, Math.round(Number(e.dailyLimit)));
  if (Number(e.dayTokenCap) > 0) c.dayTokenCap = Math.min(50000000, Math.round(Number(e.dayTokenCap)));   // 全局熔断线，运维可调
  if (e.roleLimits && typeof e.roleLimits === 'object') {
    c.roleLimits = Object.assign({}, c.roleLimits || {});
    Object.keys(ROLE_LIMITS).forEach(k => {
      const o = e.roleLimits[k]; if (!o) return;
      const cur2 = Object.assign({}, c.roleLimits[k] || {});
      if (Number(o.calls) > 0) cur2.calls = Math.min(2000, Math.round(Number(o.calls)));
      if (Number(o.tokens) > 0) cur2.tokens = Math.min(5000000, Math.round(Number(o.tokens)));
      c.roleLimits[k] = cur2;
    });
  }
  c.by = me.name; c.at = db().serverDate();
  await aiColl(C.cfg).doc('CONFIG').set({ data: c });
  return done(await aiCfg());
}
async function actAiStats(me, e) {
  // 2026-09-23 返修 I7：AI 使用统计是全公司口径（各岗位、各人用量），只给公司领导和运维
  if (me.role === 'boss' && data.unitScope(me)) return fail('AI 使用统计按全公司看，请公司领导查看');
  const from = String(e.from || '0000-00-00'), to = String(e.to || '9999-99-99');
  const inWin = x => String(x.day || '') >= from && String(x.day || '') <= to;
  const [logs, checks, preds, docs, ps, os] = await Promise.all([data.all(C.logs, {}), data.all(C.checks, {}), data.all(C.preds, {}), data.all(C.docs, {}), data.prices(), data.orders()]);
  const byAction = {};
  logs.filter(inWin).forEach(l => { const a = byAction[l.action] || (byAction[l.action] = { calls: 0, ok: 0, fallback: 0, tokens: 0 }); a.calls++; if (l.ok) a.ok++; if (l.fallback) a.fallback++; a.tokens += Number(l.tokens || 0); });
  const pc = checks.filter(inWin).filter(x => x.type === 'plate');
  const a1 = { checked: pc.length, match: pc.filter(x => x.status === 'match').length, mismatch: pc.filter(x => x.status === 'mismatch').length,
               manual: pc.filter(x => x.status === 'unsure' || x.status === 'unread').length, qaFlags: pc.reduce((s, x) => s + (x.qa || []).length, 0) };
  const dc = docs.filter(inWin).filter(x => x.final);
  const agg = k => dc.filter(x => x[k] && x[k].total).reduce((s, x) => ({ docs: s.docs + 1, hit: s.hit + x[k].hit, total: s.total + x[k].total }), { docs: 0, hit: 0, total: 0 });
  const rA = agg('ruleAcc'), aA = agg('aiAcc');
  const a2 = { rule: Object.assign(rA, { rate: rA.total ? core.r2(rA.hit / rA.total * 100) : null }), ai: Object.assign(aA, { rate: aA.total ? core.r2(aA.hit / aA.total * 100) : null }),
               shadowed: docs.filter(inWin).length, flagged: docs.filter(inWin).filter(x => (x.diffs || []).length).length };
  let due = 0, hit = 0; const errs = [];
  preds.filter(inWin).filter(x => x.kind === 'band' && x.band && x.band.enough).forEach(p => { const b = core.backtestBand(p.band, ps); if (b.settled) { due++; if (b.hit) hit++; errs.push(Math.abs(b.err)); } });
  const b1 = { predictions: preds.filter(inWin).filter(x => x.kind === 'band').length, due, hit, hitRate: due ? core.r2(hit / due * 100) : null, mae: errs.length ? core.r2(errs.reduce((s, x) => s + x, 0) / errs.length) : null };
  const devs = [];
  preds.filter(inWin).filter(x => x.kind === 'advice' && x.advice && x.advice.low > 0).forEach(p => {
    const mid = (p.advice.low + p.advice.high) / 2; const d0 = String(p.day || '');
    os.filter(o => (o.mode === 'out' || o.mode === 'direct') && o.saleSettleStatus === 'settled' && String(o.date) >= d0 && String(o.date) <= core.ymdAdd(d0, 6) && (!p.party || o.party === p.party))
      .forEach(o => (o.items || []).filter(it => normSpec(it.spec) === p.spec && Number(it.salePrice) > 0).forEach(it => devs.push(Number(it.salePrice) - mid)));
  });
  const b2 = { matched: devs.length, meanDev: devs.length ? core.r2(devs.reduce((s, x) => s + x, 0) / devs.length) : null, meanAbsDev: devs.length ? core.r2(devs.reduce((s, x) => s + Math.abs(x), 0) / devs.length) : null };
  const risks = checks.filter(inWin).filter(x => x.type === 'risk');
  const l4 = { plans: risks.length, flagged: risks.filter(x => (x.hits || []).length).length };
  // 岗位额度 + 今天各岗位用了多少（运维在「AI 使用统计」页看和改，2026-09-18）
  let roles = null;
  if (me.role === 'admin' || me.role === 'boss') {
    const cfg2 = await aiCfg();
    const us = await data.all('users', {}, { _openid: true, uid: true, role: true });
    const roleOf = {};
    us.forEach(u => { const k = String(u._openid || u.uid || ''); if (k) roleOf[k] = String(u.role || ''); });
    const day = today(); const used = {};
    logs.filter(l => String(l.day || '') === day).forEach(l => {
      const r0 = roleOf[String(l.openid || '')] || '';
      if (!r0) return;
      const u2 = used[r0] || (used[r0] = { calls: 0, tokens: 0 });
      u2.calls++; u2.tokens += Number(l.tokens || 0);
    });
    roles = ROLE_ORDER.map(function (k) {
      const lim = NO_LIMIT_ROLES.indexOf(k) >= 0 ? null : (cfg2.limits[k] || null);
      return { role: k, name: ROLE_CN[k], limit: lim, used: used[k] || { calls: 0, tokens: 0 } };
    });
  }
  return done({ window: [from, to], byAction, a1, a2, b1, b2, l4, metrics: core.METRICS, roles: roles });
}

// ================= AI 助手 =================
const asst = require('./assistant.js');
const QUICK_LABEL = { wxTasks: '我的提货任务', stock: '今日库存', week: '本周经营', month: '本月经营', myPlans: '我的计划', mySales: '我的销售', arrivals: '今日到货', price: '钢厂价格' };
const QUICK_SUB = { wxTasks: '还没传凭证的单和车', stock: '各规格在库吨数', week: '进货、销售和毛利', month: '本月 1 号到今天', myPlans: '计划走到哪一步了',
  mySales: '我名下的销售和客户', arrivals: '今天到了几车、核实没有', price: '最新挂牌价' };
function quicksFor(role) {
  return Object.keys(asst.QUICK).filter(q => asst.INTENTS[asst.QUICK[q]].roles.indexOf(role) >= 0).map(q => ({ key: q, label: QUICK_LABEL[q], sub: QUICK_SUB[q] || '' }));
}
// 欢迎页只放 3 个最常用的（2026-09-18 用户：提示太多，参考支付宝阿宝精简）；聊天中的横条仍给全部
const WELCOME_PICK = { boss: ['week', 'stock', 'arrivals'], admin: ['week', 'stock', 'arrivals'], sales: ['mySales', 'myPlans', 'stock'],
  purchase: ['arrivals', 'stock', 'month'], keeper: ['arrivals', 'stock', 'week'], guest: ['myPlans', 'price', 'stock'] };
// 2026-09-18 马超：「AI 不要只盯着小程序」——欢迎页原来三张卡全是查数，
// 用户看到的就是个查询工具，想不到还能让它写材料、讲行情。加两条「动笔」「问行情」的，
// 这两条不走程序直出，点了就是把问题填进去问模型（ask 字段，前端据此发普通提问）。
// 2026-09-18：行情、期货这类**能力保留**（用户自己打字问照样答），但**欢迎页不摆行情类快捷问题**——
// 微信对金融信息服务有类目与资质要求，审核员一进来就看到「最近行情怎么看」容易被判成提供行情分析服务。
// 过审之后再加回来是几分钟的事，驳回一次却要重新排队。
const WRITE_REPORT = { key: 'ask_report', label: '帮我写段汇报', sub: '把这周的经营情况写成一段话', ask: '帮我把本周经营情况写成一段汇报，150 字左右' };
const EXCEL = { key: 'ask_excel', label: 'Excel 怎么弄', sub: '公式、表格、筛选', ask: 'Excel 里怎么把两列合成一列？' };
const WELCOME_ASK = {
  boss: [WRITE_REPORT],
  admin: [WRITE_REPORT],
  sales: [{ key: 'ask_notice', label: '帮我写条发货通知', sub: '发给客户的那种', ask: '帮我写一条发给客户的发货通知，留出车号和吨数的位置' }],
  purchase: [EXCEL],
  keeper: [{ key: 'ask_rule', label: '这条规矩怎么来的', sub: '出库单、盖章件的规矩', ask: '出库为什么必须先有库房盖章出库单？这条规矩是怎么定的' }, EXCEL],
  guest: [{ key: 'ask_spec', label: '规格怎么选', sub: '螺纹、盘螺有什么区别', ask: '螺纹钢和盘螺有什么区别？各用在什么地方' }]
};
function welcomeFor(role, q) {
  const pick = (WELCOME_PICK[role] || []).map(k => q.find(x => x.key === k)).filter(Boolean);
  const base = (pick.length ? pick : q).slice(0, 3);
  return base.concat(WELCOME_ASK[role] || []);
}
function envLazy(me) {
  const memo = {};
  const once = (k, f) => () => (memo[k] || (memo[k] = f()));
  // 库存/保本价需要公司完整进出库才能算准；涉及客户、销售、应收、利润的工具只用 ownOrders。
  // 两类数据源分开，不能为了隔离把入库单也裁掉，导致业务经理看到错误库存。
  return { orders: once('o', data.orders), ownOrders: once('oo', () => data.scopedOrders(me)),
    prices: once('p', data.prices), plans: once('pl', () => data.scopedPlans(me)), priceDocs: once('pd', () => data.all('prices', {})) };
}
async function actAssistant(me, e, ctx) {
  const env = envLazy(me);
  // 快捷问题：程序直出，不调模型
  if (e.quick && asst.QUICK[e.quick]) {
    const intent = asst.QUICK[e.quick];
    const def = asst.INTENTS[intent];
    // 走查 M26：这里拒的是**岗位没权限**，不是「我不会」。
    // 说成「我还不会」，用户会换着问法一直试，试到最后觉得这 AI 不行——今天的抱怨就有这一条的功劳。
    if (!def || def.roles.indexOf(me.role) < 0) return done({ intent: 'unsupported', refused: true, text: '这一项您的岗位看不了，可以试试下面这些。', quicks: quicksFor(me.role) });
    const out = await asst.answer(me, intent, e.quick === 'month' ? { period: 'month' } : {}, today(), env);
    ctx.intent = intent;
    return done(Object.assign({ intent, quicks: quicksFor(me.role) }, out));
  }
  // 围栏放低（2026-09-18 马超：「限制太多」「不要把围栏放那么高」）：问题长度 300 → 1000 字，
  // 粘一段通知、一段单据描述进来也能问
  const q = String(e.question || '').trim().slice(0, 1000);
  if (!q) return fail('请输入问题');
  // 多轮：前端带最近几轮，服务端只收 user/assistant 纯文字，截断
  // 多轮上下文：6 轮 × 300 字 → 10 轮 × 800 字，接得上前面聊的
  const history = (Array.isArray(e.history) ? e.history : []).slice(-10)
    .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .map(m => ({ role: m.role, content: m.content.slice(0, 800) }));
  const tools = asst.toolsFor(me.role);
  const allowed = tools.map(t => t.name);
  const outs = [];
  let draft = null;
  const runTool = async (name, args) => {
    // 服务端再校验一次：本岗位没有的工具一律拒，参数只取白名单字段
    if (allowed.indexOf(name) < 0) { outs.push({ tool: name, denied: true }); return { error: '没有权限' }; }
    const def = asst.TOOLS[name];
    const a = args && typeof args === 'object' ? args : {};
    if (name === 'getDaily') {
      const r = await actQDaily(me, {});
      const d = (r && r.ok && r.data) || null;
      outs.push({ tool: name, result: d });
      return d || { note: '今天的经营提示还没生成，一般每天早上 6 点出来' };
    }
    const safe = {};
    Object.keys(def.parameters.properties || {}).forEach(k => { if (a[k] !== undefined) safe[k] = a[k]; });
    // 2026-09-24 AI 开放 §七：规格简写、人话日期在入口统一归一（不在每个工具里各写一份，不靠模型）
    ['start', 'end', 'from', 'to', 'date'].forEach(k => { if (safe[k] !== undefined) { const d = asst.normDate(safe[k], today()); if (d) safe[k] = d; else delete safe[k]; } });
    if (safe.spec) {
      const rs = require('./specs.js').specAsk(String(safe.spec));
      if (rs.ask) { outs.push({ tool: name, result: { text: rs.ask }, args: safe }); return { text: rs.ask, table: [] }; }
      safe.spec = rs.spec || safe.spec;
    }
    if ((name === 'getBizSummary' || name === 'getMySales' || name === 'getMyProfit') && (safe.start || safe.end)) { safe.period = 'custom'; }
    const r = await asst.answer(me, def.intent, safe, today(), env);
    if (r.draft) draft = r.draft;
    outs.push({ tool: name, result: r, args: safe });
    return { text: r.text, table: r.table || [], draft: r.draft || undefined };
  };
  let res;
  try {
    // maxSteps 4 → 6：一次问题里要查两三样东西时别半路收尾；temperature 0.5：答得像人话，不那么干巴
    res = await llm.chatTools({ system: asst.agentSystem(me), history, user: q, tools, runTool, maxSteps: 6, temperature: 0.5 });
  } catch (err) {
    ctx.calls.push({ error: clip(err && err.message, 200) });
    const e2 = new Error('AIDOWN'); e2.cause = err; throw e2;
  }
  ctx.calls.push({ provider: res.provider, model: res.model, ms: res.ms, tokens: res.usage.total_tokens, prompt: clip(q, 1000), output: clip(res.text, 2000),
    tools: outs.map(o => o.tool) });
  ctx.intent = outs.map(o => o.tool).join(',') || 'chat';
  // 2026-09-23 待办 4.8（L2）审计：每次工具调用记下查的是谁的数据（参数原样，截短）——「谁查了谁」靠它
  ctx.toolArgs = outs.map(o => ({ tool: o.tool, denied: !!o.denied, args: o.args ? JSON.parse(JSON.stringify(o.args, (k, v) => (typeof v === 'string' ? v.slice(0, 60) : v))) : {} }));
  // 2026-09-24 AI 开放 §七-9：问句带完整车牌、模型没查趟次的，程序先查一次（先答数，链接照给）
  const plates = (String(q || '').toUpperCase().replace(/[\s·.．]/g, '').match(/[京津沪渝冀豫云辽黑湘皖鲁新苏浙赣鄂桂甘晋蒙陕吉闽贵粤青藏川宁琼][A-Z][A-Z0-9]{5,6}/g) || []).slice(0, 2);
  let tripText = '';
  if (plates.length && allowed.indexOf('getVehicleTrips') >= 0 && !outs.some(o => o.tool === 'getVehicleTrips')) {
    const tr = await runTool('getVehicleTrips', { truck: plates[0] });
    tripText = (tr && tr.text) || '';
  }
  // 核验只认工具结果、本轮问题和**用户**上一轮说过的话（history 里的助手句可以伪造，不认；用户句伪造了也只是让 AI 复述用户自己的话）
  const sources = outs.map(o => o.result).concat([q]);
  const userTexts = history.filter(m => m.role === 'user').map(m => m.content);
  // 调了工具：回答里的数必须在工具结果里。
  // 没调工具时分两种（2026-09-18 马超：「AI 功能不要太局限」）：
  //   · 问的是本公司的数（库存、我的计划、本月毛利、应收…）→ 不许凭空报数，照旧拦；
  //   · 问的是行情、常识、办公、日常 → 放行。以前一律拦，导致「螺纹现在大概 3300 元」这种正常回答
  //     被换成「这个问题需要查系统里的数据，请换个问法」，问什么都答不上来。
  const ASKS_OURS = /库存|在库|结存|我的|我们|名下|本周|本月|今天|今日|昨天|计划|提货|出库|入库|客户|应收|回款|开票|发票|额度|预付|毛利|利润|成本|到货|台账|流水|单号|这单|那单/;
  // 2026-09-24 AI 开放 §五：行情分流——问句讲外部行情的，行情那几句的数按外部行情处理（R5 靠提示词：只许区间、带「这是我的了解」），不当本公司数拦
  const MARKET = /行情|市场|太原|唐山|期货|铁矿|焦炭|焦煤|废钢/;
  const oursPart = t => (MARKET.test(String(q)) ? String(t).split(/(?<=[。！？\n])/).filter(x => !MARKET.test(x) || ASKS_OURS.test(x.replace(/这是我的了解|我的了解/g, ''))).join('') : String(t));
  const guest = me.role === 'guest';
  // 第三轮 ④：客户唯一许可的运算——两个工具回的涨跌额相加
  const chgs = guest ? outs.map(o => o.result && o.result.data && o.result.data.chg).filter(x => typeof x === 'number') : [];
  const check = t => (outs.length ? asst.unverifiedNumbers(oursPart(t), sources, [], { noArith: guest, q: q, sumOnly: chgs })
    : (ASKS_OURS.test(String(q)) && !MARKET.test(String(q)) ? asst.bizNumbersWithoutTools(t) : []));
  let bad = check(res.text);
  const last = outs.filter(o => o.result && o.result.table).pop();
  let text = asst.stripSelfName(res.text, q), verified = true;
  if (bad.length) {
    // 2026-09-24 AI 开放 §五「拦下以后」：不再整段换成不相干的程序结论——先让模型只用工具里的数重答一次；还不对，只把没核准的那几个数改成「—」
    ctx.unverified = bad;
    try {
      const res2 = await llm.chatTools({ system: asst.agentSystem(me), history, user: q + '\n（只用工具结果里的数，或由它们一步算出的和、差、百分比、均价；自己算的写出算式。）', tools, runTool, maxSteps: 4, temperature: 0.2 });
      ctx.calls.push({ provider: res2.provider, model: res2.model, ms: res2.ms, tokens: res2.usage.total_tokens, retry: true });
      const bad2 = check(res2.text);
      const has2 = /\d/.test(String(res2.text || ''));   // 重答里一个数都没有（「好的。」这种）不算答了，不拿它顶原话
      if (!bad2.length && has2) { text = asst.stripSelfName(res2.text, q); bad = []; }
      else if (bad2.length && has2) { text = asst.stripSelfName(res2.text, q); bad = bad2; }
    } catch (e3) { /* 重答失败：按原话处理 */ }
    if (bad.length) {
      verified = false;
      ctx.unverified = bad;
      // 审核 09-24：有程序结论的，模型句里带被拦数的整句删、只留程序结论（不打架）；没有的，全被拦的句删、部分被拦的改「—」
      const lastT = outs.filter(o => o.result && o.result.text).pop();
      const kept = asst.blankNumbers(text, bad, lastT ? lastT.result.text : '');
      text = lastT ? (lastT.result.text + (kept && kept.indexOf(lastT.result.text) < 0 ? '\n' + kept : '')) : kept;
      if (!text) text = '这个数我没核准，先不报。';
    }
  }
  if (tripText && text.indexOf(tripText) < 0) text = tripText + '\n' + text;
  // 2026-09-24 隔离复核 Q5（审核定）：客户岗服务端兜底——回答里 ≥1000 且紧跟「元 / 元/吨」的数，不在客户工具结果里的一律改「—」（防用户报个锚点价、再让 AI 加减拼出绝对价）
  // 第三轮 ②（审核定，放宽）：客户岗不管调没调工具——归一后所有 ≥100 的数，不在本轮客户工具结果里（或两个涨跌额之和）的一律改「—」，不看单位
  //（块、每吨、RMB、圆、千元、拆成两句都算）。年份（20xx 年 / 日期）、车牌单号里的数字不算
  if (guest) {
    const before = text;
    text = asst.guestScrub(text, outs.map(o => o.result || {}), [].concat.apply([], chgs.map((a, i) => chgs.filter((b, j) => i !== j).map(b => a + b))));   // 收口轮：逻辑挪进 assistant.guestScrub（可单测）
    if ((text.match(/—/g) || []).length > (before.match(/—/g) || []).length || text.length < before.length * 0.8) {   /* 真改了（出了「—」或删了句）才算，换写法不算 */ verified = false; ctx.unverified = (ctx.unverified || []).concat(['guest-abs']); }
  }
  ctx.refused = outs.some(o => o.denied);
  // 2026-09-23 待办 5.3：问的是某辆车（问句里有完整车牌），回答下面给「查看这辆车 ›」——AI 给东西不指路（§0.4），
  // 车辆页按提问人自己的范围取趟次，这里不多给任何数据
  const links = me.role === 'wenxi' ? [] : plates.map(p => ({ text: '查看这辆车 ' + p, url: '/pages/vehicle/index?truck=' + encodeURIComponent(p) }));
  return done({ intent: ctx.intent, text, table: last ? last.result.table : [], draft, needConfirm: !!draft, verified,
    steps: outs.map(o => ({ tool: o.tool, denied: !!o.denied })), quicks: quicksFor(me.role), links });
}

const HANDLERS = {
  // 2026-09-18：把「今天还剩几次」一并下发，前端只负责显示，不自己算（自己算会和服务端不一致）
  aiConfig: async (me) => { const c = await aiCfg(); const lim0 = limitOf(me, c);
    const used0 = me._openid ? await usedToday(me) : 0;
    const tok0 = me._openid ? await tokensToday(me) : 0;
    return done({ enabled: c.enabled, guestEnabled: c.guestEnabled, dailyLimit: c.dailyLimit,
    usedToday: used0, tokensToday: tok0,
    leftCalls: lim0 ? Math.max(0, lim0.calls - used0) : null,
    leftTokens: lim0 ? Math.max(0, lim0.tokens - tok0) : null,
    limits: me.role === 'admin' || me.role === 'boss' ? c.limits : undefined, myLimit: limitOf(me, c), on: c.enabled && (me.role !== 'guest' || c.guestEnabled) }); },
  // 自检：先用当前配置试；不通就把常见的通道名 × 模型名挨个试一遍，直接告诉运维哪个能用（2026-09-18 排障）
  ping: async (me, e, ctx) => {
    const tried = [];
    const cur = { provider: llm.TEXT.provider, model: llm.TEXT.model };
    const combos = [cur];
    ['cloudbase', 'hunyuan-exp'].forEach(pv =>
      [cur.model, 'hy3', 'deepseek-v4-flash'].forEach(md => {
        if (!combos.some(c => c.provider === pv && c.model === md)) combos.push({ provider: pv, model: md });
      }));
    for (const c of combos.slice(0, 14)) {
      try {
        const r = await llm.probe(c);
        if (r) return done({ text: r, model: c, tried, fixed: c.provider !== cur.provider || c.model !== cur.model });
      } catch (err) {
        tried.push(c.provider + '/' + c.model + '：' + clip((err && (err.message || err.errMsg || err.code)) || err, 60));
      }
    }
    return fail('都没通：' + tried.slice(0, 6).join('；'), { tried });
  },
  setAiConfig: actSetAiConfig, runDaily: async () => done(await dailyJob(true)), aiStats: actAiStats, aiAudit: actAiAudit,
  plateCheck: actPlateCheck, qChecks: actQChecks,
  docShadow: actDocShadow, qDoc: actQDoc, docConfirm: actDocConfirm,
  sheetKind: actSheetKind, specNorm: actSpecNorm,
  approveRisk: actApproveRisk, qRisk: actQRisk, qDaily: actQDaily,
  assistant: actAssistant, quickList: async (me) => { const q = quicksFor(me.role); return done({ quicks: q, welcome: welcomeFor(me.role, q), greeting: asst.greetingParts(me.role) }); }
};

exports.main = async (event) => {
  const e = event || {};
  // 定时触发器调用没有 OPENID；小程序端带 Type:'Timer' 冒充的，照常走认人（会因未知操作被拒）
  if (e.Type === 'Timer' && !cloud.getWXContext().OPENID) {
    try { return done(await dailyJob(false)); } catch (err) { console.error('[ai] daily', err); return fail('每日批量失败'); }
  }
  const action = String(e.action || '');
  // 只认表里自己的键：action 传 __proto__ / constructor 时别摸到对象原型上去
  const roles = Object.prototype.hasOwnProperty.call(ALLOW, action) && Object.prototype.hasOwnProperty.call(HANDLERS, action) ? ALLOW[action] : null;
  if (!roles) return fail('未知操作 ' + action);
  const t0 = Date.now();
  const ctx = { calls: [] };
  let me = null;
  try {
    me = await findActive(cloud.getWXContext().OPENID);
    if (!me) return fail('账号未启用');
    if (roles.indexOf(me.role) < 0) return fail('无权进行此操作');
    // 2026-09-23 待办 1.4：客户按公司看（同 api loadCoIds：同 companyKey 的在职 + 已移除客户账号）
    if (me.role === 'guest' && me.companyKey) {
      const co = await db().collection('users').where({ role: 'guest', companyKey: me.companyKey }).limit(200).get().catch(() => ({ data: [] }));
      const ids = [me._openid, me.uid, me.oldOpenid].filter(Boolean).map(String);
      (co.data || []).filter(u => u.status === 'active' || u.status === 'removed')
        .forEach(u => [u._openid, u.uid, u.oldOpenid].filter(Boolean).map(String).forEach(x => { if (ids.indexOf(x) < 0) ids.push(x); }));
      me._coIds = ids;
      me._coKey = String(me.companyKey);   // 2026-09-23 I8：单据按 companyKey 认
    }
    const cfg = await aiCfg();
    if (['aiConfig', 'setAiConfig', 'aiStats'].indexOf(action) < 0 && !cfg.enabled) return fail('AI 功能管理员已关闭，需要请联系管理员', { off: true });
    if (me.role === 'guest' && ['qDaily', 'approveRisk', 'aiConfig', 'assistant', 'quickList'].indexOf(action) < 0) return fail('这个功能客户账号用不了', { off: true });
    if (me.role === 'guest' && ['assistant', 'quickList', 'qDaily'].indexOf(action) >= 0 && !cfg.guestEnabled) return fail('问 AI 暂时没对客户开放，需要什么可以直接问业务经理', { off: true });
    // 2026-09-24 隔离审查（审核定 3）：E8 客户读开关也管 AI——switches.guestRead { open:false } 或读不到（除集合不存在外的错）时，客户的问答一律挡
    if (me.role === 'guest' && ['assistant', 'quickList', 'qDaily'].indexOf(action) >= 0) {
      let closed = false;
      try { const sr = await db().collection('switches').where({ _id: 'guestRead' }).limit(1).get(); const sw = ((sr && sr.data) || [])[0] || {}; closed = sw.open === false; }
      catch (err) { if (!(err && Number(err.errCode) === -502005)) { console.error('[E8] AI 读客户开关失败，按关处理', err && err.errCode); closed = true; } }
      if (closed) return fail('系统维护中，稍后再试', { off: true });
    }
    // 限额：先占一条留痕再数（并发请求各自先占位，数出来超了就不跑），避免同时发 10 个全部放行
    let slot = '';
    // 快捷问题程序直出、不调模型，不占额度
    const lim = NO_QUOTA.indexOf(action) < 0 && !(action === 'assistant' && e.quick && asst.QUICK[e.quick]) ? limitOf(me, cfg) : null;
    if (lim) {
      slot = await reserveSlot(me, action);
      // 先看全局熔断：所有人加起来超了，谁也不再调模型（运维除外，他要能进来排查）
      const allTok = await tokensTodayAll();
      // 用到八成先记一条提醒（运维在「AI 使用统计」里看得到），别等停了才发现
      if (allTok >= cfg.dayTokenCap * CAP_WARN_AT && allTok < cfg.dayTokenCap) {
        try {
          const wid = 'capwarn_' + today();
          const had = await aiColl(C.logs).where({ warnKey: wid }).count().catch(() => ({ total: 1 }));
          if (!had.total) await aiColl(C.logs).add({ data: { action: 'capWarn', warnKey: wid, day: today(), at: db().serverDate(),
            ok: true, note: '全公司今日 token 已用 ' + Math.round(allTok / cfg.dayTokenCap * 100) + '%（' + allTok + '/' + cfg.dayTokenCap + '）' } });
        } catch (e) { /* 提醒失败不能挡正常提问 */ }
      }
      if (allTok >= cfg.dayTokenCap && me.role !== 'admin') {
        await finishLog(slot, me, action, { ok: false, err: '全局熔断', limited: true, ms: Date.now() - t0 });
        return fail('今天全公司的 AI 用量到上限了（不是系统故障）。明天 0 点自动恢复；下面几个常用问题不占用量，仍然可以点。急用请联系运维调额度。',
          { limit: true, global: true, resetAt: '次日 0 点' });
      }
      const over = (await usedToday(me)) > lim.calls || (await tokensToday(me)) >= lim.tokens;
      if (over) {
        // 走查 J17 / 马超 2026-09-18：说清是「额度用完」不是「我不会」，分清次数还是 token，
        // 写明什么时候恢复，并给出路（凡是提示有问题的文案，必须说清该谁做、做什么）
        const byCalls = (await usedToday(me)) > lim.calls;
        const who = me.role === 'guest' ? '也可以直接在计划页提交提货申请，或联系业务经理。' : '着急的话联系运维调额度。';
        const msg = (byCalls ? '今天问 AI 的次数用完了（每天 ' + lim.calls + ' 次），明天可以接着问；着急请联系管理员。' : '今天问 AI 的用量用完了（问得比较长的会多占用量），明天可以接着问；着急请联系管理员。')
          + '明天 0 点自动恢复。下面几个常用问题仍然可以点。' + who;
        await finishLog(slot, me, action, { ok: false, err: '超过每日限额', limited: true, byCalls: byCalls, ms: Date.now() - t0 });
        return fail(msg, { limit: true, byCalls: byCalls, resetAt: '次日 0 点' });
      }
    }
    ctx.slot = slot;
    const r = await HANDLERS[action](me, e, ctx);
    if (NO_QUOTA.indexOf(action) < 0 || action === 'plateCheck' || ctx.calls.length) {
      const last = ctx.calls.filter(c => c.model).pop() || {};
      await finishLog(slot, me, action, { ok: !!(r && r.ok), ms: Date.now() - t0, tokens: ctx.calls.reduce((s, c) => s + (c.tokens || 0), 0),
        provider: last.provider || '', model: last.model || '', calls: ctx.calls, err: r && !r.ok ? r.msg : '', fallback: ctx.calls.some(c => c.error),
        intent: ctx.intent || '', refused: !!ctx.refused, quick: e.quick || '', unverified: ctx.unverified || [],
        dataScope: aiScopeOf(me), toolArgs: ctx.toolArgs || [] });   // 2026-09-23 待办 4.8：范围写全（名下 / 公司 / 单位）＋工具参数
    }
    return r;
  } catch (err) {
    const down = err && err.message === 'AIDOWN';
    console.error('[ai]', action, down ? (err.cause && err.cause.message) : err);
    if (me) await finishLog(ctx.slot, me, action, { ok: false, fallback: true, ms: Date.now() - t0, calls: ctx.calls, err: clip(down ? (err.cause && err.cause.message) : (err && err.message), 200) });
    // 运维排障：把底层原因带给运维（别的岗位只看统一话术）
    const detail = me && me.role === 'admin' ? clip(down ? (err.cause && (err.cause.message || err.cause.errMsg || err.cause.code)) : (err && err.message), 300) : undefined;
    return fail('AI 这会儿连不上，您照常用小程序就行，过会儿再问', { fallback: true, detail: detail });
  }
};

exports._t = { ALLOW, AI_COLLS, NO_QUOTA, legacyToNew, diffFields, docKey, dailyJob, fundForecast, flowSum };
