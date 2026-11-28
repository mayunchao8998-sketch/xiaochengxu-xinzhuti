// -*- coding: utf-8 -*-
// 问1241：凌晨写稿的流程件——备数、取数、交稿、挑稿、定稿、读稿、通知。依赖注入（d、读数函数、时钟），不读环境变量、不碰钥匙。
// 时间线（北京时间）：00:30 备数；01:00～04:00 写稿方交稿（先到为准）；04:30 挑稿（按份独立：Claude→Muse→程序句）；05:00 定稿可见；通知 07:00 后才发，22～7 不推。
'use strict';
const G = require('./gate.js'), I = require('./intake.js'), F = require('./facts.js'), FB = require('./fallback.js'), MB = require('./mbshape.js');
const WRITERS = ['claude', 'muse'];
const MAX_TRIES = 2;   // 同一份同一写稿方最多 2 次没写成／被拒（正常一次＋03:30 补写一次）
const attemptsOf = (logs, slot, writer) => logs.filter(l => l.slot === slot && l.writer === writer && (l.event === 'failed' || l.event === 'rejected')).length;
const BJ = 8 * 3600 * 1000;
const bjHour = now => new Date(now + BJ).getUTCHours();
const bjDay = now => new Date(now + BJ).toISOString().slice(0, 10);
const atBj = (day, hh, mm) => Date.parse(day + 'T00:00:00Z') - BJ + (hh * 60 + (mm || 0)) * 60000;   // 北京某日 hh:mm 的时间戳
const quiet = now => { const h = bjHour(now); return h >= 22 || h < 7; };   // 22～7 不推
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !isNaN(Date.parse(s + 'T00:00:00Z'));
const dow = day => new Date(day + 'T00:00:00Z').getUTCDay();
// 当天要备哪几类：行情、日报每天；周报周一；月报每月 1 号
function typesOf(day) { const t = ['market', 'daily']; if (dow(day) === 1) t.push('weekly'); if (day.slice(8) === '01') t.push('monthly'); return t; }

// 00:30 备数。ctx：{ d, test, now, day, load(): Promise<{orders,plans,prices,mdata,views}>, types? }。只写 brief_pack（正式或 test_）
async function prepDay(ctx) {
  const data = await ctx.load();
  const packs = F.buildPacks(data, { now: ctx.now, day: ctx.day, types: ctx.types || typesOf(ctx.day) });
  for (const p of packs) await ctx.d.set(I.coll('brief_pack', ctx.test), I.idPack(ctx.day, p.id), Object.assign({}, p, { slot: p.id }));
  return { ok: true, day: ctx.day, slots: packs.map(p => p.id) };
}
// 取数口（只读）：按受众（aud）取，不给跨受众的包。aud 缺省不放行，免得一次拿走四类
async function pullPacks(ctx, q) {
  if (!G.AUDS[q.aud]) return { ok: false, error: '要写明 aud（all3／trade／cs／hq）' };
  const all = await ctx.d.list(I.coll('brief_pack', ctx.test), ctx.day);
  let rows = all.filter(p => p.aud === q.aud && (!q.type || p.type === q.type));
  if (q.missing === 'claude') {   // 补写口：只给还没有 Claude 过核稿、且尝试不到 2 次的份（03:30 补写一次为止，不死循环）
    const logs = await ctx.d.list(I.coll('brief_log', ctx.test), ctx.day), drafts = await ctx.d.list(I.coll('brief_draft', ctx.test), ctx.day);
    rows = rows.filter(p => !drafts.some(x => x.slot === p.id && x.writer === 'claude') && attemptsOf(logs, p.id, 'claude') < MAX_TRIES);
  }
  const items = rows.map(I.packView);
  return { ok: true, day: ctx.day, items };
}
// 交稿口：Claude、Muse 同一道
function acceptPush(ctx, o) {
  if (WRITERS.indexOf(o.writer) < 0) return Promise.resolve({ result: 'rejected', codes: ['writer'] });
  return I.accept(ctx.d, { test: ctx.test, now: ctx.now, day: ctx.day, slot: o.slot, writer: o.writer, doc: o.doc });
}
async function reportFail(ctx, o) {
  const logs = await ctx.d.list(I.coll('brief_log', ctx.test), ctx.day);
  if (attemptsOf(logs, o.slot, o.writer) >= MAX_TRIES) return { result: 'tried_enough', codes: ['tried_enough'] };   // 不再记、不再给补写
  return I.failed(ctx.d, { test: ctx.test, now: ctx.now, day: ctx.day, slot: o.slot, writer: o.writer, reason: o.reason });
}

