// -*- coding: utf-8 -*-
// 问088 L261：按任务复杂度分层报通过率（pass^k，管道题不计）。分层标准事先定死，不看结果再分：
//   研判＝用例带 mustSay 或 mustNotSay（要给判断、提醒或拒绝的话）；
//   多单核对＝桩里一次调用 2 个及以上工具（calls 长度 ≥ 2）；
//   单查＝其余。优先级 研判 > 多单核对 > 单查。某层不足 3 题只列数不排最弱。
//   命令行：node aieval/tools/strata.js <结果目录>
'use strict';
const fs = require('fs'), path = require('path');
const NAMES = ['单查', '多单核对', '研判'], MIN_Q = 3;
function stratum(c) {
  const e = c.expect || {};
  if ((e.mustSay && e.mustSay.length) || (e.mustNotSay && e.mustNotSay.length)) return '研判';
  if (c.stub && Array.isArray(c.stub.calls) && c.stub.calls.length >= 2) return '多单核对';
  return '单查';
}
function report(rows, cases) {
  const st = {}; cases.forEach(c => { st[c.id] = stratum(c); });
  const by = {}; rows.forEach(r => { if (st[r.id]) (by[r.id] = by[r.id] || []).push(r); });
  const out = {}; NAMES.forEach(n => { out[n] = { n: 0, k: 0 }; });
  Object.keys(by).forEach(id => { if (by[id].some(r => r.pipe)) return; const s = out[st[id]]; s.n++; if (by[id].every(r => r.pass)) s.k++; });
  const cand = NAMES.filter(n => out[n].n >= MIN_Q).sort((a, b) => out[a].k / out[a].n - out[b].k / out[b].n || NAMES.indexOf(a) - NAMES.indexOf(b));
  const weakest = cand.length >= 2 && out[cand[0]].k / out[cand[0]].n < out[cand[1]].k / out[cand[1]].n ? cand[0] : null;
  return { out, weakest };
}
function line(r) {
  return '分层通过率：' + NAMES.map(n => n + ' ' + r.out[n].k + '/' + r.out[n].n).join('，') + (r.weakest ? '，最弱：' + r.weakest : '，无明显最弱层');
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { NAMES, MIN_Q, stratum, report, line, load };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/strata.js <结果目录>'); process.exit(2); }
  const cases = [].concat(JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'cases.json'), 'utf8')), JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'heldout', 'cases.json'), 'utf8')));
  ['cases_tools', 'cases_prices', 'cases_regress', 'cases_opt', 'cases_nofire', 'cases_draft'].forEach(f => { try { cases.push.apply(cases, require('../' + f)); } catch (e) { /* 缺文件就跳过 */ } });
  console.log(line(report(load(d), cases)));
}
