// -*- coding: utf-8 -*-
// d7203 撤修反证：三处读口分账各撤一处都得红
require('./d7200_mut').run('d7203', 'd7203_q1004_read_book_split.js', [
  { file: 'cloudfunctions/api/index.js', from: "\n      .match(bookStockQ(me))   // 问1004-09（问1052-19 补编号）", to: "", alone: true, why: 'qGuestQuotes 撤分账' },
  { file: 'cloudfunctions/api/index.js', from: "\n    .match(bookStockQ(me))   // 问1004-09（问1052-19 补编号）", to: "", alone: true, why: 'qPublicStock 撤分账' },
  { file: 'cloudfunctions/api/index.js', from: "if (cu) extOwnerG = cu; }", to: "}", alone: true, why: 'qGuestStock 撤分账' }
]);