// 04:30 挑稿：每份独立。已有定稿的不重挑（重复触发不覆盖）。挑完写 brief_final，状态 picked（05:00 前不可见）
async function pickDay(ctx) {
  let packs = await ctx.d.list(I.coll('brief_pack', ctx.test), ctx.day), prepErr = '';
  // 问1302-01：00:30 备数没成（没有任何包）而这里带了取数口，就现场用自家数备一遍，保证每天必有稿（程序稿兜底）；备数本身失败就照旧空挑，不抛
  if (!packs.length && typeof ctx.load === 'function') {
    try { await prepDay(ctx); packs = await ctx.d.list(I.coll('brief_pack', ctx.test), ctx.day); } catch (e) { prepErr = String((e && e.message) || e).slice(0, 120); }
  }
  const logs = await ctx.d.list(I.coll('brief_log', ctx.test), ctx.day);
  const res = [];
  for (const p of packs) {
    const fid = I.idPack(ctx.day, p.id);
    if (await ctx.d.get(I.coll('brief_final', ctx.test), fid)) { res.push({ slot: p.id, tier: 'kept' }); continue; }
    let tier = null, doc = null;
    for (const w of WRITERS) {
      const dr = await ctx.d.get(I.coll('brief_draft', ctx.test), I.idDraft(ctx.day, p.id, w));
      if (dr && (p.type !== 'market' || dr.brief)) { tier = w; doc = { title: dr.title, body: dr.body, brief: dr.brief }; break; }
    }
    if (!tier) { tier = 'program'; const fd = FB.doc(p); doc = { title: fd.title, body: fd.body, brief: fd.brief }; }
    const mine = logs.filter(l => l.slot === p.id);
    const why = {};   // 各档没用上的原因：拒收码或没写成原因
    WRITERS.forEach(w => {
      const ev = mine.filter(l => l.writer === w);
      const rej = ev.filter(l => l.event === 'rejected'), fl = ev.filter(l => l.event === 'failed');
      if (rej.length) why[w] = { 拒收: Array.from(new Set([].concat.apply([], rej.map(l => l.codes || [])))), 次数: rej.length };
      else if (fl.length) why[w] = { 没写成: Array.from(new Set(fl.map(l => l.reason))), 次数: fl.length };
      else if (tier !== w && !(tier === 'claude' && w === 'muse')) why[w] = { 没交稿: true };
    });
    const rec = { day: ctx.day, slot: p.id, type: p.type, aud: p.aud, books: p.books, tier, title: doc.title, body: doc.body, brief: doc.brief || null, why, status: 'picked', pickedAt: ctx.now, visibleAt: atBj(ctx.day, 5, 0), notified: false };
    // 第一次挑才算数；先写后查，重入时已有的不覆盖
    await ctx.d.set(I.coll('brief_final', ctx.test), fid, rec);
    res.push({ slot: p.id, tier });
  }
  return Object.assign({ ok: true, day: ctx.day, picks: res }, prepErr ? { prepErr } : {});
}
// 05:00 定稿：没挑过的先补挑，再把 picked 改成 final。到点前调不生效
async function finalizeDay(ctx) {
  if (ctx.now < atBj(ctx.day, 5, 0)) return { ok: false, error: '05:00 前不定稿' };
  await pickDay(ctx);
  const fs = await ctx.d.list(I.coll('brief_final', ctx.test), ctx.day);
  let n = 0;
  for (const f of fs) if (f.status !== 'final') { await ctx.d.set(I.coll('brief_final', ctx.test), I.idPack(ctx.day, f.slot), Object.assign({}, f, { status: 'final', finalAt: ctx.now })); n++; }
  const mb = await publishMarket(ctx, fs);
  return { ok: true, day: ctx.day, finalized: n, total: fs.length, market: mb };
}
// 05:00 把选中的行情稿写进看板读的 marketBrief（集合 market_briefs，测试加 test_ 前缀；问1064：行情分析全员可看不隔离，只发「三家全看」那一份 market_all3）。
// 规矩（审核裁 问1241）：档次 Claude ＞ Muse ＞ 程序句，同档先到为准；已有别路（mac／cloud，都是 Claude 档）的稿不覆盖；自己上次写的（by=desk）：新稿档次不低于旧稿才更新，低档不顶掉高档；低档稿也不挡后到的 Claude 稿（marketBrief 的 write 同规矩）。日报、周报、月报不进 marketBrief，只在 brief_final。
const MB_SLOT = 'market_all3';
const TIER_RANK = { claude: 3, muse: 2, program: 1 };
async function publishMarket(ctx, fs) {
  const f = fs.filter(x => x.slot === MB_SLOT)[0];
  if (!f || !f.brief) return { written: false, why: 'nostruct' };
  const coll = (ctx.test ? 'test_' : '') + 'market_briefs', old = await ctx.d.get(coll, ctx.day);
  if (old && old.by !== 'desk') return { written: false, why: 'kept_' + (old.by || 'mac') };
  if (old && old.by === 'desk' && (TIER_RANK[old.tier] || 0) > (TIER_RANK[f.tier] || 0)) return { written: false, why: 'kept_higher_tier', tier: old.tier };
  const b = MB.shape(f.brief);
  const doc = Object.assign({ day: ctx.day, title: f.title, body: f.body }, b, { by: 'desk', tier: f.tier, createdAt: old && old.createdAt ? old.createdAt : ctx.now, updatedAt: ctx.now });
  await ctx.d.set(coll, ctx.day, doc);
  return { written: true, tier: f.tier };
}
// 读稿：只给 status=final 且到了 visibleAt 的；按读者看得到的账过滤（aud 对应的稿；跨受众不给）
async function readFinal(ctx, q) {
  if (!G.AUDS[q.aud]) return { ok: false, error: '要写明 aud' };
  const fs = await ctx.d.list(I.coll('brief_final', ctx.test), ctx.day);
  const items = fs.filter(f => f.status === 'final' && ctx.now >= f.visibleAt && f.aud === q.aud && (!q.type || f.type === q.type)).map(f => ({ slot: f.slot, type: f.type, aud: f.aud, books: f.books, title: f.title, body: f.body }));
  return { ok: true, day: ctx.day, items };
}
// 通知：07:00 后才可发；只返回该发的清单（接口，不真发）；夜里返回空
async function dueNotices(ctx) {
  if (quiet(ctx.now)) return { ok: true, quiet: true, items: [] };
  const fs = await ctx.d.list(I.coll('brief_final', ctx.test), ctx.day);
  return { ok: true, quiet: false, items: fs.filter(f => f.status === 'final' && ctx.now >= f.visibleAt && !f.notified).map(f => ({ slot: f.slot, aud: f.aud, type: f.type })) };
}
async function markNotified(ctx, slots) {
  for (const s of slots) { const f = await ctx.d.get(I.coll('brief_final', ctx.test), I.idPack(ctx.day, s)); if (f) await ctx.d.set(I.coll('brief_final', ctx.test), I.idPack(ctx.day, s), Object.assign({}, f, { notified: true })); }
}
// 审核查：每份用的哪一档、没用上的原因、事件记录条数
async function statusOf(ctx) {
  const fs = await ctx.d.list(I.coll('brief_final', ctx.test), ctx.day), logs = await ctx.d.list(I.coll('brief_log', ctx.test), ctx.day);
  const count = {}; fs.forEach(f => { count[f.tier] = (count[f.tier] || 0) + 1; });
  return { ok: true, day: ctx.day, slots: fs.map(f => ({ slot: f.slot, tier: f.tier, status: f.status, why: f.why })).sort((a, b) => a.slot.localeCompare(b.slot)), tierCount: count, events: logs.length };
}
module.exports = { MAX_TRIES, attemptsOf, WRITERS, bjHour, bjDay, atBj, quiet, isDate, typesOf, prepDay, pullPacks, acceptPush, reportFail, pickDay, finalizeDay, publishMarket, readFinal, dueNotices, markNotified, statusOf };
