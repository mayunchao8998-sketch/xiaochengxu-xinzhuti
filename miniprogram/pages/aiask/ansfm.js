// 问088 L017／L034／L041／L042／L043／L143／L164／L166：回答卡 fm 的前端整形（纯函数）。
// 服务端给什么就排什么，前端不补数、不改数；形状不对的字段整块丢弃。
const s0 = (v, n) => (typeof v === 'string' ? v : v == null ? '' : String(v)).slice(0, n || 60);
const kvs = a => (Array.isArray(a) ? a.filter(x => x && typeof x.k === 'string' && x.k).slice(0, 8).map(x => ({ k: s0(x.k, 16), v: s0(x.v, 40) })) : []);
const TAG = { ok: { c: 'ok', t: '已查到' }, est: { c: 'am', t: '估算' }, none: { c: 'gy', t: '没查到' } };
const chips = a => (Array.isArray(a) ? a.filter(x => x && typeof x.t === 'string' && typeof x.q === 'string' && x.t && x.q).slice(0, 3).map(x => ({ t: s0(x.t, 24), q: s0(x.q, 300) })) : []);
function shape(fm) {
  if (!fm || typeof fm !== 'object') return null;
  const o = {};
  const sc = kvs(fm.scope); if (sc.length === 3) o.scope = sc;
  if (fm.tags && typeof fm.tags === 'object') o.tags = fm.tags;
  if (fm.sec && typeof fm.sec === 'object') {
    const x = fm.sec;
    o.sec = { concl: s0(x.concl, 120), srcs: Array.isArray(x.srcs) ? x.srcs.slice(0, 6).map(i => s0(i, 32)) : [], srcMiss: x.srcMiss === true, lim: s0(x.lim, 80), limMiss: x.limMiss === true };
  }
  if (fm.amb && typeof fm.amb.first === 'string') o.amb = { first: s0(fm.amb.first, 60), chips: chips(fm.amb.chips) };
  if (fm.pick && typeof fm.pick.q === 'string') o.pick = { t: '按此提', q: s0(fm.pick.q, 80) };
  if (fm.sum && typeof fm.sum === 'object') o.sum = { kind: s0(fm.sum.kind, 4), kv1: kvs(fm.sum.kv1), cells: kvs(fm.sum.cells), kv2: kvs(fm.sum.kv2) };
  if (fm.cfm && typeof fm.cfm === 'object') o.cfm = { title: s0(fm.cfm.title, 8), ok: s0(fm.cfm.ok, 8), kv: kvs(fm.cfm.kv) };
  if (fm.go && typeof fm.go.t === 'string' && /^\/pages\/[a-z0-9\/]+$/.test(String(fm.go.url || ''))) o.go = { t: s0(fm.go.t, 12), url: fm.go.url };
  if (fm.wk2 && typeof fm.wk2 === 'object') {
    const w = fm.wk2;
    o.wk2 = { parts: Array.isArray(w.parts) ? w.parts.slice(0, 4).map(p => ({ n: s0(p.n, 8), miss: p.state === 'miss' })) : [], cells: kvs(w.cells), chip: w.chip && typeof w.chip.t === 'string' ? { t: s0(w.chip.t, 12), q: s0(w.chip.q, 12) } : null };
  }
  return Object.keys(o).length ? o : null;
}
// 数格加三档标记：估算前加小字「约」，没查到数写「—」
function tagGrid(grid, fm) {
  if (!Array.isArray(grid) || !fm || !fm.tags) return grid;
  return grid.map(g => {
    const t = TAG[fm.tags[g.k]];
    if (!t) return g;
    const v = t.c === 'gy' ? '—' : g.v;
    return Object.assign({}, g, { v, tg: t.t, tc: t.c, ap: t.c === 'am' && !/^约/.test(String(v)) });
  });
}
module.exports = { shape, tagGrid, TAG };
