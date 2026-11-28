// AI 贸易 · J05 有变化才提醒：本人设「某规格在库低于 N 吨」，只在「从不低于 → 低于」的那一刻提醒一次（站内通知卡）。
// 不含回款／欠款类（本提醒只看山晋自营账，先款后货；集采、本部的应收不提醒）；每人每天最多 3 条（与站外通知同一个上限）；22:00～07:00 不提醒（顺延到次日 07:00 后仍低于才发）；
// 只给能看库存的岗位（公司领导、库管、采购、运维），分公司领导不开；规则与通知都按本人隔开，令牌＋版本号防串改。
'use strict';
const store = require('./store');
const token = require('./token');
const ids = require('./ids');
const notify = require('./notify');
const recipients = require('./recipients');
const { Rej, rejected } = require('./errors');
const { bjDay } = require('./runtime/bjday.js');

const ROLES = ['boss', 'keeper', 'purchase', 'admin'];
const MAX_RULES = 10;
const AGED_DAYS = 60;   // J05 定稿「超过 60 天时」；开关只存本人的选择，推送走各自已有的计数口径（每天 3 条、22～7 点不推）
const APW_HOURS = 24;   // 与 api/aiwatch.js APW_HOURS 同值（d3605 两处同值守卫）
const wid = uid => 'WATCH_' + uid;
const okUser = u => !!u && u.status === 'active' && u.loggedOut !== true && ROLES.indexOf(recipients.roleOf(u)) >= 0 && !recipients.unitBoss(u) && !recipients.selfBookOff(u);   // 问452 第7条：两单位（非运维、非库管）不盯自营库存
const okActor = a => !!a && ROLES.indexOf(a.role) >= 0 && !(a.role === 'boss' && typeof a.scopeKey === 'string' && a.scopeKey.indexOf('unit:') === 0) && !recipients.selfBookOff({ role: a.role, orgUnit: a.orgUnit });
const tonOk = n => typeof n === 'number' && isFinite(n) && n >= 0.1 && n <= 100000 && Math.round(n * 1000) === n * 1000;

// 现有库存（吨）：specKey → { name, tons }；来源是系统算的在库（物理减占用），读不全就回 null，不拿 0 顶替
async function defaultStock(cfg) {
  const source = require('./source');
  const f = await source.readFacts({ scopeKey: 'role:boss', requiredSources: ['orders', 'plans', 'prices'], optionalSources: ['users', 'millstock'] }, { maxRows: (cfg && cfg.sourceMaxRows) || 20000 });
  if (!f || !f.complete || !Array.isArray(f.stock)) return null;   // readFacts 返回的是平铺对象，stock 在顶层（2026-10-16 H09：原读 f.facts.stock，恒为空）
  const m = {};
  f.stock.forEach(s => { m[s.specKey] = { name: s.displaySpec, tons: s.availableMilli / 1000 }; });
  return m;
}
const clean = r => ({ specKey: r.specKey, name: r.name, belowTon: r.belowTon });
// 问088补 L330：盯库存规则默认 48 小时自动结束（setAt＋48h），到期前前端出「续盯」。旧规则没有 setAt，按所在文档最近一次保存算；都没有就不设时限
const WATCH_HOURS = 48;
const setAtOf = (r, doc) => { const n = Number(r && r.setAt) || Date.parse(doc && doc.updatedAt) || 0; return n > 0 ? n : 0; };
const lifeOf = (r, doc, now) => { const at = setAtOf(r, doc); if (!at) return {}; const exp = at + WATCH_HOURS * 3600000; return { expireAt: exp, ended: exp <= now }; };

// 问088 L320：站外通知本小时到上限后，站内只提示一次（事实通知，不外发）。只读：本小时有人被每小时上限拦住（outbox 的 capNoticeHour 标记）
//   且本人本小时还没点「知道了」才给；已发条数取本小时 sentHour 的行数，上限数值走 cfg.notify.hourCap（缺省 60，见 hourcap.js）。过了这个整点自然不再出
async function hourCapOf(actor, cfg, now) {
  const HC = require('./hourcap.js'), hk = HC.hourKey(now);
  const O = store.trade('ai_trade_outbox');
  const mark = (await O.where({ kind: 'notify', capNoticeHour: hk }).limit(1).get()).data || [];
  if (!mark.length) return null;
  const ack = await store.getDoc(store.trade('ai_trade_config'), capAckId(actor.userId));
  if (ack && ack.hour === hk) return null;
  const sent = ((await O.where({ kind: 'notify', sentHour: hk }).limit(100).get()).data || []).length;
  return { hour: hk, sent: sent, cap: HC.capOf(cfg), at: mark[0].updatedAt || null };
}
const capAckId = uid => 'CAPACK_' + uid;

