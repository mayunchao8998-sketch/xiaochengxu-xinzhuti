// -*- coding: utf-8 -*-
// 问1241：交稿口进库逻辑（Claude 经 GitHub 交、Muse 经 expertIngest 交，同一份）。依赖注入、不读环境变量、不碰钥匙。
// 本文件在 briefDesk、expertIngest 两个云函数里各放一份，逐字相同，由 lab/d8081 比对。
// 规矩：每份稿先过 gate.check；过了才入库（先到为准，同一写稿方同一份后到的只记录、不覆盖）；挑稿之后到的只记录（late）；不过拒收并记原因。
// 集合（正式／测试各一套，测试加 test_ 前缀，互不相碰）：brief_pack 备数包、brief_draft 过核的稿、brief_log 事件记录、brief_final 定稿。
'use strict';
const G = require('./gate.js'), MB = require('./mbshape.js');
const COLLS = ['brief_pack', 'brief_draft', 'brief_log', 'brief_final'];
const REASONS = ['quota', 'rate_limit', 'auth', 'other', 'not_written', 'bad_json', 'quota_simulated'];   // Claude「没写成」的原因类别
const coll = (name, test) => (test ? 'test_' : '') + name;
const idPack = (day, slot) => day + '_' + slot;
const idDraft = (day, slot, writer) => day + '_' + slot + '_' + writer;
const TIER_RANK = { claude: 3, muse: 2, program: 1 };   // 问1302-01：定稿档次，同 desk.js
const MB_SLOT = 'market_all3';
let seq = 0;
const rid = () => (++seq).toString(36) + Math.random().toString(36).slice(2, 6);
const codesOf = rs => Array.from(new Set((rs || []).map(r => r.code)));

// d：{ get(coll,id)→数据|null, set(coll,id,data), list(coll,day)→数组 }；列表读不到不报错当空
// 真库 get／list 回来的文档带 _id（和 _openid），原样再 set 回去会被拒（不许改 _id）：写之前去掉（问1241 真跑发现，定稿段全死在这）
const clean = d => { const o = Object.assign({}, d); delete o._id; delete o._openid; return o; };
function fromDb(db, withCol) {
  const wc = withCol || ((c, fn) => fn());
  return {
    get: async (c, id) => { try { return (await db.collection(c).doc(id).get()).data || null; } catch (e) { return null; } },
    set: (c, id, data) => wc(db, c, () => db.collection(c).doc(id).set({ data: clean(data) })),
    list: async (c, day) => { try { const r = await db.collection(c).where({ day }).limit(1000).get(); return (r && r.data) || []; } catch (e) { return []; } },
    add: (c, data) => wc(db, c, () => db.collection(c).add({ data: clean(data) }))
  };
}
async function logEvent(d, test, rec) { const id = rec.day + '_' + rec.slot + '_' + rec.writer + '_' + rec.event + '_' + rid(); await d.set(coll('brief_log', test), id, Object.assign({}, rec)); }

