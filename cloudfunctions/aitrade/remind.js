// AI 贸易 · G22～G29 趋势提醒推送（2026-10-16）：把 ai/remind_trend.js 的「今天先办」候选接到 aitrade 站外通道（notify.enqueueRemind）。
// 只给公司领导（boss 且无单位范围）和运维（admin）；每人每天最多 3 条与任务通知合计（remind_trend.schedule 先按已发条数裁，notify.processOne 发送前再核）；
// 22:00～7:00 不入队（schedule 返回空）、不发（processOne 再顺延）。规则全在 runtime/remind_trend.js（ai/ 正本的副本），这里只读数据、不写业务集合。
// 门槛读 aiconfig/CONFIG.remind（g22_ 前缀），读不到用默认。读失败的数据源该节暂不可用，不编。
'use strict';
const store = require('./store');
const source = require('./source');
const notify = require('./notify');
const recipients = require('./recipients');
const RT = require('./runtime/remind_trend.js');
const OU = require('./runtime/orgunits.js');
const CC = require('./runtime/custcredit.js');
const { bjDay } = require('./runtime/bjday.js');

const PAGE_MAX = 300;   // 单个集合最多翻 300 页（3 万行），超了按读不到处理
async function pageAll(coll, where) {
  const out = []; let after = '';
  for (let i = 0; i < PAGE_MAX; i++) {
    const rows = await store.biz.page(coll, where, after, 100);
    out.push.apply(out, rows);
    if (rows.length < 100) return out;
    after = rows[rows.length - 1]._id;
  }
  throw new Error('REMIND_SOURCE_OVER_LIMIT');
}
async function sealedBoss(scopeKey) {   // 问1297-12：不传＝山晋自营（role:boss）；集采、本部传 unit:<本单位>，各读各本账的封存快照
  let rows; try { rows = await pageAll('weekly_report_snap', { scopeKey: scopeKey || 'role:boss' }); } catch (e) { return null; }
  const ok = rows.filter(x => x && x.snapshotStatus === 'sealed' && x.period && Array.isArray(x.period.current) && x.period.kind === 'lastWeek');
  ok.sort((a, b) => String(b.period.current[0]).localeCompare(String(a.period.current[0])) || Number(b.revision || 0) - Number(a.revision || 0));
  return ok[0] || null;
}
async function creditOf() {
  try {
    const rows = await pageAll('cust_credit_ledger', {});
    if (!rows.length) return [];
    const by = {}; rows.filter(r => r && !r.stockOwner).forEach(r => { (by[r.companyKey] || (by[r.companyKey] = [])).push(r); });   // 问1297-12：自营额度流水只算自营，带货主（集采、本部）的流水不并进山晋
    const nm = {}; (await pageAll('users', { role: 'guest' })).forEach(u => { const c = String(u.company || '').trim(), k = u.companyKey || c; if (c && k && !nm[k]) nm[k] = c; });
    return Object.keys(by).map(k => { const sm = CC.summarize(by[k], k); return { name: nm[k] || '', prepaidFen: sm.prepaidFen, occupiedFen: sm.occupiedFen, state: nm[k] ? sm.state : 'unknown' }; });
  } catch (e) { return null; }
}
async function ordersOf(cfg, book) {   // book 不传＝自营；传集采分公司／物资贸易总部＝只取该本账的单
  try { const r = await source.readAll('orders', {}, Object.assign({ maxRows: (cfg && cfg.sourceMaxRows) || 20000 }, typeof book === 'string' ? { book: book } : {})); return r && r.complete ? r.rows : null; } catch (e) { return null; }
}
async function remindCfgOf() {
  try { const d = await store.biz.findOne('aiconfig', { _id: 'CONFIG' }); return (d && d.remind) || null; } catch (e) { return null; }
}
async function sentTodayOf(userId, day) {
  const r = await store.trade('ai_trade_outbox').where({ userId: userId, kind: 'notify', sentDay: day }).count();
  return Number(r && r.total) || 0;
}
// 收件人：公司领导（boss 无单位范围）和运维（admin），在岗、没退出登录
async function recipientsOf() {
  const out = [];
  for (const role of ['boss', 'admin']) {
    const rows = await pageAll('users', { role: role });
    rows.forEach(u => { if (u && u.demo !== true && u.status === 'active' && u.loggedOut !== true && RT.roleSee(role, recipients.unitBoss(u))) out.push({ userId: u._id, role: role }); });
  }
  // 问1297-12：集采、本部的领导按本单位那本账收（book＝本单位名）；运维、山晋公司领导照旧
  const bossRows = await pageAll('users', { role: 'boss' });
  bossRows.forEach(u => { if (u && u.demo !== true && u.status === 'active' && u.loggedOut !== true && OU.isConsignUnit(String(u.orgUnit || ''))) out.push({ userId: u._id, role: 'boss', book: String(u.orgUnit) }); });
  return out;
}

