// -*- coding: utf-8 -*-
// 问088 L193：动态挑示范——还是每次只注入固定 2 条（条数不加），只改「选哪几条」。
// 在 guide.js 原打分（同岗位 +3、问题二元组 Jaccard ×6）上加两项：问句与示范问题归到同一类（route.cats）每个共同类 +1.5；
// 追问时上一轮用户句与示范问题的相似度 ×2。防偷看（相似度 ≥0.6 不选）、仅参考不注入、类型不重复照旧。
// 开关 m23.shots，默认关；关时走 guide.selectShots，一字不变。
const bi = s => { const t = String(s || '').replace(/[^一-龥\d]/g, ''); const o = new Set(); for (let i = 0; i < t.length - 1; i++) o.add(t.slice(i, i + 2)); return o; };
const jac = (a, b) => { let n = 0; a.forEach(x => b.has(x) && n++); const u = a.size + b.size - n; return u ? n / u : 0; };
const CAT_W = 1.5, PREV_W = 2;
function select(c, opt) {
  const G = require('./guide.js'), R = require('./route.js');
  const lib = (opt && opt.lib) || G.loadLib(), want = Math.min(3, Math.max(2, (opt && opt.n) || 2));
  const qb = bi(c.q), pb = bi(c.prev), qc = new Set(R.cats(c.q));
  const scored = lib.map((e, i) => {
    const sq = jac(qb, bi(e['问题']));
    let cat = 0; R.cats(e['问题']).forEach(k => qc.has(k) && cat++);
    const s = (e['岗位'] === c.role ? 3 : 0) + sq * 6 + cat * CAT_W + (c.prev ? jac(pb, bi(e['问题'])) * PREV_W : 0) + (/下一步：\n1、/.test(e['标准回答']) ? 1.5 : 0);
    return { i, s, sq, e };
  }).filter(x => x.sq < 0.6 && !x.e['仅参考']);
  scored.sort((a, b) => b.s - a.s || a.i - b.i);
  const pick = [], types = new Set();
  for (const x of scored) {
    if (pick.length >= want) break;
    if (types.has(x.e['类型'])) continue;
    types.add(x.e['类型']); pick.push(x);
  }
  return { idx: pick.map(x => x.i + 1), items: pick.map(x => x.e) };
}
// 守则块入口：开关关＝直接走 guide.guideBlock（guide.js 一字不动，封存指纹不变）；开＝同样的拼法，只把选示范换成本模块的 select，条数仍是 2
function guideBlock(me, q, ext) {
  const G = require('./guide.js');
  if (!(ext && ext.on)) return G.guideBlock(me, q);
  if (!G.wants(me, q)) return '';
  const sel = select({ role: G.roleName(me), q, prev: prevOf(ext.history) }, { n: 2 });
  sel.items = sel.items.map(e => Object.assign({}, e, { '标准回答': G.cutNext(e['标准回答']) }));
  return G.deltaFor(q) + (sel.items.length ? '\n<示范>（只学写法，数一律以本次工具结果为准）\n' + G.renderShots(sel) + '\n</示范>' : '');
}
const prevOf = history => (Array.isArray(history) ? history : []).filter(m => m && m.role === 'user').slice(-1).map(m => String(m.content || '')).join('');
module.exports = { select, prevOf, guideBlock, CAT_W, PREV_W };