// 收一份稿。返回 { result: accepted|rejected|late|dup|nopack, codes }
async function accept(d, o) {
  const test = !!o.test, now = o.now, day = String(o.day), slot = String(o.slot), writer = String(o.writer);
  const pack = await d.get(coll('brief_pack', test), idPack(day, slot));
  if (!pack) { await logEvent(d, test, { day, slot, writer, event: 'rejected', codes: ['nopack'], msgs: ['没有这份备数包'], at: now }); return { result: 'nopack', codes: ['nopack'] }; }
  const fin = await d.get(coll('brief_final', test), idPack(day, slot));
  // 问1302-01：挑稿之后到的稿，档次比定稿高（Claude ＞ Muse ＞ 程序）且过同一道核就覆盖定稿（Claude 稿后到即覆盖）；档次不高于定稿的、或没过核的，只记录
  const up = !!fin && (TIER_RANK[writer] || 0) > (TIER_RANK[fin.tier] || 0);
  if (fin && !up) { await logEvent(d, test, { day, slot, writer, event: 'late', at: now }); return { result: 'late', codes: [] }; }   // 挑稿之后到的：只记录
  if (await d.get(coll('brief_draft', test), idDraft(day, slot, writer))) { await logEvent(d, test, { day, slot, writer, event: 'dup', at: now }); return { result: 'dup', codes: [] }; }   // 先到为准
  const v = G.check(pack, o.doc);
  if (!v.ok) { await logEvent(d, test, { day, slot, writer, event: 'rejected', codes: codesOf(v.reasons), msgs: v.reasons.map(r => r.msg).slice(0, 12), at: now }); return { result: 'rejected', codes: codesOf(v.reasons) }; }
  await d.set(coll('brief_draft', test), idDraft(day, slot, writer), Object.assign({ day, slot, writer, type: pack.type, aud: pack.aud, title: String(o.doc.title).trim(), body: String(o.doc.body).trim(), at: now }, pack.type === 'market' ? { brief: MB.shape(o.doc.brief) } : {}));
  if (fin) {   // 问1302-01：升档覆盖定稿（状态、可见时间、通知标记原样保留）；行情稿同时更新看板读的 market_briefs
    const drf = { title: String(o.doc.title).trim(), body: String(o.doc.body).trim(), brief: pack.type === 'market' ? MB.shape(o.doc.brief) : null };
    await d.set(coll('brief_final', test), idPack(day, slot), Object.assign({}, fin, { tier: writer, title: drf.title, body: drf.body, brief: drf.brief, upgradedFrom: fin.tier, upgradedAt: now }));
    await logEvent(d, test, { day, slot, writer, event: 'upgraded', from: fin.tier, at: now });
    let mk = null;
    if (slot === MB_SLOT && drf.brief && fin.status === 'final') mk = await republishMarket(d, test, day, writer, drf, now);
    return { result: 'upgraded', codes: [], market: mk };
  }
  await logEvent(d, test, { day, slot, writer, event: 'accepted', at: now });
  return { result: 'accepted', codes: [] };
}
// 问1302-01：升档后把行情稿写进看板读的 market_briefs。规矩同 desk.publishMarket：别路（mac／cloud）的稿不覆盖；自己（by=desk）上次写的，新稿档次不低于旧稿才更新
async function republishMarket(d, test, day, tier, drf, now) {
  const c = (test ? 'test_' : '') + 'market_briefs', old = await d.get(c, day);
  if (old && old.by !== 'desk') return { written: false, why: 'kept_' + (old.by || 'mac') };
  if (old && old.by === 'desk' && (TIER_RANK[old.tier] || 0) > (TIER_RANK[tier] || 0)) return { written: false, why: 'kept_higher_tier', tier: old.tier };
  await d.set(c, day, Object.assign({ day, title: drf.title, body: drf.body }, MB.shape(drf.brief), { by: 'desk', tier, createdAt: old && old.createdAt ? old.createdAt : now, updatedAt: now }));
  return { written: true, tier };
}
// 记一份「没写成」（额度用完、限流、认证失败、没写出来……）。原因只认类别，其余记 other
async function failed(d, o) {
  const test = !!o.test, now = o.now, day = String(o.day), slot = String(o.slot), writer = String(o.writer);
  const reason = REASONS.indexOf(o.reason) >= 0 ? o.reason : 'other';
  if (!(await d.get(coll('brief_pack', test), idPack(day, slot)))) return { result: 'nopack', codes: ['nopack'] };
  if (await d.get(coll('brief_final', test), idPack(day, slot))) { await logEvent(d, test, { day, slot, writer, event: 'late', at: now }); return { result: 'late', codes: [] }; }
  await logEvent(d, test, { day, slot, writer, event: 'failed', reason, at: now });
  return { result: 'failed', codes: [reason] };
}
// 取数口给写稿方看的备数包视图：只给写稿用得上的字段，不带库内部字段
const packView = p => ({ id: p.id, day: p.day, type: p.type, typeName: p.typeName, aud: p.aud, audName: p.audName, books: p.books, period: p.period, facts: p.facts, rules: p.rules, format: p.format });
module.exports = { TIER_RANK, republishMarket, packView, COLLS, REASONS, coll, idPack, idDraft, fromDb, logEvent, accept, failed, codesOf };
