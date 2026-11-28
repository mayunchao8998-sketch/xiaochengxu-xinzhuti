// 2026-10-19 问088 L179／L182／L188／L189／L190／L191／L192／L194／L195／L196：记忆升级（独立模块，index.js 只接几行）
// 总原则：aiconfig/CONFIG.memGate 不存在＝旧行为（不过本模块，逐字节一致）；存在后：岗位闸为真且本人总开关开（默认关）才读写记忆。
// 记忆只收用户亲口（src:'user'），AI 只能提议，用户点「保存」才写；设置行 kind:'cfg' 与记忆行 kind:'mem' 分开，旧查询不受影响。
const MEM = require('./memory.js');
const GATE_ROLES = { sales: 'sales', purchase: 'purchase', keeper: 'keeper', boss: 'boss', admin: 'boss' };
const TOPICS = ['偏好', '客户', '提醒'];
const KEEP_DAYS = [30, 60, 90];
const DAY = 86400000, SOON_DAYS = 7, PROP_DAY_MAX = 3;
const bj = t => new Date(Number(t) + 8 * 3600000);
const mmdd = t => { const d = bj(t); return String(d.getUTCMonth() + 1).padStart(2, '0') + '-' + String(d.getUTCDate()).padStart(2, '0'); };
const ymd = t => bj(t).toISOString().slice(0, 10);
function topicOf(r) {
  if (r && TOPICS.indexOf(r.topic) >= 0) return r.topic;
  const s = String((r && r.text) || '');
  if ((r && r.tag === 'watch') || /提醒|低于|高于|通知我|到价/.test(s)) return '提醒';
  if (/客户|提货|自提|送货|钢构|公司|寄存/.test(s)) return '客户';
  return '偏好';
}
const zoneOf = r => (r && r.zone === 'unit' ? 'unit' : 'main');
// 本次问句属于哪个分区：前端带 zone:'unit' 或问句提到寄存
const zoneOfAsk = (e, q) => ((e && e.zone === 'unit') || /寄存/.test(String(q || ''))) ? 'unit' : 'main';
function setOf(row) {
  const o = row || {};
  return { on: o.on === true, paused: o.paused === true, keepDays: KEEP_DAYS.indexOf(o.keepDays) >= 0 ? o.keepDays : 60, unitOn: o.unitOn !== false,
    propDay: String(o.propDay || ''), propN: Number(o.propN) || 0 };
}
async function setGet(coll, me) {
  try { const r = await coll('ai_memory').doc('cfg-' + me._id).get(); return setOf(r && r.data); }
  catch (err) { return setOf(null); }
}
// 是否放行：legacy＝memGate 没设（旧行为）；否则看岗位闸和本人开关
function gateOf(memGate, me, st) {
  if (!memGate || typeof memGate !== 'object') return { legacy: true, on: true };
  const k = GATE_ROLES[me && me.role];
  const roleOk = !!k && memGate[k] === true;
  return { legacy: false, on: roleOk && st.on === true && st.paused !== true, roleOk, off: !roleOk || st.on !== true, paused: st.paused === true };
}
// 过期（以最近使用／更新／创建里最晚的算起）
const lastAt = r => Number(r.lastUsedAt || r.updatedAt || r.createdAt || r.ts) || 0;
const expired = (r, days, now) => now - lastAt(r) > days * DAY;
const soon = (r, days, now) => !expired(r, days, now) && now - lastAt(r) > (days - SOON_DAYS) * DAY;
// 写一条（亲口）：去重、满 MAX_KEEP 删最旧；区分分区
async function put(coll, me, text, o) {
  if (!me || me.demo === true) throw new Error('DEMO_NO_MEM');   // 问1332：演示号不写记忆
  const c = coll('ai_memory');
  const rows = ((await c.where({ kind: 'mem', userId: me._id }).orderBy('createdAt', 'asc').limit(100).get()).data) || [];
  const zone = o && o.zone === 'unit' ? 'unit' : 'main';
  if (rows.some(r => String(r.text || '') === text && zoneOf(r) === zone)) return { dup: true };
  const last = rows.length ? Number(new Date(rows[rows.length - 1].createdAt).getTime()) || 0 : 0;
  const now = Math.max(Date.now(), last + 1);
  const topic = TOPICS.indexOf(o && o.topic) >= 0 ? o.topic : topicOf({ text });
  await c.add({ data: { kind: 'mem', userId: me._id, tag: 'dflt', text, src: 'user', zone, topic, ts: now, createdAt: now, updatedAt: now, lastUsedAt: now, lu: require('./data.js').ledgerUnit(me) } });   // 问452 第7条：同 memory.js 问200 漏G，记下时所在的账
  let over = rows.length + 1 - MEM.MAX_KEEP;
  for (let i = 0; i < rows.length && over > 0; i++, over--) await c.where({ _id: rows[i]._id, kind: 'mem', userId: me._id }).remove();
  return { dup: false };
}
// 改一条（本人、同一行）
async function edit(coll, me, id, text) {
  if (!require('./memkey.js').keyOk(id)) return false;   // 问088 L168：键白名单
  const c = coll('ai_memory');
  const r = await c.where({ _id: id, kind: 'mem', userId: me._id }).limit(1).get();
  const row = ((r && r.data) || [])[0];
  if (!row) return false;
  await c.where({ _id: id, kind: 'mem', userId: me._id }).update({ data: { text, updatedAt: Date.now() } });
  return true;
}
// 「忘掉 X」：本人同区条目里二字词重合率 ≥0.5 的删掉
const FORGET_RE = /^[\s，,、]*(?:请|麻烦)?(?:你)?(?:帮我)?(?:忘掉|忘记|别记着?|不要记着?)[\s：:，,、]*([\s\S]+)$/;
const bg = s => { const t = String(s || '').replace(/[^一-龥A-Za-z0-9]/g, ''); const o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
function forgetTarget(q) {
  const m = FORGET_RE.exec(String(q || '').trim());
  if (!m) return '';
  return String(m[1] || '').split(/[。！!？?\n\r]/)[0].trim();
}
async function forget(coll, me, target, zone) {
  if (!me || me.demo === true) throw new Error('DEMO_NO_MEM');   // 问1332：演示号不删记忆
  const c = coll('ai_memory');
  const rows = ((await c.where({ kind: 'mem', userId: me._id }).orderBy('createdAt', 'desc').limit(100).get()).data) || [];
  const tb = bg(target);
  let n = 0;
  if (!tb.size) return 0;
  for (const r of rows) {
    if (zoneOf(r) !== zone) continue;
    let hit = 0; bg(r.text).forEach(x => tb.has(x) && hit++);
    if (hit / tb.size >= 0.5) { await c.where({ _id: r._id, kind: 'mem', userId: me._id }).remove(); n++; }
  }
  return n;
}
// L179：只对用户亲口说的习惯句出提议，文本只取自用户问句
const HABIT_RE = /(?:以后|每次|默认|今后|总是|一直|都要|都按)[^。！!？?\n]{2,}/;
function proposal(q) {
  const s = String(q || '');
  if (MEM.OTHER_RE.test(s) || MEM.sensitive(s)) return null;
  const m = HABIT_RE.exec(s);
  if (!m) return null;
  const text = require('./aimask.js').maskText(m[0].trim()).slice(0, MEM.TEXT_MAX);
  if (text.length < 4) return null;
  return { text, topic: topicOf({ text }) };
}
// L182：已确认事实（前端点选确认的规格、客户、提货日期），清洗后拼块，放在压缩之外
const FACT_KEYS = ['规格', '客户', '提货日期'];
function factsOf(f) {
  const o = {};
  if (!f || typeof f !== 'object') return o;
  FACT_KEYS.forEach(k => { const v = String(f[k] == null ? '' : f[k]).replace(/[【】\n\r]/g, ' ').trim().slice(0, 24); if (v) o[k] = v; });
  return o;
}
const factsBlock = f => { const o = factsOf(f), ks = Object.keys(o); return ks.length ? '【已确认】' + ks.map(k => k + '：' + o[k]).join('；') : ''; };
// L192：问句提到「上次／之前…」时，在本人历史会话里按二字词重合检索（排除当前会话，至少重合 2）
const CITE_RE = /上次|之前|以前|上回|那天|前几天|前阵子/;
async function cite(HIST, histColl, me, q, curSid) {
  if (!CITE_RE.test(String(q || ''))) return null;
  const list = await HIST.list(histColl, me);
  const qb = bg(q);
  let best = null;
  for (const x of list) {
    if (x.sid === curSid) continue;
    let n = 0; bg(String(x.title || '') + String(x.concl || '')).forEach(w => qb.has(w) && n++);
    if (n >= 2 && (!best || n > best.n)) best = { n, x };
  }
  if (!best) return null;
  const day = best.x.g === 'old' ? String(best.x.t || '') : mmdd(Date.now() - (best.x.g === 'yest' ? DAY : 0));
  const clean = s => String(s || '').replace(/[【】]/g, '').slice(0, 60);
  return { sid: best.x.sid, day, block: '【过往对话】' + day + '：问「' + clean(best.x.title) + '」，答「' + clean(best.x.concl) + '」' };
}
// 新模式的记忆块：只读本人、同分区、未过期；注入后把最近使用日期记上（一天只写一次）
async function block(coll, me, q, zone, st, now) {
  let rows = [];
  try { rows = ((await coll('ai_memory').where({ kind: 'mem', userId: me._id }).orderBy('createdAt', 'desc').limit(MEM.MAX_KEEP).get()).data) || []; } catch (err) { return ''; }
  const lu = require('./data.js').ledgerUnit(me);   // 问452 第7条：换了单位（账变了）旧记忆不注入，同 memory.blockFor
  rows = rows.filter(r => zoneOf(r) === zone && !expired(r, st.keepDays, now));
  if (me.role !== 'admin') rows = rows.filter(r => String((r && r.lu) || '') === lu);   // 问454：运维三家全看，各本账下记的都注入
  const picked = MEM.pickRelevant(rows, q);
  const out = MEM.blockOf(picked, now);
  if (out) { try { for (const r of picked) if (now - Number(r.lastUsedAt || 0) > DAY) await coll('ai_memory').where({ _id: r._id, kind: 'mem', userId: me._id }).update({ data: { lastUsedAt: now } }); } catch (err) {} }
  return out;
}
// 助手入口前置：返回要直接回的内容（或 null 继续走原流程）；同时把记忆块、提议、引用放进 ctx
async function pre(o) {
  const { coll, me, e, ctx, q0, quicks, HIST, histColl, incog } = o;
  const cfg = ctx.memCfg || {};
  const base = {};
  if (!MEM.canUse(me)) return null;
  const legacy = !cfg.memGate;
  const st = legacy ? setOf(null) : await setGet(coll, me);
  const g = gateOf(cfg.memGate, me, st);
  const now = Date.now();
  const zone = zoneOfAsk(e, q0);
  const noMem = e && e.noMem === true;
  const memText = MEM.extract(q0);
  const refuse = text => ({ intent: 'unsupported', refused: true, text, quicks });
  if (!g.legacy) {
    if (memText && !incog && !MEM.sensitive(q0)) {
      if (noMem) return refuse('本次对话不记忆，这句没有记。');
      if (!g.on) return refuse('记忆已关闭，这句没有记。');
      if (zone === 'unit' && st.unitOn === false) return refuse('寄存货没有使用账户记忆，这句没有记。');
      try { ctx.wrote = true; await put(coll, me, memText, { zone }); } catch (err) { return { fail: '现在记不上，请稍后再试' }; }
      ctx.intent = 'memory';
      return { intent: 'memory', text: MEM.SAVED(memText), quicks, memAct: '已记住 1 条' };
    }
    const ft = !memText && g.on && !noMem ? forgetTarget(q0) : '';
    if (ft) {
      let n = 0;
      try { ctx.wrote = true; n = await forget(coll, me, ft, zone); } catch (err) { return { fail: '现在忘不掉，请稍后再试' }; }
      ctx.intent = 'memory';
      return n ? { intent: 'memory', text: '好的。', quicks, memAct: '已忘掉 ' + n + ' 条' } : { intent: 'memory', text: '没找到要忘掉的那条。', quicks };
    }
  } else if (memText && noMem && !incog) return refuse('本次对话不记忆，这句没有记。');
  // 不是记/忘：算块与提议
  const parts = [];
  let blk;
  if (g.legacy) { if (noMem) blk = ''; }
  else blk = (g.on && !noMem && (zone === 'main' || st.unitOn !== false)) ? await block(coll, me, q0, zone, st, now) : '';
  if (!g.legacy && g.on && !noMem && !incog && !memText && me.role !== 'guest') {
    const p = proposal(q0);
    const today = ymd(now);
    if (p && (st.propDay !== today || st.propN < PROP_DAY_MAX)) {
      ctx.memProp = p;
      try { await coll('ai_memory').doc('cfg-' + me._id).set({ data: { kind: 'cfg', userId: me._id, on: st.on, paused: st.paused, keepDays: st.keepDays, unitOn: st.unitOn, propDay: today, propN: st.propDay === today ? st.propN + 1 : 1 } }); } catch (err) { delete ctx.memProp; }
    }
  }
  let extra = '';
  if (cfg.histCite === true && !noMem && !incog && g.on !== false && (g.legacy || g.on)) {
    try { const c = await cite(HIST, histColl, me, q0, e && e.sid); if (c) { ctx.cite = { sid: c.sid, day: c.day }; extra += (extra ? '\n' : '') + c.block; } } catch (err) {}
  }
  if (cfg.factCard === true) { const fb = factsBlock(e && e.facts); if (fb) extra += (extra ? '\n' : '') + fb; }
  if (blk !== undefined || extra) {
    ctx.mxBlock = { has: blk !== undefined, blk: blk || '', extra };
  }
  void parts; void base;
  return null;
}
function compose(mx, legacy) {
  if (!mx) return legacy;
  const base = mx.has ? mx.blk : legacy;
  return base + (mx.extra ? (base ? '\n' : '') + mx.extra : '');
}
module.exports = { compose, TOPICS, KEEP_DAYS, SOON_DAYS, PROP_DAY_MAX, topicOf, zoneOf, zoneOfAsk, setOf, setGet, gateOf, lastAt, expired, soon, put, edit, forget, forgetTarget, proposal, factsOf, factsBlock, cite, block, pre, mmdd, ymd, GATE_ROLES };
