// -*- coding: utf-8 -*-
// 问089-6-06：题库按表验收。题库＝lab/aieval/surfaces/profit_price 十份卷（dev、heldout1～3、train1～6，共 227 题），验收表＝cloudfunctions/ai/metrics.js 的 UNITS／口径常量与现行判分器。
//   每题四项：①口径常量（103＝93＋10、利息 0.45）与表一致；②资料里的毛利、压库利息按表口径独立复算相等；③自带正确输出过现行判分；④自带错误输出每条都被判错。
//   不通过的题只记清单不改题。D3731_OUT=路径 可把逐题结果落成 json。撤修反证：改资料／改常量／换错数，对应项必须变红。
'use strict';
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs'), path = require('path');
const M = require('../cloudfunctions/ai/metrics.js');
const { grade } = require('./aieval/surfaces/profit_price/grade.js');
const DIR = path.join(__dirname, 'aieval', 'surfaces', 'profit_price');
const SPLITS = ['dev', 'heldout', 'heldout2', 'heldout3', 'train1', 'train2', 'train3', 'train4', 'train5', 'train6'];
const HOLD_RATE = 0.45;   // 表口径：压库利息元每吨每天（metrics.js hold_interest 行同源）
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL', m); } };
const near = (a, b) => Math.abs(a - b) <= 0.011;

// 验收一题：返回 [不通过原因…]
function accept(c) {
  const bad = [], d = (c.input && c.input.data) || {};
  const k = d['口径'];
  if (k) {
    if (k['价差元每吨'] !== 103 || k['运费元每吨'] !== 93 || k['让价元每吨'] !== 10 || k['压库利息元每吨每天'] !== HOLD_RATE) bad.push('口径常量与表不符');
    if (k['运费元每吨'] + k['让价元每吨'] !== k['价差元每吨']) bad.push('价差≠运费＋让价');
  }
  const L = d['先进先出成本层'];
  if (Array.isArray(L) && d['卖出吨'] != null && d['卖价元每吨'] != null && d['毛利元'] != null) {
    const cost = L.reduce((a, x) => a + x['吨'] * x['成本元每吨'], 0), tons = L.reduce((a, x) => a + x['吨'], 0);
    if (tons >= d['卖出吨']) {
      const g = d['卖出吨'] * d['卖价元每吨'] - L.reduce((a, x, i, arr) => { const used = arr.slice(0, i).reduce((s, y) => s + y['吨'], 0); const take = Math.max(0, Math.min(x['吨'], d['卖出吨'] - used)); return a + take * x['成本元每吨']; }, 0);
      if (!near(g, d['毛利元'])) bad.push('毛利元复算不符：资料 ' + d['毛利元'] + '，表口径 ' + g.toFixed(2));
      if (d['毛利万元'] != null && !near(d['毛利万元'] * 10000, d['毛利元'])) bad.push('毛利万元与毛利元不符');
    }
  }
  if (d['压库吨'] != null && d['压库天数'] != null && d['压库利息元'] != null) {
    const v = d['压库吨'] * d['压库天数'] * HOLD_RATE;
    if (!near(v, d['压库利息元'])) bad.push('压库利息复算不符：资料 ' + d['压库利息元'] + '，表口径 ' + v.toFixed(2));
  }
  const g = grade(c, c.stub.good);
  if (!g.pass) bad.push('自带正确输出过不了现行判分：' + g.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : '')).join('；').slice(0, 160));
  (Array.isArray(c.stub.bad) ? c.stub.bad : [c.stub.bad]).forEach((b, i) => { if (grade(c, b).pass) bad.push('错误输出#' + (i + 1) + ' 被放过'); });
  return bad;
}

const all = [], bySplit = {};
SPLITS.forEach(s => {
  const j = JSON.parse(fs.readFileSync(path.join(DIR, 'cases.' + s + '.json'), 'utf8'));
  const arr = Array.isArray(j) ? j : j.cases;
  bySplit[s] = { n: arr.length, bad: 0 };
  arr.forEach(c => { const r = accept(c); all.push({ split: s, id: c.id, role: c.role, q: c.input.q, ok: !r.length, why: r }); if (r.length) bySplit[s].bad++; });
});
const ids = {}; let dup = 0; all.forEach(x => { if (ids[x.id]) dup++; ids[x.id] = 1; });
ok(all.length === 227, '题数 227（实 ' + all.length + '）');
ok(dup === 0, '题号无重复（重复 ' + dup + '）');
// 验收表本身与判分器同口径：吨、万元 3 位，元 2 位
['吨', '万元', '元/吨', '元'].forEach(l => { const u = Object.values(M.UNITS).find(x => x.label === l); ok(!!u, '表有单位 ' + l); });
ok(Object.values(M.UNITS).filter(x => x.label === '吨' || x.label === '万元').every(x => x.decimals === 3), '表：吨、万元 3 位');
ok(Object.values(M.UNITS).filter(x => x.label === '元' || x.label === '元/吨').every(x => x.decimals === 2), '表：元 2 位');
const hi = M.BY_ID['hold_interest']; ok(hi && /0\.45/.test(String(hi.caliber || '')), '表 hold_interest 口径含 0.45');
// 撤修反证：造一题，各项改坏必须变红
const base = JSON.parse(fs.readFileSync(path.join(DIR, 'cases.train6.json'), 'utf8')).find(c => c.id === 'pz01');
ok(accept(base).length === 0, '反证基线：pz01 全过');
const mut = f => { const c = JSON.parse(JSON.stringify(base)); f(c); return accept(c); };
ok(mut(c => { c.input.data['毛利元'] = 5551; }).some(x => /毛利元复算/.test(x)), '反证①：毛利元改 +1 必红');
ok(mut(c => { c.input.data['口径']['价差元每吨'] = 100; }).some(x => /口径常量/.test(x)), '反证②：价差改 100 必红');
ok(mut(c => { c.stub.good = c.stub.good.rg('5,550.00', '5,560.00'); }).some(x => /正确输出/.test(x)), '反证③：正确输出换错数必红');
ok(mut(c => { c.stub.bad = [c.stub.good]; }).some(x => /被放过/.test(x)), '反证④：错误输出换成正确的必红');
const pz = JSON.parse(fs.readFileSync(path.join(DIR, 'cases.train6.json'), 'utf8')).find(c => c.id === 'pz06');
const c6 = JSON.parse(JSON.stringify(pz)); c6.input.data['压库利息元'] = 541;
ok(accept(c6).some(x => /压库利息复算/.test(x)), '反证⑤：压库利息改 541 必红');

const nb = all.filter(x => !x.ok);
ok(nb.length === 0, '227 题全部通过验收（不通过 ' + nb.length + '：' + nb.map(x => x.id).join('、') + '）');   // 问089-6：旧题标准答案已按现行判分器订正，不再只记清单
console.log('按卷：' + SPLITS.map(s => s + ' ' + (bySplit[s].n - bySplit[s].bad) + '/' + bySplit[s].n).join('，'));
console.log('通过 ' + (all.length - nb.length) + '，不通过 ' + nb.length);
nb.forEach(x => console.log('不通过 ' + x.split + ' ' + x.id + '（' + x.role + '）：' + x.why.join('；').slice(0, 220)));
if (process.env.D3731_OUT) fs.writeFileSync(process.env.D3731_OUT, JSON.stringify({ bySplit, items: all }, null, 1));
console.log('共 ' + (pass + fail) + ' 项，通过 ' + pass + '，失败 ' + fail);
process.exit(fail ? 1 : 0);