async function list(actor, ev, deps) {
  if (!okActor(actor)) return rejected('ROLE_NOT_ALLOWED', '当前身份不能设置');
  const d = await store.getDoc(store.trade('ai_trade_config'), wid(actor.userId));
  const rev = d ? d.rev : 0;
  const rows = ((await store.trade('ai_trade_watchnotes').where({ userId: actor.userId }).limit(100).get()).data || [])
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)).slice(0, 20);
  let specs = [];
  try { const st = await ((deps && deps.stockOf) || defaultStock)(null); specs = st ? Object.keys(st).sort().map(k => ({ specKey: k, name: st[k].name })) : []; } catch (e) { specs = []; }
  let tk = null;
  try { tk = token.issue(actor, { action: 'tradeWatchSave', targetKind: 'watch', targetId: wid(actor.userId), rev: rev, caseRev: null, version: 0, generation: rev }); } catch (e) { tk = null; }
  let hourCap = null;
  try { hourCap = await hourCapOf(actor, (deps && deps.cfg) || null, (deps && deps.now) || Date.now()); } catch (e) { hourCap = null; }   // 读不到就不出，不影响规则与提醒
  let apwHours = APW_HOURS;   // 与 api/index.js 待批提醒同口径：aiconfig/CONFIG.remind.apwHours 整数 1～168 才用，读失败或不合法回落 24
  try { const cd = await store.biz.findOne('aiconfig', { _id: 'CONFIG' }), v = Number(cd && cd.remind ? cd.remind.apwHours : undefined); if (Number.isInteger(v) && v >= 1 && v <= 168) apwHours = v; } catch (e) { apwHours = APW_HOURS; }   // 读不到就用默认，不影响规则与提醒
  return { ok: true, completion: 'done', data: { rev: rev, pendingOn: !d || d.pendingOn !== false, agedOn: !d || d.agedOn !== false, agedDays: AGED_DAYS, apwHours: apwHours, rules: ((d && d.rules) || []).map(r => Object.assign(clean(r), lifeOf(r, d, (deps && deps.now) || Date.now()))), specs: specs, token: tk, hourCap: hourCap,
    notes: rows.map(n => ({ id: n._id, specKey: n.specKey, name: n.name, tons: n.tons, belowTon: n.belowTon, at: n.createdAt, read: !!n.readAt })) } };
}

async function save(actor, ev, deps0) {
  ev = ev || {};
  if (!okActor(actor)) return rejected('ROLE_NOT_ALLOWED', '当前身份不能设置');
  if (!Array.isArray(ev.rules) || ev.rules.length > MAX_RULES || !Number.isInteger(ev.expectedRev) || ev.expectedRev < 0) return rejected('BAD_REQUEST', '参数不完整');
  if ((ev.pendingOn !== undefined && typeof ev.pendingOn !== 'boolean') || (ev.agedOn !== undefined && typeof ev.agedOn !== 'boolean')) return rejected('BAD_REQUEST', '参数不完整');
  const seen = {};
  for (const r of ev.rules) {
    if (!r || typeof r.specKey !== 'string' || !r.specKey || r.specKey.length > 80 || typeof r.name !== 'string' || r.name.length > 80 || !tonOk(r.belowTon) || seen[r.specKey]) return rejected('BAD_REQUEST', '参数不完整');
    seen[r.specKey] = 1;
  }
  const rules = ev.rules.map(clean);
  const pid = wid(actor.userId);
  return store.runWrite(actor, 'tradeWatchSave', ev, {
    payload: { rules: rules, pendingOn: ev.pendingOn, agedOn: ev.agedOn },
    verify: async () => {
      const c = token.verify(actor, ev.actionToken, 'tradeWatchSave');
      if (c.targetKind !== 'watch' || c.targetId !== pid) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
      if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
      return c;
    },
    body: async (t, cl) => {
      const C = t.trade('ai_trade_config');
      const cur = await store.getDoc(C, pid);
      const rev = cur ? cur.rev : 0;
      if (ev.expectedRev !== rev || cl.rev !== rev) throw new Rej('REV_CONFLICT', '设置已变化，请刷新');
      // 阈值没动的规格保留「上次是否低于」；新加或改了阈值的从头观察（第一次只记状态、不提醒）
      const old = (cur && cur.rules) || [], st0 = (cur && cur.state) || {}, state = {};
      rules.forEach(r => { const o = old.find(x => x.specKey === r.specKey); if (o && o.belowTon === r.belowTon && st0[r.specKey]) state[r.specKey] = st0[r.specKey]; });
      const nowMs = (deps0 && deps0.now) || Date.now();
      const kept = rules.map(r => { const o = old.find(x => x.specKey === r.specKey); return Object.assign({}, r, { setAt: o && o.belowTon === r.belowTon ? (setAtOf(o, cur) || nowMs) : nowMs }); });   // 问088补 L330：没动的规则保留起算时间，新加或改了阈值的从现在起算
      const pendingOn = typeof ev.pendingOn === 'boolean' ? ev.pendingOn : !cur || cur.pendingOn !== false, agedOn = typeof ev.agedOn === 'boolean' ? ev.agedOn : !cur || cur.agedOn !== false;
      await C.doc(pid).set({ data: { docKind: 'watch', userId: actor.userId, openid: actor.currentOpenid || '', pendingOn: pendingOn, agedOn: agedOn, rules: kept, state: state, rev: rev + 1, updatedAt: store.iso() } });
      return { data: { rev: rev + 1, rules: rules, pendingOn: pendingOn, agedOn: agedOn }, audit: { objectRef: pid, beforeRev: rev, afterRev: rev + 1 } };
    }
  });
}