// G22～G29 候选（审核裁定 c：推送统一走 tick 的 remind kind／remind_scan.produce，这里只负责产出候选，不自己排队）。
// 返回 { users, items:[{ userId, role, key, mag, id, content }] }；key 即卡片 key（G22 起，与 G15～G20 不撞；api 扫描项带 api| 前缀），内容指纹同一套算法（remind_scan.contentOf）。
async function collect(cfg, deps) {
  const d = deps || {}, now = d.now || Date.now(), day = bjDay(now), hour = new Date(now + 8 * 3600000).getUTCHours();
  const to = await recipientsOf();
  if (!to.length) return { users: 0, items: [], skipped: 'NO_RECIPIENT' };
  const [doc, orders, credit, rcfg] = [await sealedBoss(), await ordersOf(cfg), await creditOf(), await remindCfgOf()];
  const bookData = {};   // 本账数据按单位只读一次；额度（G25）按「额度只给两类领导和运维」不给两单位领导，传 null＝暂不可用
  for (const b of OU.CONSIGN_UNITS) if (to.some(t => t.book === b)) bookData[b] = { doc: await sealedBoss('unit:' + b), orders: await ordersOf(cfg, b) };
  const { contentOf } = require('./remind_scan');
  const items = [];
  for (const t of to) {
    const sentToday = await sentTodayOf(t.userId, day);
    const bd = t.book ? bookData[t.book] : null;
    const sv = bd ? RT.serve(bd.doc, { orders: bd.orders, today: day, cfg: rcfg, credit: null, hour: hour, sentToday: sentToday, book: t.book }) : RT.serve(doc, { orders: orders, today: day, cfg: rcfg, credit: credit, hour: hour, sentToday: sentToday });
    ((sv.proactive && sv.proactive.cards) || []).filter(c => c && c.key).forEach(c => items.push({ userId: t.userId, role: t.role, key: String(c.key), mag: Number.isFinite(c.mag) ? c.mag : 0, id: String(c.id || c.key).toUpperCase(), content: contentOf(c) }));
  }
  return { users: to.length, items: items };
}
// 单独跑（演练用）：候选 → 同一套内容去重 → notify.enqueueRemind。线上不走这里，走 tick remind kind。
async function run(cfg, deps) {
  const d = deps || {}, now = d.now || Date.now();
  const c = await collect(cfg, d);
  if (!c.items.length) return { users: c.users, enqueued: 0, skipped: c.skipped };
  const seen = {}, items = c.items.filter(it => { const k = it.userId + '|' + it.content; return seen[k] ? false : (seen[k] = true); });
  const r = await notify.enqueueRemind(items, cfg, { appid: d.appid, now: now });
  return { users: c.users, enqueued: r.filter(x => x.state !== 'exists').length };
}
module.exports = { collect: collect, run: run, recipientsOf: recipientsOf, sealedBoss: sealedBoss };
