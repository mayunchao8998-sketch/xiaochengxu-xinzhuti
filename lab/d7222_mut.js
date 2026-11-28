// -*- coding: utf-8 -*-
// d7222 撤修反证（问1004 W5）：各撤一处修法，正跑的红演练必须转红
require('./d7200_mut').run('d7222', 'd7142_q1004_unit_reviewers_red.js', [
  { file: 'cloudfunctions/api/index.js', from: '(OU.isConsignUnit(unit) ? bookReviewerOk(u, unit) : OU.isFullUnit(u.orgUnit))', to: 'OU.isFullUnit(u.orgUnit)', alone: true, why: 'unitReviewers 撤账本收口' }
]);
