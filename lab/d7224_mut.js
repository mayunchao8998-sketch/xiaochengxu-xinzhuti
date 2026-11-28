// -*- coding: utf-8 -*-
// d7224 撤修反证
require('./d7200_mut').run('d7224', 'd7224_q1004_weekly_delayed_book.js', [
  { file: 'cloudfunctions/api/weeklyreport.js', from: "p.status === 'pending' && inBk(p, bkOf(q.sources)) && (!inScope", to: "p.status === 'pending' && (!inScope", alone: true, why: 'api 副本撤' },
  { file: 'cloudfunctions/ai/weeklyreport.js', from: "p.status === 'pending' && inBk(p, bkOf(q.sources)) && (!inScope", to: "p.status === 'pending' && (!inScope", alone: true, why: 'ai 副本撤' }
]);
