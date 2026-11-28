'use strict';
// 2026-10-31 问088补 L247：守则版本灰度与一键回滚（纯函数，不碰库、不碰模型）。
//  状态存 aiconfig/CONFIG.guardVer：{ active 当前全员版本, prev 上一版, next 灰度中的新版, tails 尾号, whitelist 名单 }。
//  版本号 g0 起；g0＝现有守则原文。别的版本只能「替换」守则里的某几行（VERSIONS[ver].replace，按行号），不能让守则总长变长（apply 里硬卡，超了原样不动）。
//  灰度：next 非空时，名单内的人、或账号 _id 末位在 tails 里的人用 next，其余用 active；发布给运维和杨晓锋＝先填名单。
//  回滚：有灰度先撤灰度；没有灰度就把 active 退回 prev。每条回答留痕记所用版本（rec.gv）。
const BASE = 'g0';
const VER = /^g\d{1,3}$/;
const VERSIONS = { g0: { replace: {} } };
const ids = a => (Array.isArray(a) ? a : []).map(x => String(x || '').slice(0, 64)).filter(Boolean).slice(0, 50);
function normalize(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const ok = v => (VER.test(String(v || '')) ? String(v) : '');
  return { active: ok(raw.active) || BASE, prev: ok(raw.prev), next: ok(raw.next),
    tails: ids(raw.tails).filter(t => /^[0-9a-fA-F]$/.test(t)).map(t => t.toLowerCase()), whitelist: ids(raw.whitelist) };
}
function pick(g0, me) {
  const g = normalize(g0);
  if (!g) return BASE;
  if (!g.next || !me) return g.active;
  const id = String(me._id || ''), nm = String(me.name || '');
  if (g.whitelist.indexOf(id) >= 0 || (nm && g.whitelist.indexOf(nm) >= 0)) return g.next;
  if (id && g.tails.indexOf(id.slice(-1).toLowerCase()) >= 0) return g.next;
  return g.active;
}
// 运维的三个动作；返回新状态，不合法返回 null（原状态不动）。publish：灰度发新版；promote：灰度转全员；rollback：一键回上一版
function step(g0, op, p) {
  const g = normalize(g0) || normalize({}), q = p || {};
  if (op === 'publish') {
    if (!VER.test(String(q.ver || '')) || !VERSIONS[q.ver] || q.ver === g.active) return null;
    return Object.assign({}, g, { next: q.ver, tails: ids(q.tails).filter(t => /^[0-9a-fA-F]$/.test(t)).map(t => t.toLowerCase()), whitelist: ids(q.whitelist) });
  }
  if (op === 'promote') return g.next ? Object.assign({}, g, { prev: g.active, active: g.next, next: '', tails: [], whitelist: [] }) : null;
  if (op === 'rollback') {
    if (g.next) return Object.assign({}, g, { next: '', tails: [], whitelist: [] });
    return g.prev ? Object.assign({}, g, { active: g.prev, prev: '' }) : null;
  }
  return null;
}
// 按版本改守则行；总长不许比原文长，超了或版本不认就原样返回
function apply(lines, ver, table) {
  const v = (table || VERSIONS)[ver];
  if (!v || !v.replace || !Array.isArray(lines)) return lines;
  const out = lines.slice();
  Object.keys(v.replace).forEach(k => { const i = Number(k); if (Number.isInteger(i) && i >= 0 && i < out.length) out[i] = String(v.replace[k]); });
  const len = a => a.reduce((n, s) => n + String(s).length, 0);
  return len(out) <= len(lines) ? out : lines;
}
module.exports = { BASE, VERSIONS, normalize, pick, step, apply };
