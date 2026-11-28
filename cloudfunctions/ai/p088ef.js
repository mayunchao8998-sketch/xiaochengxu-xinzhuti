// 问088 L390/L391/L392/L393/L396/L397（088P-EF 页面路）独立函数块
// 只在 index.js 末尾合并进 ALLOW/NO_QUOTA/HANDLERS，不重排原有代码。
// 写入一律走 deps.aiColl('ai_memory')，按 kind 区分：ldShare 出账稿分享、ldNote 批注、watch 盯的任务、grant/grantLog AI 授权、recapOn 月度回顾开关。
// 全部按 userId（本人 _id）隔离；出账稿相关只给公司领导（含贸易分公司领导）和运维，分公司领导拒。
// 不调模型、不读密钥；月度回顾只出次数，不出钱数。
'use strict';

const MEM = 'ai_memory';
const LD_ROLES = ['boss', 'admin'];
const WATCH_ROLES = ['boss', 'admin', 'sales'];
const GRANT_ROLES = ['keeper', 'purchase', 'sales', 'boss', 'admin'];
const RECAP_ROLES = ['boss', 'sales', 'admin'];   // 10-29 用户令：运维全部功能可用
const GRANT_CATS = ['起草提货计划', '设置提醒', '发送站内通知'];

const ALLOW = {
  ldVersions: LD_ROLES, ldShare: LD_ROLES, ldOpen: LD_ROLES,      // L390 出账稿版本分享
  ldNotes: LD_ROLES, ldNoteAdd: LD_ROLES, ldNoteToAi: LD_ROLES,   // L391 批注线程交给 AI
  watchList: WATCH_ROLES, watchPause: WATCH_ROLES,                // L392 我让 AI 盯的
  grantList: GRANT_ROLES, grantRevoke: GRANT_ROLES,               // L396 AI 授权
  recap: RECAP_ROLES, recapMemOn: RECAP_ROLES                     // L397 月度回顾
};
const NO_QUOTA = Object.keys(ALLOW);
const COLLS = [];

