// -*- coding: utf-8 -*-
// 问205-48 L247：守则版本灰度与一键回滚。
//   版本表 REG 登记每个守则版本对「守则块文字」的处理（fix）；现行 v1＝原样，守则长度与示范条数一字不增（guide.js 封存不动）。
//   配置存 aiconfig/CONFIG.guideVer：{ online, prev, gray, scope, pct, rolled }；缺省＝全员用 online、没有灰度。
//   谁用哪版：灰度开着时，scope='ops'＝运维＋指定人员（highUsers，含杨晓锋）；'pct'＝按提问人 openid 哈希落在前 pct%；'all'＝灰度版全员；其余用 online。
//   每条回答留痕记 guideVer；统计页按留痕数灰度版命中人数与错误率。
//   运维动作（setAiConfig.guideOp）：gray 开灰度 / expand 30→50→100，到 100 即转正 / rollback 一键回上一版并把被回滚的标「已回滚」；回滚后不会再自动灰度该版
'use strict';
const REG = { 1: { fix: g => g } };
const STEPS = [30, 50, 100];
const SCOPES = ['ops', 'pct', 'all'];
const known = v => Object.prototype.hasOwnProperty.call(REG, v);
const intV = v => { const n = Number(v); return Number.isInteger(n) && n > 0 ? n : 0; };
function norm(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const online = known(intV(r.online)) ? intV(r.online) : 1;
  const prev = known(intV(r.prev)) && intV(r.prev) !== online ? intV(r.prev) : 0;
  const rolled = (Array.isArray(r.rolled) ? r.rolled : []).map(intV).filter(x => x > 0).slice(-20);
  let gray = known(intV(r.gray)) && intV(r.gray) !== online && rolled.indexOf(intV(r.gray)) < 0 ? intV(r.gray) : 0;
  const scope = SCOPES.indexOf(r.scope) >= 0 ? r.scope : 'ops';
  const pct = Math.max(0, Math.min(100, Math.round(Number(r.pct)) || 0));
  return { online, prev, gray, scope: gray ? scope : 'ops', pct: gray ? pct : 0, rolled };
}
const hash = s => { let h = 0; s = String(s || ''); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 100; };
// 这个人这次用哪版：返回 { v, gray }
function pick(me, cfgRaw, highUsers) {
  const c = norm(cfgRaw);
  if (!c.gray || !me) return { v: c.online, gray: false };
  let hit = false;
  if (c.scope === 'all') hit = true;
  else if (c.scope === 'pct') hit = hash(me._openid || me._id) < c.pct;
  else hit = me.role === 'admin' || (typeof me._id === 'string' && !!me._id && (highUsers || []).indexOf(me._id) >= 0);
  return hit ? { v: c.gray, gray: true } : { v: c.online, gray: false };
}
// 套到守则块文字上；未登记的版本＝原样（不让坏配置把守则弄丢）
function apply(text, gv) { const f = gv && known(gv.v) && REG[gv.v].fix; return f ? f(text) : text; }
// 运维动作：返回新配置（norm 过的）；不合法的动作原样返回，不抛
function op(raw, o) {
  const c = norm(raw), a = o && o.op;
  if (a === 'gray') {
    const v = intV(o.v);
    if (!known(v) || v === c.online || c.rolled.indexOf(v) >= 0) return c;
    return norm(Object.assign({}, c, { gray: v, scope: SCOPES.indexOf(o.scope) >= 0 ? o.scope : 'ops', pct: o.scope === 'pct' ? o.pct : (o.scope === 'all' ? 100 : 0) }));
  }
  if (a === 'expand') {
    if (!c.gray) return c;
    const base = c.scope === 'ops' ? 0 : c.scope === 'all' ? 100 : c.pct;
    const nx = STEPS.find(x => x > base);
    if (nx === undefined) return c;
    if (nx >= 100) return norm({ online: c.gray, prev: c.online, gray: 0, rolled: c.rolled });   // 扩到全员＝转正，原线上版留作回滚目标
    return norm(Object.assign({}, c, { scope: 'pct', pct: nx }));
  }
  if (a === 'rollback') {
    if (c.gray) return norm({ online: c.online, prev: c.prev, gray: 0, rolled: c.rolled.concat([c.gray]) });   // 灰度中回滚＝撤灰度，线上版不动
    if (c.prev) return norm({ online: c.prev, prev: 0, gray: 0, rolled: c.rolled.concat([c.online]) });          // 已转正回滚＝全员回上一版
  }
  return c;
}
// 统计：留痕里 guideVer 等于灰度版的人数与错误率（窗口内）。logs 只看 assistant 留痕
function stat(raw, logs) {
  const c = norm(raw);
  const rows = (logs || []).filter(l => l && l.action === 'assistant' && l.pending !== true);
  const mine = c.gray ? rows.filter(l => Number(l.guideVer) === c.gray) : [];
  const who = new Set(mine.map(l => l.openid).filter(Boolean));
  const bad = mine.filter(l => l.ok !== true).length;
  return { online: c.online, gray: c.gray || null, scope: c.scope, pct: c.gray ? (c.scope === 'all' ? 100 : c.pct) : 0, rolled: c.rolled, canRollback: !!(c.gray || c.prev),
    hit: who.size, calls: mine.length, errRate: mine.length ? Math.round(bad / mine.length * 1000) / 10 : null, next: c.gray ? (STEPS.find(x => x > (c.scope === 'ops' ? 0 : c.scope === 'all' ? 100 : c.pct)) || null) : null };
}
module.exports = { REG, STEPS, norm, pick, apply, op, stat, hash };
