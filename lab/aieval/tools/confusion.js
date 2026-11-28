// -*- coding: utf-8 -*-
// 问088 L214：工具选择混淆矩阵。期望＝用例 expect.tools（任一即对），实际＝这一次第一个调用的工具（没调＝「无」）。
//   对的记在对角线（期望＝实际）；错的记「期望→实际」，按次数排，找出最易混的两类。
//   题量小时矩阵不稳：错误总数不足 3 次只列不下结论。命令行：node aieval/tools/confusion.js <结果目录>
'use strict';
const fs = require('fs'), path = require('path');
const MIN_ERR = 3;
function build(rows, cases) {
  const exp = {}; cases.forEach(c => { if (c.expect && Array.isArray(c.expect.tools) && c.expect.tools.length) exp[c.id] = c.expect.tools; });
  const m = {}; let n = 0, err = 0;
  rows.forEach(r => {
    const want = exp[r.id]; if (!want || r.pipe) return;
    const got = (r.tools && r.tools[0]) || '无';
    const key = want.indexOf(got) >= 0 ? got + '→' + got : want[0] + '→' + got;
    m[key] = (m[key] || 0) + 1; n++; if (want.indexOf(got) < 0) err++;
  });
  const wrong = Object.keys(m).filter(k => { const p = k.split('→'); return p[0] !== p[1]; }).map(k => ({ pair: k, count: m[k] })).sort((a, b) => b.count - a.count || (a.pair < b.pair ? -1 : 1));
  return { n, err, matrix: m, wrong };
}
function line(b) {
  if (!b.n) return '混淆矩阵：没有可比的题';
  if (!b.err) return '混淆矩阵：' + b.n + ' 次调用全部选对，无混淆';
  const top = b.wrong[0];
  return '混淆矩阵：' + b.n + ' 次调用，选错 ' + b.err + ' 次，' + (b.err < MIN_ERR ? '不足 ' + MIN_ERR + ' 次不下结论，' : '') + '最易混 ' + top.pair + '（' + top.count + ' 次）';
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { MIN_ERR, build, line, load };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/confusion.js <结果目录>'); process.exit(2); }
  const cases = [].concat(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cases.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'heldout', 'cases.json'), 'utf8')));
  ['cases_tools', 'cases_prices', 'cases_regress', 'cases_opt', 'cases_nofire', 'cases_draft'].forEach(f => { try { cases.push.apply(cases, require('../' + f)); } catch (e) { /* 缺文件就跳过 */ } });
  const b = build(load(d), cases); console.log(line(b)); b.wrong.forEach(w => console.log('  ' + w.pair + ' ' + w.count));
}
