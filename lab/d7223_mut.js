// -*- coding: utf-8 -*-
// d7223 撤修反证（问1004 W5）：各撤一处修法，正跑的红演练必须转红
require('./d7200_mut').run('d7223', 'd7143_q1004_boss_signers_red.js', [
  { file: 'cloudfunctions/api/index.js', from: 'bookU ? all.filter(u => bookReviewerOk(u, unit)) :', to: 'bookU ? all.filter(u => OU.isFullUnit(u.orgUnit)) :', alone: true, why: 'bossSigners 撤账本收口' }
]);