// 问088补 L330 续盯：把本人某条规则的有效期从现在起再算 48 小时（已到期的也能续回来，状态重新观察）。令牌沿用列表给的那一张（同一人、同一份规则文档），版本号 +1 防重放
async function renew(actor, ev, deps0) {
  ev = ev || {};
  if (!okActor(actor)) return rejected('ROLE_NOT_ALLOWED', '当前身份不能设置');
  if (typeof ev.specKey !== 'string' || !ev.specKey || ev.specKey.length > 80 || !Number.isInteger(ev.expectedRev) || ev.expectedRev < 0) return rejected('BAD_REQUEST', '参数不完整');
  const pid = wid(actor.userId);
  return store.runWrite(actor, 'tradeWatchRenew', ev, {
    payload: { specKey: ev.specKey },
    verify: async () => {
      const c = token.verify(actor, ev.actionToken, 'tradeWatchSave');
      if (c.targetKind !== 'watch' || c.targetId !== pid) throw new Rej('TOKEN_INVALID', '操作已失效，请刷新后再试');
      if (token.bizKeyOf(c) !== ev.bizKey) throw new Rej('BIZKEY_MISMATCH', '请求与操作不符');
      return c;
    },
    body: async (t, cl) => {
      const C = t.trade('ai_trade_config');
      const cur = await store.getDoc(C, pid);
      const rev = cur ? cur.rev : 0;
      if (ev.expectedRev !== rev || cl.rev !== rev) throw new Rej('REV_CONFLICT', '设置已变化，请刷新');
      const rules = ((cur && cur.rules) || []).map(r => Object.assign({}, r));
      const hit = rules.find(r => r.specKey === ev.specKey);
      if (!hit) throw new Rej('NOT_FOUND', '没有这条盯库存规则');
      const nowMs = (deps0 && deps0.now) || Date.now();
      hit.setAt = nowMs;
      const state = Object.assign({}, cur.state || {}); delete state[ev.specKey];   // 到期期间的变化不补发：从现在起重新观察，第一次只记状态
      await C.doc(pid).set({ data: Object.assign({}, cur, { rules: rules, state: state, rev: rev + 1, updatedAt: store.iso() }) });
      const life = lifeOf(hit, cur, nowMs);
      return { data: { rev: rev + 1, specKey: ev.specKey, expireAt: life.expireAt, ended: life.ended }, audit: { objectRef: pid, beforeRev: rev, afterRev: rev + 1 } };
    }
  });
}

