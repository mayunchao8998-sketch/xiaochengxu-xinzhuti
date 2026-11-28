// -*- coding: utf-8 -*-
// d7249 撤修反证：撤掉 qUnitWeek 空单位领导闸 → 回包带自营规格，d7249 红
require('./d7200_mut').run('d7249', 'd7249_q1004_empty_boss_unitweek.js', [
  { file: 'cloudfunctions/api/index.js', from: "&& unit) || emptyUnitBoss(me)) return fail(NOPE_MSG);   // 2026-10-30 问199 戊7   // 问1004-43", to: "&& unit)) return fail(NOPE_MSG);   // 2026-10-30 问199 戊7   // 问1004-43", alone: true, why: 'qUnitWeek 不拦空单位领导' }
]);
