// 周报封存写库（只在 api 侧）：计算全在 weeklyreport.js（api、ai 两边逐字节相同，不含任何写库代码），这里只放封存。
// 2026-10-24 问094-6-26：原先在 weeklyreport.js 里的 sealSnapshot／sealLastFullWeek 挪到这里，ai 云函数不拿这个文件。
const crypto = require('crypto');
const W = require('./weeklyreport');
const OU = require('./orgunits');
const RT = require('./remind_trend');
const { addDays } = require('./bjday');
const { bookSources, build, periods, comparisonSealed, takeBad, COLL, TREND_WEEKS, BAD_MAX, RISK_VER } = W;
// 仅给内部封存任务调用。add唯一键，不用set/update覆盖；读接口不得调用。
async function sealSnapshot(db, report, scopeKey, revision) {
  if (!report || !report.ready || !report.complete || report.scopeKey !== scopeKey || (report.period.kind !== 'lastWeek' && report.period.kind !== 'lastMonth') || !Number.isSafeInteger(revision) || revision < 1 || typeof scopeKey !== 'string' || !scopeKey) throw Error('SNAPSHOT_NOT_READY');
  const id = crypto.createHash('sha256').update([scopeKey, report.period.current.join('|'), report.calculationVersion, revision].join('|')).digest('hex');
  const data = JSON.parse(JSON.stringify(Object.assign({}, report, { _id: id, scopeKey, revision, snapshotStatus: 'sealed' })));
  data.snapshotHash = crypto.createHash('sha256').update(JSON.stringify(data)).digest('hex');
  try { await db.collection(COLL).add({ data }); }
  catch (err) {
    if (!(err && Number(err.errCode) === -502001)) throw err;
    const r = await db.collection(COLL).doc(id).get();
    if (!r || !r.data || r.data.snapshotHash !== data.snapshotHash) throw Error('SNAPSHOT_CONFLICT');
  }
  return { id, revision };
}
// 2026-10-12 补封走势：线上封存集合是空的（封存只封刚过完的一周、从不往回补），8 周走势全缺。
//   补封＝同一个定时入口顺带把走势窗口内缺的周从旧到新补上，已有的不动；口径是「按现在的单据重算的历史」（单据按业务日截到那周周日，
//   后来作废／订正的单按现状算），封存时写 backfill 标记；现状字段还原不了的（未结清金额、额度、等审批、待结算单）不封进去。
//   一次运行有时间预算（api 的 timeout 是 20 秒）：超预算就停，剩下的周下次（次日 02:15）接着补；上周本身仍先封、不受影响。
const BACKFILL_BUDGET_MS = 10000;
const BACKFILL_DROP = ['SALE_SETTLEMENT_PENDING', 'APPROVAL_DELAYED', 'FUND_LIMIT_UNKNOWN'];
function backfillScrub(report, atMs) {
  const inv = Object.assign({}, report.inventory, { receivableFen: null, fundLimitFen: null, fundOccupancyPct: null });
  return Object.assign({}, report, { risk: { ver: RISK_VER, status: 'unavailable', reasons: ['BACKFILL'] }, rtrend: { ver: RT.VER, status: 'unavailable', reasons: ['BACKFILL'] }, inventory: inv, bottlenecks: report.bottlenecks.filter(b => !BACKFILL_DROP.includes(b.code)),
    backfill: { basis: 'recomputed_from_current_sources', atMs, notRestored: ['receivableFen', 'fundLimitFen', 'fundOccupancyPct', 'SALE_SETTLEMENT_PENDING', 'APPROVAL_DELAYED'] } });
}
// 已验的内部定时来源才能由api调用；此函数不接前端action/角色，绝不封存一半读取。
async function sealLastFullWeek(db, deps) {
  const d = deps || {}, clock = typeof d.now === 'function' ? d.now : Date.now, t0 = clock(), week = periods({ kind: 'lastWeek' }, d.today).current;
  const sources = await d.loadSources();
  if (['orders', 'prices', 'plans', 'users', 'millstock'].some(k => !sources[k] || !sources[k].complete || !sources[k].stable)) return { ready: false, code: 'SOURCE_INCOMPLETE', sealed: 0 };
  const units = [...new Set(sources.users.rows.filter(u => u && u.status === 'active' && u.role === 'boss' && OU.ORG_UNITS.includes(u.orgUnit) && !OU.isFullUnit(u.orgUnit)).map(u => u.orgUnit))].sort();
  // 问1192-04：集采、本部两本账不论有没有单位领导在册都封一份（自营＝role:boss）；单位领导所在单位仍照旧各封
  const scopes = ['role:boss'].concat([...new Set(units.concat(OU.CONSIGN_UNITS))].sort().map(u => 'unit:' + u));
  let sealed = 0, existed = 0; const blocked = []; const badAll = new Set();
  for (const scope of scopes) {
    if (await d.readSnapshot(scope, week)) { existed++; continue; }
    const unit = scope.startsWith('unit:') ? scope.slice(5) : null;
    const comparisonSnapshot = await comparisonSealed(d.readSnapshot, scope, periods({ kind: 'lastWeek' }, d.today).compare);   // 2026-10-09 D：比较期止日用上一周的封存点
    const report = build({ sources: unit ? bookSources(sources, unit) : sources, today: d.today, asOfMs: d.asOfMs, period: { kind: 'lastWeek' }, scopeKey: scope,
      inScope: unit ? o => o.orgUnit === unit : undefined, approvalHours: d.approvalHours, comparisonSnapshot });
    if (!report.ready) { blocked.push({ scopeKey: scope, code: report.code }); continue; }
    delete report.lossOrders;   // N21：逐单亏损清单只给实时页，不进封存快照
    delete report.detail;   // 问094-8-03：半屏明细只给实时页
    takeBad(report).forEach(c => badAll.add(c));   // W2：坏单号不进封存快照，只交运维
    await sealSnapshot(db, report, scope, 1); sealed++;
  }
  // 补封走势窗口里更早的 TREND_WEEKS-1 周：从旧到新（后一周的比较期止日读到刚补好的前一周）、整周所有范围补完再进下一周；sources 沿用上面这一份
  const budget = Number.isFinite(d.budgetMs) ? d.budgetMs : BACKFILL_BUDGET_MS;
  let backfilled = 0, deferred = false;
  weeks: for (let i = TREND_WEEKS - 1; i >= 1; i--) {
    const w = [addDays(week[0], -7 * i), addDays(week[1], -7 * i)], wToday = addDays(w[1], 1);   // 以那周的下周一当 today，build 的 lastWeek 正好是那一周
    for (const scope of scopes) {
      if (await d.readSnapshot(scope, w)) continue;
      if (clock() - t0 > budget) { deferred = true; break weeks; }
      const unit = scope.startsWith('unit:') ? scope.slice(5) : null;
      const comparisonSnapshot = await comparisonSealed(d.readSnapshot, scope, periods({ kind: 'lastWeek' }, wToday).compare);
      const report = build({ sources: unit ? bookSources(sources, unit) : sources, today: wToday, asOfMs: d.asOfMs, period: { kind: 'lastWeek' }, scopeKey: scope,
        inScope: unit ? o => o.orgUnit === unit : undefined, comparisonSnapshot });   // 不传 approvalHours：等审批超时按「现在」算，还原不了历史
      if (!report.ready) { blocked.push({ scopeKey: scope, week: w, code: report.code }); continue; }
      takeBad(report); delete report.lossOrders; delete report.detail;
      try { await sealSnapshot(db, backfillScrub(report, d.asOfMs), scope, 1); backfilled++; }
      catch (e) { blocked.push({ scopeKey: scope, week: w, code: String((e && e.message) || e) }); }
    }
  }
  if (badAll.size && typeof d.reportBad === 'function') { try { await d.reportBad([...badAll].slice(0, BAD_MAX)); } catch (e) { /* 记不上不影响封存 */ } }
  return { ready: !blocked.length, sealed, existed, backfilled, backfillDeferred: deferred, blocked };
}

