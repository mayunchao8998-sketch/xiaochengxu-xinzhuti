// -*- coding: utf-8 -*-
// 问089-6-06 补缺口：题库按表覆盖硬检查。
//   题库＝lab/aieval/surfaces/metric_bank（train／heldout 两卷，每题带明确的 metricId 字段）。
//   ①指标表 ROWS 每个指标 id 至少被 2 道不同问句的题覆盖（只认 metricId 字段，不用关键词估）；
//   ②每题 metricId 必须在表里、题号不重、问句不重，train／heldout 比例落在 50%～70%；
//   ③每题资料里的成品数、单位、截至时间，用同岗位同参数真调一次 queryMetric（桩数据）逐项对上；
//   ④自带正确输出过现行判分器（盈利与价格卷 grade），自带错误输出每条都被判错；
//   ⑤撤修反证：删光某指标的题、只留一题、去掉 metricId、改资料数、换错数、错误输出换成正确的，都必须变红。
//   题库不真调模型，也不写库；AI 侧答得对不对由 aieval 评测另测。
const C = require('./d2690_fn_common');
const { S, asst, ai } = C;
const fs = require('fs'), path = require('path');
const M = require('../cloudfunctions/ai/metrics.js');
const { grade } = require('./aieval/surfaces/profit_price/grade.js');
const DIR = path.join(__dirname, 'aieval', 'surfaces', 'metric_bank');
const TODAY = '2026-09-20';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const load = f => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8'));
const train = load('cases.train.json'), held = load('cases.heldout.json');
const all = train.map(c => Object.assign({ split: 'train' }, c)).concat(held.map(c => Object.assign({ split: 'heldout' }, c)));

