'use strict';
// 索引必须沿用实际接口的独立复核、冻结和类型闸；不能给必定被拒的“待我办”。
const assert = require('assert');
const { createService } = require('../cloudfunctions/api/unitstock');
const noRead = () => { throw Error('只读投影不应访问库'); };
const svc = createService({ db: { collection: noRead, runTransaction: noRead }, isActive: () => true, idsOf: me => [me._openid, ...(me.retiredOpenids || [])],
  isTop: me => me.role === 'boss' && me.orgUnit === '公司领导', authorizedUnits: () => [],
  canReviewUnit: () => true, normDrvPhone: noRead, badDrvPhone: noRead, wxFilesOk: noRead, now: noRead,
  bjDay: noRead, nextCode: noRead, maskText: noRead, maskPhone: noRead, canFullPii: noRead });
const boss = { role: 'boss', orgUnit: '公司领导', _openid: 'FAKE_BOSS', retiredOpenids: ['FAKE_OLD_BOSS'] };
const keeper = { role: 'keeper', _openid: 'FAKE_KEEPER' };
const diff = { _id: 'usd_FAKE', unit: '贸易分公司', status: 'review', kind: '现场异常',
  frozen: { pieces: 0, weight: 0 }, by: 'FAKE_REPORTER', resolveBy: 'FAKE_RESOLVER', proposedIds: ['FAKE_RESOLVER'] };
let bad = 0;
function check(name, me, obj, action, want) {
  const row = svc.taskProjection(me, 'diffs', obj);
  const got = !!row && row.actions.includes(action);
  console.log((got === want ? 'PASS ' : 'FAIL ') + name + ' got=' + got + ' want=' + want);
  if (got !== want) bad++;
}
check('独立公司领导可复核', boss, diff, 'reviewUnitDiff', true);
check('原报告人不能复核自己', boss, { ...diff, by: 'FAKE_BOSS' }, 'reviewUnitDiff', false);
check('历史身份原处理人不能复核自己', boss, { ...diff, proposedIds: ['FAKE_OLD_BOSS'] }, 'reviewUnitDiff', false);
check('非零冻结契约未定不能伪装可执行', boss, { ...diff, frozen: { pieces: 1, weight: 0 } }, 'reviewUnitDiff', false);
check('未知类型不能伪装可执行', boss, { ...diff, kind: 'FAKE_UNKNOWN' }, 'reviewUnitDiff', false);
check('库管可提交已有现场异常', keeper, { ...diff, status: 'open' }, 'resolveUnitDiff', true);
check('库管不处理契约未定非零冻结', keeper, { ...diff, status: 'open', frozen: { pieces: 0, weight: 1 } }, 'resolveUnitDiff', false);
assert.strictEqual(bad, 0, '任务索引与实际接口授权不一致 ' + bad + ' 处');
console.log('d714 passed 7');
