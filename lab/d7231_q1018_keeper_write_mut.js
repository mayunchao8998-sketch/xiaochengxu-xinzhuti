// -*- coding: utf-8 -*-
// d7231 · 问1018 补 注册库管写口按账本拦的撤修反证：d7110（markPlanExported／reviewRetake）、d7116（carMedia）各撤一处必须红
'use strict';
const F = 'cloudfunctions/api/index.js';
const run = (drill, muts) => require('child_process').spawnSync('node', [__filename, drill, JSON.stringify(muts)], { encoding: 'utf8' });
if (process.argv[2]) { require('./d7200_mut').run('d7231/' + process.argv[2], process.argv[2], JSON.parse(process.argv[3])); }
else {
  const cp = require('child_process'); let bad = 0;
  const jobs = [
    ['d7110_q1004_red_keeper_write.js', [
      { file: F, from: "防探号\n  if (keeperBookDenied(me, ord, true) || !bookLegalDoc(ord)) return fail(NOPE_MSG);", to: "防探号\n  if (!bookLegalDoc(ord)) return fail(NOPE_MSG);", alone: true, why: 'markPlanExported 撤账本拦' },
      { file: F, from: "同一句\n  if (keeperBookDenied(me, o, true) || !bookLegalDoc(o)) return fail(NOPE_MSG);", to: "同一句\n  if (!bookLegalDoc(o)) return fail(NOPE_MSG);", alone: true, why: 'reviewRetake 撤账本拦' }]],
    ['d7116_q1004_red_files.js', [
      { file: F, from: "if (!salesMayEdit(me, order)) return fail(NOPE_MSG);\n  if (keeperBookDenied(me, order, true) || !bookLegalDoc(order)) return fail(NOPE_MSG);", to: "if (!salesMayEdit(me, order)) return fail(NOPE_MSG);\n  if (!bookLegalDoc(order)) return fail(NOPE_MSG);", alone: true, why: 'carMedia 撤账本拦' }]],
  ];
  for (const [d, m] of jobs) { const r = cp.spawnSync('node', [__filename, d, JSON.stringify(m)], { encoding: 'utf8', timeout: 290000 }); const t = (r.stdout || '').trim().split('\n'); console.log(t.slice(-4).join('\n')); if (r.status !== 0) bad++; }
  console.log(bad ? 'd7231 未通过：' + bad + ' 项失败' : 'd7231 全部通过：3 处撤修均变红');
  process.exit(bad ? 1 : 0);
}
