// 2026-10-24 问094-6-24：亏损风险 / 台账草稿 / 提醒趋势 三块原来只认封存周报快照（上周），本周、本月、自选没有数。
//   这里按所选期间现算一份公司级「实时快照」（与 api 封存同一个 weeklyreport.build：同一套 FIFO、同一份 risk／rtrend 事实），
//   交给原有纯函数算；封存路径一字不变。实时快照只在本进程内由本文件造出（WeakSet 登记），库里读出来的、前端传来的都不算——
//   所以 isLive 为真才放行，没有「自称实时」的口子。只给公司级（调用方已挡分公司／科室领导，本文件再挡一次）。不写库、不扣额度。
'use strict';
const WR = require('./weeklyreport.js');
const WS = require('./weekly_sources.js');
const MADE = new WeakSet();
const KINDS = ['week', 'month', 'custom'];
function isLive(doc) {
  return !!doc && typeof doc === 'object' && MADE.has(doc) && doc.live === true && doc.snapshotStatus === 'preview_not_sealed' && doc.scopeKey === 'role:boss'
    && !!doc.period && KINDS.indexOf(doc.period.kind) >= 0 && typeof doc.sourceHash === 'string' && doc.sourceHash.length === 64;
}
// 封存周报（公司级，上周）或本进程造的实时快照，才算「快照可用」
// 问1231-01：集采、本部各封一份上周快照（scopeKey unit:<单位>），按所选账读时认；实时现算仍只有公司级（isLive 的 scopeKey 恒 role:boss）
const BOOK_SCOPES = require('./orgunits.js').CONSIGN_UNITS.map(u => 'unit:' + u);
function snapOk(doc) {
  if (!doc || typeof doc !== 'object' || (doc.scopeKey !== 'role:boss' && !BOOK_SCOPES.includes(doc.scopeKey)) || !doc.ready || !doc.complete || !doc.period) return false;
  if (isLive(doc)) return doc.scopeKey === 'role:boss';
  return doc.snapshotStatus === 'sealed' && doc.period.kind === 'lastWeek';
}
function wantsLive(period) { return !!period && typeof period === 'object' && period.kind !== undefined && period.kind !== 'lastWeek'; }
// o：{ me, data, today, asOfMs, loadSources? }；读不全、期间不对、不是公司级 → null（调用方写「暂不可用」，不回落别的数）
async function liveBoss(period, o) {
  const x = o || {}, me = x.me || {};
  if (!(me.role === 'admin' || (me.role === 'boss' && !x.data.unitScope(me)))) return null;
  if (!period || KINDS.indexOf(period.kind) < 0) return null;
  const p = period.kind === 'custom' ? { kind: 'custom', start: period.start, end: period.end } : { kind: period.kind };
  try { WR.periods(p, x.today); } catch (e) { return null; }
  let sources;
  try {
    sources = typeof x.loadSources === 'function' ? await x.loadSources() : await WS.load({
      db: require('wx-server-sdk').database(), stableJson: JSON.stringify, cacheMs: 180000,
      readAll: async (c, w, opt) => ({ data: await x.data.all(c, w, opt && opt.field, true) })
    });
  } catch (e) { return null; }
  const r = WR.build({ sources, today: x.today, asOfMs: x.asOfMs, period: p, approvalHours: WR.APPROVAL_HOURS });
  if (!r || !r.ready || !r.complete || r.scopeKey !== 'role:boss') return null;
  delete r.badOrders; delete r.badRows;
  r.live = true;
  MADE.add(r);
  return isLive(r) ? r : null;
}
// 2026-10-31 问205-03：运营报告文字三段用——任意可导出期间（上周、上月、本月至今、自选）现算公司级快照＋扩展表；只给公司领导（无单位范围）与运维，其余 null
const OPR_KINDS = ['lastWeek', 'lastMonth', 'month', 'custom'];
async function oprDoc(period, o) {
  const x = o || {}, me = x.me || {};
  if (!(me.role === 'admin' || (me.role === 'boss' && !x.data.unitScope(me)))) return null;
  if (!period || OPR_KINDS.indexOf(period.kind) < 0) return null;
  const p = period.kind === 'custom' ? { kind: 'custom', start: period.start, end: period.end } : { kind: period.kind };
  try { WR.periods(p, x.today); } catch (e) { return null; }
  let sources;
  try {
    sources = typeof x.loadSources === 'function' ? await x.loadSources() : await WS.load({
      db: require('wx-server-sdk').database(), stableJson: JSON.stringify, cacheMs: 180000,
      readAll: async (c, w, opt) => ({ data: await x.data.all(c, w, opt && opt.field, true) })
    });
  } catch (e) { return null; }
  const r = WR.build({ sources, today: x.today, asOfMs: x.asOfMs, period: p, approvalHours: WR.APPROVAL_HOURS });
  if (!r || !r.ready || !r.complete || r.scopeKey !== 'role:boss') return null;
  const ext = WR.reportExt({ sources, period: p, today: x.today });
  if (!ext || ext.ver === undefined) return null;
  delete r.badOrders; delete r.badRows;
  return { doc: r, ext };
}
module.exports = { oprDoc, liveBoss, isLive, snapOk, wantsLive, KINDS };
