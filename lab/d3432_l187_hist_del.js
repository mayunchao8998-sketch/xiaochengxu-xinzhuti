// -*- coding: utf-8 -*-
// d3432 · 问088 L187 删除历史会话后 AI 不再引用它。（写好未跑）
// 反证：noshare 不清分享记录、nofrom 不清分叉标题、notomb 不留墓碑、nodrop 续问不丢旧对话、noresave 已删会话还写回存档。
const L = require('./lib_d313x');
const DX = 'cloudfunctions/ai/delx.js', IX = 'cloudfunctions/ai/index.js';
const MUTS = {
  noshare: [DX, "kind: 'share', owner: me._openid, sid }).remove()", "kind: 'share', owner: '无', sid }).remove()"],
  nofrom: [DX, "'from.title': ''", "'from.title': 'x'"],
  notomb: [DX, "await coll.add({ data: { kind: 'gone'", "await coll.add({ data: { kind: 'x'"],
  nodrop: [IX, "{ e.history = []; ctx.sidGone = true; }", "{ ctx.sidGone = true; }"],
  noresave: [IX, 'e.sid && !ctx.sidGone) { try { await HIST.save(', 'e.sid) { try { await HIST.save(']
};
L.mutate(MUTS);
// 内存集合：where 支持点号键
function mk(rows) {
  const get = (o, k) => k.split('.').reduce((a, p) => (a == null ? a : a[p]), o);
  const q = (w) => rows.filter(r => Object.keys(w).every(k => get(r, k) === w[k]));
  return { rows, where: w => ({ limit: () => ({ get: async () => ({ data: q(w).slice(0, 1) }) }), get: async () => ({ data: q(w) }),
    remove: async () => { q(w).forEach(r => rows.splice(rows.indexOf(r), 1)); },
    update: async ({ data }) => { q(w).forEach(r => Object.keys(data).forEach(k => { const p = k.split('.'); let o = r; while (p.length > 1) o = o[p.shift()]; o[p[0]] = data[k]; })); } }),
    add: async ({ data }) => { rows.push(Object.assign({}, data)); } };
}
const D = require('../cloudfunctions/ai/delx.js');
(async () => {
  const me = { _openid: 'o1' }, sid = 'sid-AAAAAAAA';
  const rows = [{ kind: 'share', owner: 'o1', sid }, { kind: 'share', owner: 'o2', sid }, { openid: 'o1', sid: 'sid-BBBBBBBB', from: { sid, title: '旧标题' } }];
  const c = mk(rows);
  L.ok(await D.after(c, me, sid) === true, '1 删除后清理返回成功');
  L.ok(!rows.some(r => r.kind === 'share' && r.owner === 'o1'), '2 本人的分享记录清掉');
  L.ok(rows.some(r => r.kind === 'share' && r.owner === 'o2'), '3 别人的分享记录不动');
  L.ok(rows.find(r => r.sid === 'sid-BBBBBBBB').from.title === '', '4 分叉副本的来源标题清掉');
  L.ok(await D.gone(c, me, sid) === true && await D.gone(c, me, 'sid-CCCCCCCC') === false, '5 墓碑只认删过的 sid');
  L.ok(await D.gone(c, { _openid: 'o2' }, sid) === false, '6 墓碑按本人隔离');
  L.ok(!rows.some(r => r.kind === 'gone' && r.openid), '7 墓碑不用 openid 字段，列表和修剪不会数到');
  const ix = L.src(IX);
  L.ok(ix.indexOf("{ e.history = []; ctx.sidGone = true; }") > 0, '8 续问遇墓碑丢旧对话');
  L.ok(ix.indexOf('e.sid && !ctx.sidGone) { try { await HIST.save(') > 0, '9 已删会话不写回存档');
  L.done(__filename, MUTS);
})();
