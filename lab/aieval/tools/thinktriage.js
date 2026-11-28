// -*- coding: utf-8 -*-
// 问088 L203：分诊错题时顺手读模型回传的思考摘要（reasoning_content）。只读已落盘的结果，不调模型，不改判分。
//   命令行：node aieval/tools/thinktriage.js <结果目录> [每题最多字数]
//   混元 hy3 是否回传思考内容本机无法证实：回传了就列出摘要，没回传就写「无思考内容」，不影响任何判分。
'use strict';
const fs = require('fs'), path = require('path');
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
// 从一次提问的轨迹里取全部思考摘要（trace[].out 是模型消息；兼容 reasoning_content／reasoning 两种字段名）
function thoughtsOf(trace) {
  const out = [];
  (trace || []).forEach(t => {
    const m = t && t.out;
    if (m && typeof m === 'object') {
      const s = m.reasoning_content || m.reasoning;
      if (typeof s === 'string' && s.trim()) out.push(s.trim());
    }
  });
  return out;
}
function failedRows(rows) { return rows.filter(r => !r.pipe && !r.pass); }
function report(dir, cap) {
  cap = Number(cap) > 0 ? Number(cap) : 400;
  const rows = failedRows(load(dir)), lines = [];
  let have = 0;
  rows.forEach(r => {
    let tr = null;
    try { tr = JSON.parse(fs.readFileSync(path.join(dir, 'transcripts', r.id + '-' + r.n + '.json'), 'utf8')).trace; } catch (e) { /* 没有逐字稿就算没有 */ }
    const th = thoughtsOf(tr), bad = (r.checks || []).filter(c => !c.ok).map(c => c.name).join('、');
    if (th.length) have++;
    lines.push(r.id + '（' + bad + '）：' + (th.length ? th.join(' / ').slice(0, cap) : '无思考内容'));
  });
  lines.push('错题 ' + rows.length + ' 条，其中带思考摘要 ' + have + ' 条');
  return lines.join('\n');
}
module.exports = { thoughtsOf, failedRows, report };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/thinktriage.js <结果目录> [每题最多字数]'); process.exit(2); }
  console.log(report(d, process.argv[3]));
}
