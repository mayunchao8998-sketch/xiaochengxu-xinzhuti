// -*- coding: utf-8 -*-
// 问088 L187：删除历史会话后，AI 不再引用它。
// 删掉会话文档之外，还要清三处还在引用它的地方：分享给别人的记录、自己分叉出来的副本里的「来自」标题、续问时前端手里没丢的旧对话。
// 删除留一条墓碑（kind:'gone'，用 owner 字段而不是 openid，不被会话列表和条数修剪误数）：同一个 sid 再提问，不带旧对话、也不再写回存档。
// 客户的留痕（ailogs）是底稿，不在这里动；别人自己分叉走的副本是他自己的会话，也不动。
const GONE_KEEP_MS = 90 * 24 * 3600 * 1000;
const sidOk = s => /^[A-Za-z0-9_-]{8,40}$/.test(String(s || ''));

async function after(coll, me, sid) {
  if (!sidOk(sid) || !me || !me._openid) return false;
  try { await coll.where({ kind: 'share', owner: me._openid, sid }).remove(); } catch (e) { /* 分享记录清不掉不挡删除 */ }
  try { await coll.where({ openid: me._openid, 'from.sid': sid }).update({ data: { 'from.title': '' } }); } catch (e) { /* 同上 */ }
  try { await coll.add({ data: { kind: 'gone', owner: me._openid, sid, ts: Date.now() } }); } catch (e) { return false; }
  return true;
}

async function gone(coll, me, sid) {
  if (!sidOk(sid) || !me || !me._openid) return false;
  try {
    const r = await coll.where({ kind: 'gone', owner: me._openid, sid }).limit(1).get();
    const x = ((r && r.data) || [])[0];
    return !!x && Date.now() - Number(x.ts || 0) < GONE_KEEP_MS;
  } catch (e) { return false; }
}

module.exports = { after, gone, GONE_KEEP_MS };
