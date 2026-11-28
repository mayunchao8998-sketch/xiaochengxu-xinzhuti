// -*- coding: utf-8 -*-
// 问088 L212：口径变更前先列影响面——哪些评测题、哪些守则句、哪些示范条提到了这个词。只读、不调模型、不改任何文件。
//   命令行：node aieval/tools/impact.js <词> [<词>...]       （多个词取并集；先 require('../../load')）
//   只扫开发题集（heldout 调参时不许看，这里不碰）。
'use strict';
const fs = require('fs'), path = require('path');
const AI = path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai');
const devCases = () => {
  const here = path.join(__dirname, '..');
  const arr = JSON.parse(fs.readFileSync(path.join(here, 'cases.json'), 'utf8'));
  ['cases_tools', 'cases_prices', 'cases_regress', 'cases_opt', 'cases_nofire', 'cases_draft'].forEach(f => { try { arr.push.apply(arr, require(path.join(here, f))); } catch (e) { /* 题集加载不了就跳过并在报告里体现 */ } });
  return arr;
};
const hit = (text, words) => words.some(w => String(text).indexOf(w) >= 0);
function scan(words) {
  words = words.filter(Boolean);
  const out = { cases: [], rules: [], shots: [] };
  devCases().forEach(c => { if (hit(JSON.stringify(c), words)) out.cases.push(c.id); });
  const asst = require(path.join(AI, 'assistant.js'));
  const seen = {};
  ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest'].forEach(role => {
    let sys = asst.agentSystem({ role, name: '测试', orgUnit: '' });
    sys = Array.isArray(sys) ? sys.join('\n') : String(sys);
    sys.split('\n').forEach((ln, i) => { if (hit(ln, words)) { const k = ln.trim(); (seen[k] = seen[k] || { line: k.slice(0, 80), roles: [] }).roles.push(role); } });
  });
  Object.keys(seen).forEach(k => out.rules.push(seen[k].line + '【' + seen[k].roles.join('、') + '】'));
  const G = require(path.join(AI, 'guide.js'));
  String(G.GUIDE_DELTA && JSON.stringify(G.GUIDE_DELTA) || '').split('\\n').forEach(ln => { if (hit(ln, words)) out.rules.push('GUIDE_DELTA：' + ln.slice(0, 80)); });
  JSON.parse(fs.readFileSync(path.join(AI, 'guide_shots.json'), 'utf8')).forEach((s, i) => { if (hit(JSON.stringify(s), words)) out.shots.push('第' + (i + 1) + '条·' + (s['类型'] || '')); });
  return out;
}
function report(words) {
  const r = scan(words);
  return ['受影响评测题（开发集）' + r.cases.length + ' 道：' + (r.cases.join('、') || '无'),
    '受影响守则句 ' + r.rules.length + ' 条：' + (r.rules.join('；') || '无'),
    '受影响示范条 ' + r.shots.length + ' 条：' + (r.shots.join('、') || '无')].join('\n');
}
module.exports = { scan, report };
if (require.main === module) {
  const w = process.argv.slice(2);
  if (!w.length) { console.log('用法：node aieval/tools/impact.js <词> [<词>...]'); process.exit(2); }
  require('../../load');
  console.log(report(w));
}
