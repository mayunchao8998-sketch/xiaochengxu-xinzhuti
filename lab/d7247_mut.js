// -*- coding: utf-8 -*-
// d7247 撤修反证
require('./d7200_mut').run('d7247', 'd7247_q1004_consign_units_const.js', [
  { file: 'cloudfunctions/api/index.js', from: "const BOOK_UNITS = OU.CONSIGN_UNITS.slice();", to: "const BOOK_UNITS = ['集采分公司', '物资贸易总部'];", alone: true, why: 'BOOK_UNITS 改回手写' },
  { file: 'cloudfunctions/ai/whfilter.js', from: "const CONSIGN = require('./orgunits.js').CONSIGN_UNITS.slice();", to: "const CONSIGN = ['集采分公司', '物资贸易总部'];", alone: true, why: 'whfilter 改回手写' }
]);