const pad = n => (n < 10 ? '0' : '') + n;
function bjParts(ms) {
  const d = new Date(Number(ms) + 8 * 3600 * 1000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), h: d.getUTCHours(), mi: d.getUTCMinutes() };
}
function mdhm(ms) { const p = bjParts(ms); return pad(p.m) + '-' + pad(p.d) + ' ' + pad(p.h) + ':' + pad(p.mi); }
function md(ms) { const p = bjParts(ms); return pad(p.m) + '-' + pad(p.d); }
function money2(x) {
  const n = Number(x); if (!isFinite(n)) return '';
  const s = Math.abs(n).toFixed(2).split('.');
  return (n < 0 ? '-' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + s[1];
}
const t3 = x => (isFinite(Number(x)) ? Number(x).toFixed(3) : '暂不可用');
const uid = me => String((me && me._id) || '');
const unitDenied = (me, data) => me.role === 'boss' && !!data.unitScope(me);

// L392：盯的任务 → 卡片（纯函数，问 AI 那一路新建盯任务时同样用它出卡）
function watchDoc(w) {
  w = w || {};
  const paused = w.paused === true;
  let cells;
  if (w.type === 'overdue') cells = [{ k: '超时（小时）', v: String(Number(w.hours) || 0) }, { k: '已提醒（次）', v: String(Number(w.fired) || 0) }, { k: '状态', v: paused ? '已暂停' : '盯着' }];
  else if (w.type === 'low') cells = [{ k: '阈值（吨）', v: t3(w.thresholdTons) }, { k: '在库（吨）', v: w.stockTons === undefined || w.stockTons === null ? '暂不可用' : t3(w.stockTons) }, { k: '已触发（次）', v: String(Number(w.fired) || 0) }];
  else cells = [{ k: '周期', v: String(w.cycle || '') }, { k: '时间', v: String(w.time || '') }, { k: '已触发（次）', v: String(Number(w.fired) || 0) }];
  const sub = w.type === 'low' ? '低于 ' + t3(w.thresholdTons) + ' 吨提醒' : String(w.sub || '');
  return { id: String(w._id || ''), type: w.type === 'overdue' || w.type === 'low' ? w.type : 'cycle', title: String(w.title || ''), sub, paused, mark: paused ? '已暂停' : '提醒', btn: paused ? '恢复' : '暂停', cells };
}

// L397：一个月的留痕 → 次数（纯函数，不出钱数）
const STOCK_INT = ['stock', 'getStock'];
const PLAN_INT = ['myPlans', 'getMyPlans', 'planProgress', 'getPlanProgress', 'draftPlan', 'planDraft'];
const UNBILL_INT = ['unbilled', 'getUnbilled'];
const DRAFT_INT = ['draftPlan', 'planDraft'];
function recapOf(logs, watchesThisMonth) {
  let ask = 0, stock = 0, plan = 0, unbill = 0, draftN = 0, exportN = 0;
  (logs || []).forEach(l => {
    if (!l || l.incog === true || l.pending === true) return;
    if (l.action === 'exportTable') { if (l.ok === true) exportN++; return; }
    if (l.action !== 'assistant') return;
    ask++;
    const ints = String(l.intent || '').split(',').map(s => s.trim()).filter(Boolean);
    if (ints.some(i => STOCK_INT.indexOf(i) >= 0)) stock++;
    if (ints.some(i => PLAN_INT.indexOf(i) >= 0)) plan++;
    if (ints.some(i => UNBILL_INT.indexOf(i) >= 0)) unbill++;
    if (ints.some(i => DRAFT_INT.indexOf(i) >= 0)) draftN++;
  });
  const remindN = Number(watchesThisMonth) || 0;
  return {
    cells: [{ k: '提问（次）', v: String(ask) }, { k: 'AI 帮了（件）', v: String(draftN + exportN + remindN) }, { k: '导出（张）', v: String(exportN) }],
    top: [{ k: '查库存（次）', v: String(stock) }, { k: '提计划（次）', v: String(plan) }, { k: '待开票（次）', v: String(unbill) }],
    did: [{ k: '起草提货计划（份）', v: String(draftN) }, { k: '导出表格（张）', v: String(exportN) }, { k: '设置提醒（条）', v: String(remindN) }]
  };
}
function ymOk(ym, nowMs) {
  const p = bjParts(nowMs), cur = p.y * 12 + (p.m - 1);
  const m = /^(\d{4})-(\d{2})$/.exec(String(ym || ''));
  if (!m) return { y: p.y, m: p.m, isCur: true };
  const v = Number(m[1]) * 12 + (Number(m[2]) - 1);
  if (Number(m[2]) < 1 || Number(m[2]) > 12 || v > cur || v < cur - 11) return null;
  return { y: Number(m[1]), m: Number(m[2]), isCur: v === cur, isFirst: v === cur - 11 };
}

// L391：亏损单批注交给 AI——只认正文里出现的、本期亏损单里的单号，按账面成本层算每吨数；认不出就不给数
function lossReply(text, doc, idx) {
  const lo = (doc && doc.risk && Array.isArray(doc.risk.lossOrders)) ? doc.risk.lossOrders : [];
  const hit = lo.filter(x => x && x.code && String(text || '').indexOf(String(x.code)) >= 0)[0];
  const order = hit && idx ? idx[hit.code] : null;
  if (!hit || !order) return null;
  const items = Array.isArray(order.items) ? order.items : [];
  const w = items.reduce((a, x) => a + (Number(x && x.weight) || 0), 0) || Number(order.totalWeight) || 0;
  const sale = items.reduce((a, x) => a + (Number(x && x.saleAmount) || 0), 0);
  if (!(w > 0) || !isFinite(sale)) return null;
  const salePer = sale / w, diffPer = (Number(hit.grossFen) || 0) / 100 / w, costPer = salePer - diffPer;
  return { code: String(hit.code), sale: money2(salePer), cost: money2(costPer), diff: money2(diffPer) };
}

function handlers(deps) {
  const { aiColl, db, data, done, fail } = deps;
  const mem = () => aiColl(MEM);
  async function mine(me, kind, extra) {
    const r = await mem().where(Object.assign({ kind, userId: uid(me) }, extra || {})).limit(100).get();
    return (r && r.data) || [];
  }
  // 问1231-04：三个读接口＋批注按所选账收窄（bookgate.bookRead 判权：越账 deny；自营 role:boss，集采／本部 unit:单位）
  const bkOf = (me, e) => require('./bookgate.js').bookRead(me, e);
  const DENY = '没有权限，请联系运维开通';
  async function snaps(sk) {
    let rows = [];
    try { rows = await data.all('weekly_report_snap', { scopeKey: sk || 'role:boss' }); } catch (e) { return null; }
    return rows.filter(x => x && x.snapshotStatus === 'sealed' && x.period && Array.isArray(x.period.current) && x.period.kind === 'lastWeek');
  }
  async function draftOf(doc, sk) {
    let prev = null, idx = {};
    if (doc && Array.isArray(doc.period && doc.period.compare) && doc.period.compare[0]) prev = await data.sealedWeekBoss(doc.period.compare[0], sk);
    try {
      const codes = new Set(((doc && doc.risk && doc.risk.lossOrders) || []).concat((prev && prev.risk && prev.risk.lossOrders) || []).map(x => x.code));
      if (codes.size) (await data.orders()).forEach(o => { if (o && codes.has(o.code)) idx[o.code] = o; });
    } catch (err) { idx = {}; }
    return require('./ledgerdraft.js').draft(doc, prev, idx);
  }
  function verList(rows) {
    if (!rows || !rows.length) return null;
    const start = rows.map(x => String(x.period.current[0])).sort().pop();
    const vs = rows.filter(x => String(x.period.current[0]) === start).sort((a, b) => Number(b.revision || 0) - Number(a.revision || 0));
    return { start, docs: vs, list: vs.map((x, i) => ({ rev: Number(x.revision || 0), at: (x.resealedAt ? mdhm(x.resealedAt) : String(x.asOfBJ || '').slice(5, 16)) + ' 封存', latest: i === 0 })) };
  }
  const docKey = (start, sk) => (!sk || sk === 'role:boss' ? 'ledger|' : 'ledger|' + sk + '|') + start;   // 自营键不变，老批注照读；别的账各一串

  return {
    ldVersions: async (me, e) => {
      if (unitDenied(me, data)) return fail('没有权限，请联系管理员开通');
      const bk = bkOf(me, e); if (bk.deny) return fail(DENY);
      const v = verList(await snaps(bk.scopeKey));
      if (!v) return done({ status: 'unavailable', list: [] });
      return done({ status: 'ok', start: v.start, list: v.list });
    },
    ldShare: async (me, e) => {
      if (unitDenied(me, data)) return fail('没有权限，请联系管理员开通');
      const bk = bkOf(me, e); if (bk.deny) return fail(DENY);
      const v = verList(await snaps(bk.scopeKey));
      if (!v) return fail('这个功能暂不可用，请稍后再试');
      const latest = e && e.latest === true;
      const rev = latest ? v.list[0].rev : Number(e && e.rev);
      if (!latest && !v.list.some(x => x.rev === rev)) return fail('这个版本找不到了');
      const r = await mem().add({ data: { kind: 'ldShare', userId: uid(me), scopeKey: bk.scopeKey, start: v.start, rev, latest, createdAt: Date.now() } });
      return done({ sid: String((r && r._id) || ''), rev, latest });
    },
    ldOpen: async (me, e) => {
      if (unitDenied(me, data)) return fail('没有权限，请联系管理员开通');
      const sid = String((e && e.sid) || '');
      if (!sid) return fail('分享找不到了');
      const r = await mem().where({ _id: sid, kind: 'ldShare' }).limit(1).get();
      const s = r && r.data && r.data[0];
      if (!s) return fail('分享找不到了');
      const sk = s.scopeKey || 'role:boss';
      if (sk !== 'role:boss') { const bk = bkOf(me, { book: sk.slice(5) }); if (bk.deny || bk.scopeKey !== sk) return fail(DENY); }   // 分享里记的账，打开的人也得有权看
      const rows = (await snaps(sk)) || [];
      const same = rows.filter(x => String(x.period.current[0]) === String(s.start)).sort((a, b) => Number(b.revision || 0) - Number(a.revision || 0));
      const doc = s.latest ? (verList(rows) || { docs: [] }).docs[0] : same.filter(x => Number(x.revision || 0) === Number(s.rev))[0];
      if (!doc) return fail('这个版本找不到了');
      return done(Object.assign(await draftOf(doc, sk), { shared: { rev: Number(doc.revision || 0), latest: s.latest === true } }));
    },
    ldNotes: async (me, e) => {
      if (unitDenied(me, data)) return fail('没有权限，请联系管理员开通');
      const bk = bkOf(me, e); if (bk.deny) return fail(DENY);
      const doc = await data.sealedWeekBoss(undefined, bk.scopeKey);
      if (!doc) return done({ status: 'unavailable', loss: [], drop: [] });
      const r = await mem().where({ kind: 'ldNote', docKey: docKey(doc.period.current[0], bk.scopeKey) }).limit(200).get();
      const rows = ((r && r.data) || []).sort((a, b) => Number(a.at || 0) - Number(b.at || 0)).map(n => ({ id: String(n._id), block: n.block, name: String(n.name || ''), av: String(n.name || '').slice(0, 1), at: mdhm(n.at), text: String(n.text || ''), toAi: n.toAi === true, mine: n.userId === uid(me), ai: n.ai || null }));
      return done({ status: 'ok', loss: rows.filter(x => x.block === 'loss'), drop: rows.filter(x => x.block === 'drop') });
    },
    ldNoteAdd: async (me, e) => {
      if (unitDenied(me, data)) return fail('没有权限，请联系管理员开通');
      const block = e && e.block;
      if (block !== 'loss' && block !== 'drop') return fail('批注位置不对');
      const text = String((e && e.text) || '').trim().slice(0, 200);
      if (!text) return fail('批注是空的');
      const bk = bkOf(me, e); if (bk.deny) return fail(DENY);
      const doc = await data.sealedWeekBoss(undefined, bk.scopeKey);
      if (!doc) return fail('这个功能暂不可用，请稍后再试');
      const row = { kind: 'ldNote', docKey: docKey(doc.period.current[0], bk.scopeKey), block, userId: uid(me), name: String(me.name || me.nickName || ''), text, at: Date.now(), toAi: false };
      const r = await mem().add({ data: row });
      return done({ id: String((r && r._id) || '') });
    },
    ldNoteToAi: async (me, e) => {
      if (unitDenied(me, data)) return fail('没有权限，请联系管理员开通');
      const id = String((e && e.id) || '');
      const bk = bkOf(me, e); if (bk.deny) return fail(DENY);
      const doc = await data.sealedWeekBoss(undefined, bk.scopeKey);
      if (!doc || !id) return fail('这个功能暂不可用，请稍后再试');
      const r = await mem().where({ _id: id, kind: 'ldNote', docKey: docKey(doc.period.current[0], bk.scopeKey) }).limit(1).get();
      const n = r && r.data && r.data[0];
      if (!n) return fail('这条批注找不到了');
      if (n.toAi === true) return done({ id, ai: n.ai || null, again: true });
      const idx = {};
      try {
        const codes = new Set(((doc.risk && doc.risk.lossOrders) || []).map(x => x && x.code));
        if (n.block === 'loss' && codes.size) (await data.orders()).forEach(o => { if (o && codes.has(o.code)) idx[o.code] = o; });
      } catch (err) { /* 读不到订单就不给数 */ }
      const rep = n.block === 'loss' ? lossReply(n.text, doc, idx) : null;
      const ai = rep ? Object.assign({ at: mdhm(Date.now()), text: '按账面成本层核对：' }, rep) : { at: mdhm(Date.now()), text: '没认出本期亏损单的单号，暂不给数。' };
      await mem().where({ _id: id, kind: 'ldNote' }).update({ data: { toAi: true, ai } });
      return done({ id, ai });
    },
    watchList: async (me) => {
      const rows = (await mine(me, 'watch')).sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)).map(watchDoc);
      const on = rows.filter(x => !x.paused), off = rows.filter(x => x.paused);
      const fired = (await mine(me, 'watch')).reduce((a, w) => a + (Number(w.fired) || 0), 0);
      return done({ tiles: [{ k: '盯着', v: String(on.length) }, { k: '已触发', v: String(fired) }, { k: '已暂停', v: String(off.length) }], on, off });
    },
    watchPause: async (me, e) => {
      const id = String((e && e.id) || '');
      if (!id) return fail('这条找不到了');
      const r = await mem().where({ _id: id, kind: 'watch', userId: uid(me) }).update({ data: { paused: !!(e && e.pause) } });
      if (!r || !r.stats || !r.stats.updated) return fail('这条找不到了');
      return done({ id, paused: !!(e && e.pause) });
    },
    grantList: async (me) => {
      const on = (await mine(me, 'grant')).filter(g => GRANT_CATS.indexOf(g.cat) >= 0).sort((a, b) => Number(b.at || 0) - Number(a.at || 0))
        .map(g => ({ cat: g.cat, cells: [{ k: '放行日期', v: md(g.at) }, { k: '已用（次）', v: String(Number(g.used) || 0) }].concat(g.lastAt ? [{ k: '最近使用', v: md(g.lastAt) }] : []) }));   // 问232-⑨：没用过就不出这一格
      const hist = (await mine(me, 'grantLog')).filter(g => GRANT_CATS.indexOf(g.cat) >= 0).sort((a, b) => Number(b.at || 0) - Number(a.at || 0))
        .map(g => ({ cat: g.cat, at: mdhm(g.at), act: g.act === '撤销' ? '撤销' : '放行' }));
      return done({ on, hist });
    },
    grantRevoke: async (me, e) => {
      const cat = String((e && e.cat) || '');
      if (GRANT_CATS.indexOf(cat) < 0) return fail('没有这个类别');
      const r = await mem().where({ kind: 'grant', userId: uid(me), cat }).remove();
      if (!r || !r.stats || !r.stats.removed) return fail('这个类别没有放行');
      await mem().add({ data: { kind: 'grantLog', userId: uid(me), cat, act: '撤销', at: Date.now() } });
      return done({ cat, revoked: true });
    },
    recapMemOn: async (me) => {
      const has = await mine(me, 'recapOn');
      if (!has.length) await mem().add({ data: { kind: 'recapOn', userId: uid(me), at: Date.now() } });
      return done({ on: true });
    },
    recap: async (me, e) => {
      if (e && require('./orgunits.js').isConsignUnit(String(e.book || ''))) return fail('月度回顾的留痕不分账，只在自营账下看，请切回自营账。');   // 问1192-03：ailogs 没有账本字段分不开，点名集采／本部账时不混着给（只严）
      const now = Date.now();
      const ym = ymOk(e && e.ym, now);
      if (!ym) return fail('只能看最近 12 个月');
      const label = ym.y + ' 年 ' + ym.m + ' 月', ymStr = ym.y + '-' + pad(ym.m);
      const nav = { label, ym: ymStr, canNext: !ym.isCur, canPrev: !ym.isFirst };
      if (!(await mine(me, 'recapOn')).length) return done(Object.assign({ off: true }, nav));
      let logs = [];
      try {
        const _ = db().command;
        const r = await aiColl('ailogs').where({ openid: me._openid, day: _.gte(ymStr + '-01').and(_.lte(ymStr + '-31')) }).limit(1000).get();
        logs = ((r && r.data) || []).filter(l => String(l.day || '').slice(0, 7) === ymStr);
      } catch (err) { return fail('现在没能读到，稍后再试。'); }
      const ws = (await mine(me, 'watch')).filter(w => w.createdAt && (bjParts(w.createdAt).y + '-' + pad(bjParts(w.createdAt).m)) === ymStr).length;
      return done(Object.assign({ off: false }, nav, recapOf(logs, ws)));
    }
  };
}

module.exports = { ALLOW, NO_QUOTA, COLLS, GRANT_CATS, handlers, watchDoc, recapOf, lossReply, ymOk };
