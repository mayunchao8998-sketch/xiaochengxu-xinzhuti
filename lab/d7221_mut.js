// -*- coding: utf-8 -*-
// d7221 撤修反证（问1004 W5）：各撤一处修法，正跑的红演练必须转红
require('./d7200_mut').run('d7221', 'd7141_q1004_aged_push_red.js', [
  { file: 'cloudfunctions/api/index.js', from: "      if ((role === 'purchase' || role === 'keeper') && OU.isConsignUnit(String(u.orgUnit || ''))) return;   // 问1004-99：集采、本部的库管同物采，不收自营压库\n", to: '', alone: true, why: 'agedSweep 撤物采分账' },
  { file: 'cloudfunctions/api/index.js', from: "if (role === 'boss' && ['公司领导', '贸易分公司'].indexOf(String(u.orgUnit || '')) < 0) return;", to: "if (role === 'boss' && !OU.isFullUnit(u.orgUnit)) return;", alone: true, why: 'agedSweep 撤领导收口' }
]);
