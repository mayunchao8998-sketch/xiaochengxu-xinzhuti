// 2026-10-19 问088 G2 组（回答下的动作与回答内容）：L334 回答动作流转（设提醒／交任务中心）、L358 存入口径库（领导确认才生效）、
//   L359 分享快照、L365 放到后台、L345 回退只回退对话、L373 回答内小图表（数据只取程序算好的工具结果）。
// 不调模型、不碰业务集合：记录都写 ai_memory（kind 固定为 'act'，与「AI 记住的」kind:'mem' 互不相见），会话截断只改 ai_sessions 里本人那条的 turns。
'use strict';
const crypto = require('crypto');
const PII = require('./aimask.js');
const HIST = require('./history.js');
const mk = s => PII.maskText(String(s === undefined || s === null ? '' : s));
const clip = (s, n) => String(s === undefined || s === null ? '' : s).slice(0, n);
const pad = n => (n < 10 ? '0' : '') + n;
const bj = t => new Date((t === undefined ? Date.now() : t) + 8 * 3600000);
const ymd = d => d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
const bjMs = (y, mo, d, h, mi) => Date.UTC(y, mo, d, h, mi) - 8 * 3600000;   // 北京时间某刻的毫秒

const MAX_TASK_DAY = 50, MAX_REMIND = 20, MAX_CALIB_PEND = 10, MAX_SNAP = 20, BG_LIVE_MS = 10 * 60000;

// ---- 提醒时刻（北京时间）：明早 8:30、今天 17:00（已过则次日）、自选（须在未来一年内）
function remindAt(when, at, now) {
  now = now === undefined ? Date.now() : now;
  const b = bj(now), y = b.getUTCFullYear(), m = b.getUTCMonth(), d = b.getUTCDate();
  if (when === 'am830') return { at: bjMs(y, m, d + 1, 8, 30), label: '明早 8:30' };
  if (when === 'pm17') {
    const t = bjMs(y, m, d, 17, 0);
    return t > now + 5 * 60000 ? { at: t, label: '今天 17:00' } : { at: bjMs(y, m, d + 1, 17, 0), label: '明天 17:00' };
  }
  if (when === 'at') {
    const t = Math.floor(Number(at));
    if (!(t > now + 60000) || t > now + 366 * 86400000) return null;
    const x = bj(t);
    return { at: t, label: pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate()) + ' ' + pad(x.getUTCHours()) + ':' + pad(x.getUTCMinutes()) };
  }
  return null;
}
const baseOf = (me, type, extra) => Object.assign({ kind: 'act', type, userId: me._id, openid: me._openid, role: me.role || '', company: me.company || '', orgUnit: String(me.orgUnit || ''), name: me.name || '', ts: Date.now(), day: ymd(bj()) }, extra);
// 2026-10-24 最终审：口径库按单位隔。分公司／科室领导（data.unitScope 非空）只能列、批本单位提交的；公司领导（boss 无 unitScope，含贸易分公司）和运维看全公司。
//   提交时 baseOf 补存提交人单位；旧数据没存单位的，单位领导一律按「不在你的范围内」（更严）
const unitOf = me => { try { return require('./data.js').unitScope(me) || ''; } catch (e) { return me && me.role === 'boss' ? String(me.orgUnit || '\u0000') : ''; } };
const isLeader = me => me && (me.role === 'boss' || me.role === 'admin');
const cellsOf = a => (Array.isArray(a) ? a : []).slice(0, 6).map(c => ({ k: clip(c && c.k, 16), v: clip(c && c.v, 20), u: clip(c && c.u, 6) })).filter(c => c.k && c.v !== '');
const sidOk = HIST.sidOk;

async function mineOf(coll, me, type, extraWhere, lim) {
  const r = await coll.where(Object.assign({ kind: 'act', type, userId: me._id }, extraWhere || {})).limit(lim || 100).get();
  return ((r && r.data) || []).filter(x => x && x.kind === 'act' && x.type === type && x.userId === me._id);
}
async function sessOf(hist, me, sid) {
  if (!sidOk(sid)) return null;
  const r = await hist.where({ openid: me._openid, sid }).limit(1).get();
  const x = ((r && r.data) || [])[0];
  return x && x.openid === me._openid && x.scope === HIST.scopeOf(me) ? x : null;
}
const snapOf = turns => (Array.isArray(turns) ? turns : []).slice(0, MAX_SNAP).map(t => ({ q: clip(t && t.q, 200), text: clip(t && t.text, 2000) }));

