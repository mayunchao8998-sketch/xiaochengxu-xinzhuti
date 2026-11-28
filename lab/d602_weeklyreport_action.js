'use strict';
const assert = require('assert'), { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
async function main() {
  S.users = [{ _id: 'fake-admin', _openid: 'fake-admin-token', name: 'fixture', role: 'admin', status: 'active' },
    { _id: 'fake-unit', _openid: 'fake-unit-token', name: 'fixture-unit', role: 'boss', status: 'active', orgUnit: '集采分公司', phoneVerified: true }];
  S.orders = []; S.prices = []; S.plans = []; S.millstock = [{ _id: 'CONFIG', fundBatches: [] }]; S.weekly_report_snap = [];
  as('fake-admin-token'); // 桩as会补公司和phoneVerified，先完成桩初始化再留读前基线。
  const before = JSON.stringify(S.users);
  const r = await api.main({ action: 'qWeeklyReport', period: { kind: 'week' } });
  assert(r.ok && r.data.ready && r.data.blocks.length === 5, JSON.stringify(r));
  assert(JSON.stringify(S.users) === before, '新读action不能写seenYm');
  as('fake-unit-token'); const u = await api.main({ action: 'qWeeklyReport', period: { kind: 'month' }, scopeKey: 'role:boss' });
  // 2026-10-25 红基线：致红 问094-6-13（用户定 A，10-24）——单位领导本周、本月按本单位实时现算，不再要求封存；上周仍只读封存快照，没封就 WEEK_NOT_SEALED（下面加反证）。
  assert(u.ok && u.data.ready && u.data.snapshotStatus === 'preview_not_sealed' && u.data.trend && u.data.trend.scopeKey === 'unit:集采分公司', JSON.stringify(u));
  const lw = await api.main({ action: 'qWeeklyReport', period: { kind: 'lastWeek' } });
  assert(lw.ok && !lw.data.ready && lw.data.code === 'WEEK_NOT_SEALED', '单位领导上周没封存仍须 WEEK_NOT_SEALED：' + JSON.stringify(lw));
  const cu = await api.main({ action: 'qWeeklyReport', period: { kind: 'custom', start: '2026-10-01', end: '2026-10-07' } });
  assert(!cu.ok && cu.msg === '无权限或不存在', '单位领导自选期间仍须越权拒绝：' + JSON.stringify(cu));
  assert(!S.weekly_report_snap.length, '读取不得自动封存');
  console.log('d602：通过 4、失败 0');
}
main().catch(e => { console.error(e); process.exitCode = 1; });