// 问205-01：每月 1 号 02:15 封上一个完整自然月（公司级 role:boss 一份；单位领导版不读月快照，不封）。
//   只封不补：已有就不动（existed）；读不全不封。封存内容同周报（不带逐单亏损、半屏明细、坏单号）。
async function sealLastMonth(db, deps) {
  const d = deps || {}, period = periods({ kind: 'lastMonth' }, d.today), month = period.current;
  if (String(d.today).slice(8, 10) !== '01') return { ready: true, skipped: 'NOT_FIRST_DAY', sealed: 0 };
  const sources = await d.loadSources();
  if (['orders', 'prices', 'plans', 'users', 'millstock'].some(k => !sources[k] || !sources[k].complete || !sources[k].stable)) return { ready: false, code: 'SOURCE_INCOMPLETE', sealed: 0 };
  if (await d.readSnapshot('role:boss', month)) return { ready: true, sealed: 0, existed: 1 };
  const report = build({ sources, today: d.today, asOfMs: d.asOfMs, period: { kind: 'lastMonth' }, scopeKey: 'role:boss', approvalHours: d.approvalHours });
  if (!report.ready) return { ready: false, code: report.code, sealed: 0 };
  delete report.lossOrders; delete report.detail;
  const bad = takeBad(report);
  await sealSnapshot(db, report, 'role:boss', 1);
  if (bad.length && typeof d.reportBad === 'function') { try { await d.reportBad(bad.slice(0, BAD_MAX)); } catch (e) { /* 记不上不影响封存 */ } }
  return { ready: true, sealed: 1, existed: 0 };
}
module.exports = { sealSnapshot, sealLastFullWeek, sealLastMonth };
