// -*- coding: utf-8 -*-
// 问088 L069／L071 检索评测：口径库的召回率（recall@k）和「取多少块」扫描。纯程序判分，不调模型。
//   L069 召回：每题标好应命中的条目号，k=3（线上实际给的条数）下召回不得低于地板；地板只升不降
//   L071 扫描：k=1,2,3,5,10 各算一次，给出曲线；线上 k 取「曲线首次到顶」的最小值之上，k 不得比 k=3 时召回更低
//   负例：库里没有的问法必须返回空（口径库里没有），不许硬凑
'use strict';
const path = require('path'), fs = require('fs');
const R = require('../../cloudfunctions/ai/ragsrc.js'), P = require('../../cloudfunctions/ai/policy.js');
const CASES = [
  { q: '事后能不能改单', role: 'boss', want: ['P01'] },
  { q: '先款后货是什么意思', role: 'sales', want: ['P01'] },
  { q: '库存什么时候核减', role: 'keeper', want: ['P02'] },
  { q: '未来单算不算在库', role: 'purchase', want: ['P02'] },
  { q: '毛利怎么算', role: 'boss', want: ['P03'] },
  { q: '库存货值口径', role: 'admin', want: ['P03'] },
  { q: '价差是多少', role: 'boss', want: ['P04'] },
  { q: '额度只给谁', role: 'boss', want: ['P05'] },
  { q: '进价是什么', role: 'sales', want: ['P06'] }
];
const NEG = [
  { q: '明天天气怎么样', role: 'boss' },
  { q: '客户张三的电话', role: 'sales' }
];
const FLOOR_FILE = path.join(__dirname, 'retrieval_floor.json');
function floor() { try { return JSON.parse(fs.readFileSync(FLOOR_FILE, 'utf8')); } catch (e) { return { recall3: 0.85 }; } }
function run() {
  const idx = P.kbIndex();
  const curve = R.sweep(idx, CASES, [1, 2, 3, 5, 10]);
  const negBad = NEG.filter(c => R.search(idx, c.q, { role: c.role, k: 3 }).length > 0).map(c => c.q);
  const fl = floor().recall3;
  const failures = [];
  if (curve[3] < fl) failures.push('k=3 召回 ' + curve[3] + ' 低于地板 ' + fl);
  if (curve[10] < curve[3]) failures.push('k=10 召回比 k=3 还低，字面重排有问题');
  if (negBad.length) failures.push('库里没有的问法硬凑出了结果：' + negBad.join('、'));
  return { curve: curve, floor: fl, negBad: negBad, failures: failures, ok: !failures.length };
}
module.exports = { run, CASES, NEG, floor, FLOOR_FILE };
if (require.main === module) { const r = run(); console.log(JSON.stringify(r)); process.exit(r.ok ? 0 : 1); }