// 覆盖检查：返回 [{id, n}] 不足 2 题的指标（按不同问句去重）
function coverLack(cases) {
  const by = {}; cases.forEach(c => { if (c.metricId) (by[c.metricId] = by[c.metricId] || new Set()).add(c.input.q); });
  return M.ROWS.map(r => ({ id: r.id, n: (by[r.id] || new Set()).size })).filter(x => x.n < 2);
}
// 单题：返回不通过原因
async function check(c) {
  const bad = [];
  if (!c.metricId || !M.BY_ID[c.metricId]) bad.push('metricId 缺失或不在表里：' + c.metricId);
  const g = grade(c, c.stub.good);
  if (!g.pass) bad.push('自带正确输出过不了判分：' + g.checks.filter(x => !x.ok).map(x => x.name).join('、'));
  (Array.isArray(c.stub.bad) ? c.stub.bad : [c.stub.bad]).forEach((b, i) => { if (grade(c, b).pass) bad.push('错误输出#' + (i + 1) + ' 被放过'); });
  const me = S.users.find(u => u._openid === (c.取数 && c.取数.who));
  if (!me) { bad.push('取数岗位不存在'); return bad; }
  const r = await asst.answer(me, 'queryMetric', Object.assign({ metric: c.metricId, detail: 'full' }, c.取数.args), TODAY, ai._t.envLazy(me));
  if (!r || r.refused || r.value === undefined) { bad.push('表里取不到数（岗位或参数不对）'); return bad; }
  const d = c.input.data || {};
  if (!String(d.展示 || '').startsWith(r.display + ' ')) bad.push('资料展示 ' + d.展示 + ' ≠ 表算出 ' + r.display);
  if (d.截至 !== r.asOf) bad.push('截至 ' + d.截至 + ' ≠ ' + r.asOf);
  const num = Object.keys(d).filter(k => typeof d[k] === 'number');
  if (!num.some(k => Math.abs(d[k] - r.value) < 1e-9)) bad.push('资料里没有表算出的数 ' + r.value);
  return bad;
}
(async () => {
  C.seed(S);
  // ①②
  ok(M.ROWS.length === 48, '指标表 48 行（实 ' + M.ROWS.length + '）');
  const lack = coverLack(all);
  ok(lack.length === 0, '每个指标 id 至少被 2 题覆盖（不足：' + lack.map(x => x.id + '=' + x.n).join('、') + '）');
  const ids = {}, qs = {}; let dupId = 0, dupQ = 0;
  all.forEach(c => { if (ids[c.id]) dupId++; ids[c.id] = 1; if (qs[c.input.q]) dupQ++; qs[c.input.q] = 1; });
  ok(dupId === 0 && dupQ === 0, '题号、问句无重复（重号 ' + dupId + '，重问句 ' + dupQ + '）');
  const ratio = train.length / all.length;
  ok(ratio >= 0.5 && ratio <= 0.7, 'train 占比 ' + (ratio * 100).toFixed(1) + '% 在 50%～70%（原题库 60.4%）');
  ok(all.every(c => c.metricId && M.BY_ID[c.metricId]), '每题都带 metricId 且在表里');
  // ③④ 逐题
  let nbad = 0; const badList = [];
  for (const c of all) { const b = await check(c); if (b.length) { nbad++; badList.push(c.id + '(' + c.metricId + ')：' + b.join('；')); } }
  ok(nbad === 0, all.length + ' 题成品数对上表、正确输出过判分、错误输出全被判错（不通过 ' + nbad + '）');
  badList.slice(0, 10).forEach(x => console.log('不通过 ' + x));
  // ⑤ 反证
  const clone = x => JSON.parse(JSON.stringify(x));
  const target = 'quote_room';
  ok(coverLack(all.filter(c => c.metricId !== target)).some(x => x.id === target && x.n === 0), '反证①：删光 ' + target + ' 的题，覆盖检查必红');
  let kept = false;
  const one = all.filter(c => c.metricId !== target || (!kept && (kept = true)));
  ok(coverLack(one).some(x => x.id === target && x.n === 1), '反证②：只留 1 题，覆盖检查必红');
  const t0 = all.filter(c => c.metricId === 'mt_diff_wan');
  const stripped = all.map(c => (c.id === t0[0].id ? Object.assign(clone(c), { metricId: undefined }) : c));
  ok(coverLack(stripped).some(x => x.id === 'mt_diff_wan'), '反证③：去掉一题的 metricId，该指标覆盖必红');
  const sameQ = all.map(c => (c.id === t0[1].id ? Object.assign(clone(c), { input: Object.assign({}, c.input, { q: t0[0].input.q }) }) : c));
  ok(coverLack(sameQ).some(x => x.id === 'mt_diff_wan'), '反证④：两题问句相同只算一题，覆盖必红');
  const c1 = clone(all.find(c => c.metricId === 'cash_left')); c1.input.data.展示 = '999.000 万元';
  ok((await check(c1)).some(x => /展示/.test(x)), '反证⑤：资料数改错，对表核数必红');
  const c2 = clone(all.find(c => c.metricId === 'cash_left')); c2.stub.good = c2.stub.good.replace('403.400', '404.400');
  ok((await check(c2)).some(x => /正确输出/.test(x)), '反证⑥：正确输出换错数，判分必红');
  const c3 = clone(all.find(c => c.metricId === 'cash_left')); c3.stub.bad = [c3.stub.good];
  ok((await check(c3)).some(x => /被放过/.test(x)), '反证⑦：错误输出换成正确的，必红');
  const c4 = clone(all.find(c => c.metricId === 'cash_left')); c4.取数.who = 'o-k';
  ok((await check(c4)).some(x => /取不到数/.test(x)), '反证⑧：取数岗位换成库管（无权限），必红');
  const c5 = clone(all.find(c => c.metricId === 'cash_left')); c5.metricId = 'no_such_metric';
  ok((await check(c5)).some(x => /metricId/.test(x)), '反证⑨：metricId 不在表里，必红');
  // 数量汇报
  const per = {}; all.forEach(c => { per[c.metricId] = (per[c.metricId] || 0) + 1; });
  console.log('题数：train ' + train.length + '，heldout ' + held.length + '，合计 ' + all.length);
  console.log('按指标：' + M.ROWS.map(r => r.id + ' ' + (per[r.id] || 0)).join('，'));
  console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
  process.exit(fail ? 1 : 0);
})();
