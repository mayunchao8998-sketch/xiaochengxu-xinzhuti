// -*- coding: utf-8 -*-
// d7243 撤修反证
require('./d7200_mut').run('d7243', 'd7243_q1004_recon_exc_book.js', [
  { file: 'cloudfunctions/api/index.js', from: "    open = await reconDropBook(open, '集采分公司');", to: "", alone: true, why: '读口撤' },
  { file: 'cloudfunctions/api/index.js', from: "if (ex0 && (await reconDropBook([ex0], '集采分公司')).length === 0) return fail(NOPE_MSG);", to: "", alone: true, why: '处理口撤' }
]);