// colls: { mem, hist }——都由 index.js 经 aiColl 传进来（只写 AI 自己的集合）
async function act(me, e, colls) {
  const fail = (msg, x) => Object.assign({ ok: false, msg }, x || {});
  const ok = d => ({ ok: true, data: d === undefined ? null : d });
  if (!me || !me._id || !me._openid || me.role === 'guest' || me.role === 'wenxi') return fail('无权进行此操作。');
  const mem = colls.mem, hist = colls.hist, op = String((e && e.op) || '');
  if (op === 'task') {
    const title = mk(clip(e.title, 60)).trim();
    if (!title) return fail('没有可交的内容');
    const today = (await mineOf(mem, me, 'task', { day: ymd(bj()) }, MAX_TASK_DAY + 1));
    if (today.length >= MAX_TASK_DAY) return fail('今天交得太多了，明天再交');
    const b = bj(), no = 'RW-' + pad(b.getUTCMonth() + 1) + pad(b.getUTCDate()) + '-' + pad(today.length + 1);
    await mem.add({ data: baseOf(me, 'task', { no, title, status: 'todo' }) });
    return ok({ no, label: '待办' });
  }
  if (op === 'remind') {
    const title = mk(clip(e.title, 60)).trim();
    if (!title) return fail('没有可提醒的内容');
    const w = remindAt(String(e.when || ''), e.at);
    if (!w) return fail('提醒时间要在现在之后、一年之内');
    const pend = (await mineOf(mem, me, 'remind', { status: 'todo' }, MAX_REMIND + 1)).filter(x => x.at > Date.now());
    if (pend.length >= MAX_REMIND) return fail('待提醒的已经有 ' + MAX_REMIND + ' 条，先处理几条');
    await mem.add({ data: baseOf(me, 'remind', { title, at: w.at, atLabel: w.label, status: 'todo' }) });
    return ok({ at: w.at, label: w.label });
  }
  if (op === 'calibAdd') {
    const title = mk(clip(e.title, 40)).trim(), key = clip(e.mk, 80);
    const cells = cellsOf(e.cells);
    if (!title || !key || !cells.length) return fail('这条没有可存的数');
    const mine = await mineOf(mem, me, 'calib', {}, 100);
    const hit = mine.find(x => x.mk === key && x.state !== 'rejected');
    if (hit) return ok({ id: hit._id, state: hit.state });
    if (mine.filter(x => x.state === 'pending').length >= MAX_CALIB_PEND) return fail('待确认的已经有 ' + MAX_CALIB_PEND + ' 条，等领导确认后再存');
    const r = await mem.add({ data: baseOf(me, 'calib', { title, mk: key, cells, state: 'pending' }) });
    return ok({ id: r && r._id, state: 'pending' });
  }
  if (op === 'calibList') {
    const mine = (await mineOf(mem, me, 'calib', {}, 100)).map(x => ({ mk: x.mk, state: x.state })).slice(-60);
    let pend = [];
    if (isLeader(me)) {
      const w = { kind: 'act', type: 'calib', state: 'pending' };
      if (me.role !== 'admin') w.company = me.company || '';
      const sc = me.role === 'admin' ? '' : unitOf(me);
      if (sc) w.orgUnit = sc;   // 2026-10-24 最终审：单位领导只列本单位提交的
      const r = await mem.where(w).limit(30).get();
      pend = ((r && r.data) || []).filter(x => x && x.kind === 'act' && x.type === 'calib' && x.state === 'pending' && x.openid !== me._openid && (me.role === 'admin' || (x.company || '') === (me.company || '')) && (me.role === 'admin' || !unitOf(me) || String(x.orgUnit || '') === unitOf(me)))
        .slice(0, 20).map(x => ({ id: x._id, title: x.title, cells: x.cells, who: x.name, role: x.role, ts: x.ts }));
    }
    return ok({ mine, pend });
  }
  if (op === 'calibDecide') {
    if (!isLeader(me)) return fail('只有领导和运维能确认口径');
    const r = await mem.where({ _id: String(e.id || ''), kind: 'act', type: 'calib' }).limit(1).get();
    const x = ((r && r.data) || [])[0];
    if (!x || x.kind !== 'act' || x.type !== 'calib' || x.state !== 'pending') return fail('这条已经处理过了');
    if (x.openid === me._openid) return fail('自己提交的不能自己确认');
    if (me.role !== 'admin' && (x.company || '') !== (me.company || '')) return fail('这条不在你的范围内');
    if (me.role !== 'admin' && unitOf(me) && String(x.orgUnit || '') !== unitOf(me)) return fail('这条不在你的范围内');   // 2026-10-24 最终审：单位领导只批本单位的；旧数据没单位的按范围外
    const yes = e.ok === true;
    await mem.doc(x._id).update({ data: { state: yes ? 'live' : 'rejected', by: me.name || '', byRole: me.role, decidedAt: Date.now() } });
    return ok({ state: yes ? 'live' : 'rejected' });
  }
  if (op === 'shareMake' || op === 'shareUpdate') {
    const s = await sessOf(hist, me, e.sid);
    if (!s || !Array.isArray(s.turns) || !s.turns.length) return fail('这段对话还没有存档，答完一条再分享');
    const mine = await mineOf(mem, me, 'share', { sid: e.sid }, 5);
    const cur = mine[0];
    const snap = snapOf(s.turns), n = s.turns.length;
    if (cur) {
      if (cur.state === 'on' && op === 'shareMake') return ok({ token: cur.token, n: cur.n, total: n, added: Math.max(0, n - cur.n), at: cur.snapAt, state: 'on' });
      const upd = { snap, n, state: 'on', snapAt: Date.now(), revokedAt: 0 };
      await mem.doc(cur._id).update({ data: upd });
      return ok({ token: cur.token, n, total: n, added: 0, at: upd.snapAt, state: 'on' });
    }
    const token = crypto.randomBytes(9).toString('hex');
    const t = Date.now();
    await mem.add({ data: baseOf(me, 'share', { sid: e.sid, token, n, snap, state: 'on', snapAt: t }) });
    return ok({ token, n, total: n, added: 0, at: t, state: 'on' });
  }
  if (op === 'shareState') {
    const s = await sessOf(hist, me, e.sid);
    const cur = (await mineOf(mem, me, 'share', { sid: e.sid }, 5))[0];
    if (!cur) return ok({ state: 'none' });
    const total = s && Array.isArray(s.turns) ? s.turns.length : cur.n;
    return ok({ token: cur.token, n: cur.n, total, added: Math.max(0, total - cur.n), at: cur.snapAt, state: cur.state });
  }
  if (op === 'shareRevoke') {
    const cur = (await mineOf(mem, me, 'share', { sid: e.sid }, 5))[0];
    if (!cur) return fail('没有这条分享');
    await mem.doc(cur._id).update({ data: { state: 'off', revokedAt: Date.now() } });
    return ok({ state: 'off' });
  }
  if (op === 'shareGet') {
    const tk = String(e.token || '');
    if (!/^[0-9a-f]{18}$/.test(tk)) return fail('这条分享不存在或已撤回');
    const r = await mem.where({ kind: 'act', type: 'share', token: tk }).limit(1).get();
    const x = ((r && r.data) || [])[0];
    if (!x || x.kind !== 'act' || x.type !== 'share' || x.token !== tk || x.state !== 'on') return fail('这条分享不存在或已撤回');
    if (me.role !== 'admin' && (x.company || '') !== (me.company || '')) return fail('这条分享不在你的范围内');
    // 2026-10-24 最终审：快照存的是原文（snapOf），按「看的人 me」逐条脱敏，复用 histx 的 scrubShare（同 histShare 路）；进价、额度、毛利、单价对无权岗位剥掉
    const HX = require('./histx.js');
    const turns = (Array.isArray(x.snap) ? x.snap : []).map(t => { const v = HX.scrubShare(me, { q: String((t && t.q) || ''), text: String((t && t.text) || '') }); return { q: v.q, text: v.text }; });
    return ok({ turns, n: x.n, at: x.snapAt, from: x.name || '' });
  }
  if (op === 'bgAdd') {
    const title = mk(clip(e.title, 20)).trim();
    if (!title) return fail('缺少名称');
    const run = (await mineOf(mem, me, 'bg', { status: 'running' }, 20)).filter(x => Date.now() - x.ts < BG_LIVE_MS);
    if (run.length >= 3) return fail('后台已经有 3 项在运行');
    const r = await mem.add({ data: baseOf(me, 'bg', { title, status: 'running' }) });
    return ok({ id: r && r._id });
  }
  if (op === 'bgDone') {
    const x = (await mineOf(mem, me, 'bg', { _id: String(e.id || '') }, 2))[0];
    if (!x) return fail('没有这项');
    await mem.doc(x._id).update({ data: { status: e.fail === true ? 'fail' : 'done', doneAt: Date.now() } });
    return ok({ status: e.fail === true ? 'fail' : 'done' });
  }
  if (op === 'trunc') {
    const s = await sessOf(hist, me, e.sid);
    let keep = Math.floor(Number(e.keep));
    if (!s || !Array.isArray(s.turns)) return ok({ kept: 0, cut: false });
    if (typeof e.at === 'string' && e.at) {   // 端上给目标回答开头 60 字：按文字对位（端上无痕、旧会话被截过时，条数会错位）；对不上才用 keep
      for (let i = s.turns.length - 1; i >= 0; i--) if (String((s.turns[i] || {}).text || '').slice(0, 60) === e.at) { keep = i + 1; break; }
    }
    if (!(keep >= 1) || keep >= s.turns.length) return ok({ kept: s.turns.length, cut: false });
    const turns = s.turns.slice(0, keep), last = turns[turns.length - 1] || {};
    await hist.doc(s._id).update({ data: { turns, sum: HIST.sumOf(turns), concl: mk(clip(String(last.text || '').split(/\n/)[0], 80)) } });
    return ok({ kept: keep, cut: true });
  }
  return fail('这个操作暂不可用，请更新小程序后重试');
}