async function read(actor, ev, deps) {
  if (okActor(actor) && ev && typeof ev.capHour === 'string') {   // 问088 L320：本人点「知道了」，本小时不再出；只记本人的、只记当前这个整点
    const hk = require('./hourcap.js').hourKey((deps && deps.now) || Date.now());
    if (ev.capHour !== hk) return rejected('BAD_REQUEST', '参数不完整');
    await store.trade('ai_trade_config').doc(capAckId(actor.userId)).set({ data: { docKind: 'capack', userId: actor.userId, hour: hk, updatedAt: store.iso() } });
    return { ok: true, completion: 'done', data: { hour: hk, read: true } };
  }
  if (!okActor(actor) || !ev || typeof ev.noteId !== 'string') return rejected('BAD_REQUEST', '参数不完整');
  const N = store.trade('ai_trade_watchnotes');
  const n = await store.getDoc(N, ev.noteId);
  if (!n || n.userId !== actor.userId) return rejected('NOT_FOUND', '没有这条提醒');   // 别人的、不存在的同一回答
  if (!n.readAt) await N.doc(n._id).update({ data: { readAt: store.iso() } });
  return { ok: true, completion: 'done', data: { id: n._id, read: true } };
}

// 扫描：每个有规则的人逐条比对；只在「上次不低于、这次低于」时发一条。免打扰／日上限挡住的不改状态，放开后仍低于再发。
async function scan(cfg, deps) {
  deps = deps || {};
  const now = deps.now || Date.now();
  const W = store.trade('ai_trade_config'), N = store.trade('ai_trade_watchnotes');
  const dr = await store.readAllPages(W, { docKind: 'watch' }, 50);   // 翻页读完全部规则文档，不只前 100
  const docs = dr.rows.filter(d => d && Array.isArray(d.rules) && d.rules.length);
  const out = { users: docs.length, fired: 0, blocked: 0 };
  if (dr.more) out.more = true;
  if (!docs.length) return out;
  const stock = await (deps.stockOf || defaultStock)(cfg);
  if (!stock) { out.skipped = 'STOCK_NOT_READY'; return out; }
  const userOf = async uid => deps.users ? deps.users.find(x => x && x._id === uid) : await store.biz.findOne('users', { _id: uid });   // 按规则文档的人逐个取，不再只读前 100 个用户
  const q = notify.quietOf(cfg), cap = notify.capOf(cfg), day = bjDay(now), since = store.dayStartIso(day), _ = store.db.command;
  for (const d of docs) {
    const u = await userOf(d.userId);
    if (!okUser(u)) continue;
    const state = Object.assign({}, d.state || {});
    let used = null, changed = false;
    for (const r of d.rules) {
      if (lifeOf(r, d, now).ended) continue;   // 问088补 L330：到期自动结束，不再提醒，也不改状态（续盯后从头观察）
      const s = stock[r.specKey];
      if (!s || typeof s.tons !== 'number') continue;
      const below = s.tons < r.belowTon, prev = state[r.specKey];
      if (!prev || prev.below === below) { if (!prev) { state[r.specKey] = { below: below, seq: 0 }; changed = true; } continue; }
      if (!below) { state[r.specKey] = { below: false, seq: prev.seq }; changed = true; continue; }
      if (notify.inQuiet(q, now)) { out.blocked++; continue; }
      if (used === null) {
        // 当天已发条数：站内通知卡＋站外通知（与 notify.processOne 同口径：outbox 里 sentDay 为今天、kind 为 notify 的行，状态不论 accepted／unknown 等）；只读今天，翻页读完
        const todayN = (await store.readAllPages(N, { userId: d.userId, createdAt: _.gte(since) }, 20)).rows.filter(n => bjDay(Date.parse(n.createdAt)) === day).length;
        const sent = (await store.readAllPages(store.trade('ai_trade_outbox'), { userId: d.userId, kind: 'notify', sentDay: day }, 20)).rows.length;
        used = todayN + sent;
      }
      if (used >= cap) { out.blocked++; continue; }
      const seq = prev.seq + 1, id = ids.sha('watchnote', d.userId, r.specKey, seq);
      const tons = Math.round(s.tons * 10) / 10;
      try { await N.add({ data: { _id: id, userId: d.userId, specKey: r.specKey, name: r.name, tons: tons, belowTon: r.belowTon, day: day, createdAt: new Date(now).toISOString(), readAt: null } }); }
      catch (e) { if (Number(e && e.errCode) !== -502001) throw e; }
      used++; out.fired++;
      state[r.specKey] = { below: true, seq: seq }; changed = true;
    }
    if (changed) await W.doc(d._id).update({ data: { state: state } });
  }
  return out;
}
module.exports = { list: list, save: save, renew: renew, read: read, scan: scan, ROLES: ROLES, WATCH_HOURS: WATCH_HOURS };
