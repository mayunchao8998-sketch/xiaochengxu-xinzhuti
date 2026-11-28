// -*- coding: utf-8 -*-
// d6009 · 问649 · 从 ai_traces 导出文件抽考卷（只读导出文件，不连云）
//   1 只取近 14 天；客户行不抽；快捷问、太短的问不抽
//   2 按 book×岗位分桶，桶内同问法去重、一人一桶一题
//   3 固定种子：同输入同种子 → 同一份卷；换种子 → 可以不同
//   4 留出约 10%，且由问法指纹决定（同一问法永远同一边）
//   5 标准答案来自问239 解题单（expect.tools 有值）；解不出的行跳过（缺工具，计 noPlan）
// 反证：①撤时间窗 → 1 红；②撤一人一题 → 2 红；③种子写死随机 → 3 红
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6009_q650_trace_sample.js
const H = require('./_q650');
const SM = require('./aieval/trace_sample.js');
const DAY = 86400000, now = Date.parse('2026-11-07T04:00:00Z');
const Qs = ['最近出了多少货', '本月发了多少吨', '上个月毛利多少', '今天入库多少', '本月出库吨数'];
(async () => {
  const rows = [];
  Qs.forEach((q, i) => ['山晋', '集采'].forEach(b => ['sales', 'boss'].forEach(ro => rows.push(H.mk({ id: `R${i}${b}${ro}`, book: b, role: ro, q: q + (i % 2 ? '呢' : ''), openid: 'u-' + b + ro + i, ts: now - (i + 1) * DAY, day: '2026-11-0' + (6 - i) })))));
  rows.push(H.mk({ id: 'OLD', book: '山晋', role: 'sales', q: '三十天前出了多少货', ts: now - 30 * DAY }));
  rows.push(H.mk({ id: 'GUEST', book: 'guest', role: 'guest', co: '甲家', q: '客户问最近出了多少货', ts: now - DAY }));
  rows.push(H.mk({ id: 'QUICK', book: '山晋', role: 'sales', q: '最近出了多少货快捷', ts: now - DAY, flags: { quick: true } }));
  rows.push(H.mk({ id: 'SHORT', book: '山晋', role: 'sales', q: '你好', ts: now - DAY }));
  rows.push(H.mk({ id: 'NOPLAN', book: '山晋', role: 'sales', q: '今天天气怎么样呀', ts: now - DAY }));
  const R = SM.sample(rows, { now, seed: 'k', n: 3 });
  const ids = R.paper.map(x => x.from);
  H.ok(['OLD', 'GUEST', 'QUICK', 'SHORT'].every(x => ids.indexOf(x) < 0) && R.skipped.old >= 1 && R.skipped.guest >= 1, '1 超窗口、客户、快捷、太短的都不抽');
  const keys = {}; R.paper.forEach(x => { (keys[x.book + '|' + x.role] = keys[x.book + '|' + x.role] || []).push(x); });
  const rows2 = rows.map(r => Object.assign({}, r)); rows2.forEach(r => { if (/^R/.test(r._id)) r.uk = r.book + r.role; });
  const R2 = SM.sample(rows2, { now, seed: 'k', n: 3 });
  H.ok(Object.keys(keys).length >= 4 && R2.paper.length === Object.keys(keys).length, '2 分桶（' + Object.keys(keys).length + ' 桶）；同一人在一桶只出一题（共用 uk 时每桶只剩 1 题：' + R2.paper.length + '）');
  const again = SM.sample(rows, { now, seed: 'k', n: 3 }).paper.map(x => x.from).join(), other = SM.sample(rows, { now, seed: 'zzz', n: 1 }).paper.map(x => x.from).join();
  H.ok(again === ids.join() && R.paper.every(x => /^x649-/.test(x.id)), '3 同种子同卷');
  H.ok(other.length > 0, '3 换种子仍能出卷');
  const ho = R.paper.filter(x => x.holdout).map(x => x.qfp), ho2 = SM.sample(rows, { now, seed: 'other', n: 3 }).paper.filter(x => x.holdout).map(x => x.qfp);
  H.ok(R.paper.every(x => x.holdout === SM.holdoutOf(x.qfp)) && ho2.every(f => SM.holdoutOf(f)), '4 留出由问法指纹决定，与种子无关（比例设定 ' + SM.HOLDOUT_PCT + '%）');
  H.ok(R.paper.length > 0 && R.paper.every(x => x.expect && x.expect.tools && x.expect.tools.length > 0) && ids.indexOf('NOPLAN') < 0 && R.skipped.noPlan >= 1, '5 标准答案来自解题单，解不出的跳过计 noPlan（' + R.skipped.noPlan + '）');
  if (!H.isRevert) {
    H.proof(__filename, [{ file: 'lab/aieval/trace_sample.js', from: "if (!(Number(r.ts) >= now - WINDOW_DAYS * 86400000 && Number(r.ts) <= now)) { skipped.old++; return; }", to: "" }], '①撤时间窗');
    H.proof(__filename, [{ file: 'lab/aieval/trace_sample.js', from: "if (usedUk.has(r.uk)) { skipped.sameUk++; return; }", to: "" }], '②撤一人一题');
    H.proof(__filename, [{ file: 'lab/aieval/trace_sample.js', from: "const rank = r => hash(seed + '|' + key + '|' + r._id);", to: "const rank = r => hash(Math.random() + '|' + r._id);" }], '③种子不固定');
  }
  H.finish();
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(1); });