// ---- 任务中心投射：只本人的 task／remind／bg（api 的 qTaskIndex 调；返回 null 表示不进列表）
function taskRow(d, now) {
  now = now === undefined ? Date.now() : now;
  if (!d || d.kind !== 'act') return null;
  if (d.type === 'task') return { tag: 'AI 任务', title: d.no, spec: d.title, day: d.day, code: 'todo', label: '待办', done: false };
  if (d.type === 'remind') {
    if (d.status !== 'todo') return null;
    const due = Number(d.at) <= now;
    return { tag: 'AI 提醒', title: d.atLabel || '', spec: d.title, day: d.day, code: due ? 'due' : 'todo', label: due ? '已到点' : '待提醒', done: false };
  }
  if (d.type === 'bg') {
    if (d.status === 'running' && now - Number(d.ts) > BG_LIVE_MS) return null;
    const lab = d.status === 'done' ? '已完成' : d.status === 'fail' ? '没有完成' : '后台运行中';
    return { tag: '后台任务', title: d.title, spec: d.title, day: d.day, code: d.status, label: lab, done: d.status !== 'running' };
  }
  return null;
}

// ---- 回答内小图表：只认工具结果里程序算好的序列（data.chart），模型文字里的数不进图
const CHART_ROLES = ['boss', 'admin', 'purchase', 'sales'];
function chartOf(me, outs) {
  if (!me || CHART_ROLES.indexOf(me.role) < 0) return undefined;
  const o = (Array.isArray(outs) ? outs : []).filter(x => x && !x.denied && x.result && x.result.data && x.result.data.chart).pop();
  if (!o) return undefined;
  const c = o.result.data.chart;
  const pts = (Array.isArray(c.pts) ? c.pts : []).filter(p => p && /^\d{4}-\d{2}-\d{2}$/.test(String(p.d)) && Number.isFinite(Number(p.v)) && Number(p.v) > 0).slice(-60);
  if (pts.length < 3 || (c.unit !== '元/吨' && c.unit !== '吨')) return undefined;
  const vs = pts.map(p => Number(p.v));
  const hi = Math.max.apply(null, vs), lo = Math.min.apply(null, vs);
  return { kind: c.unit === '吨' ? 'stock' : 'price', title: clip(c.title, 24), unit: c.unit, pts: pts.map(p => ({ d: String(p.d), v: Number(p.v) })), hi, lo, last: vs[vs.length - 1] };
}

module.exports = { act, remindAt, taskRow, chartOf, MAX_TASK_DAY, BG_LIVE_MS };
