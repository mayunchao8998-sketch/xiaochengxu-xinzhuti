// -*- coding: utf-8 -*-
// 问088 L255：金额口径的改写一致性——同一个问题的多种说法，回答里的关键数集合必须相同。程序比数，不用向量。
//   关键数＝回答里的数（text.js 的 numTokens，万、亿换算成同一把尺），去掉 0、1，去掉问句里自己带的数（规格、日期）。
//   分组放在 aieval/改写组.json：[{ "组": "名字", "题": ["用例id", ...] }]；一组至少 2 题。
//   一致＝组内每题的关键数集合两两相等；不一致就列出各题多出、缺少的数。命令行读结果目录 transcripts，不一致退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const T = require('../text');
const GROUPS = path.join(__dirname, '..', '改写组.json');
function keyNums(question, text) {
  const asked = T.keysOf(T.numTokens(question));
  const out = new Set();
  T.numTokens(text).forEach(t => { const ks = t.alts.map(v => T.key(v)); if (t.alts.every(v => v === 0 || v === 1)) return; if (ks.some(k => asked.has(k))) return; out.add(ks[ks.length - 1]); });   // 带万亿的取换算后的值
  return out;
}
function compare(members) {   // members: [{id, q, text}]
  const sets = members.map(m => ({ id: m.id, set: keyNums(m.q, m.text) }));
  const all = new Set(); sets.forEach(s => s.set.forEach(k => all.add(k)));
  const diffs = []; sets.forEach(s => { const miss = [...all].filter(k => !s.set.has(k)); if (miss.length) diffs.push(s.id + ' 缺 ' + miss.sort().join('、')); });
  return { ok: !diffs.length, n: members.length, keys: all.size, diffs };
}
function run(groups, byId) {
  return groups.map(g => {
    const members = g['题'].map(id => byId[id]).filter(Boolean);
    if (members.length < 2) return { 组: g['组'], ok: false, why: '可比的题不足 2 道（' + members.length + '）' };
    return Object.assign({ 组: g['组'] }, compare(members));
  });
}
const line = r => '改写一致性「' + r['组'] + '」：' + (r.ok ? '一致（' + r.n + ' 题，关键数 ' + r.keys + ' 个）' : (r.why || '不一致——' + r.diffs.join('；')));
module.exports = { GROUPS, keyNums, compare, run, line };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/paraphrase.js <结果目录>'); process.exit(2); }
  const groups = fs.existsSync(GROUPS) ? JSON.parse(fs.readFileSync(GROUPS, 'utf8')) : [];
  const byId = {}; const td = path.join(d, 'transcripts');
  fs.readdirSync(td).filter(f => /-0\.json$/.test(f)).forEach(f => { const j = JSON.parse(fs.readFileSync(path.join(td, f), 'utf8')); byId[j.case.id] = { id: j.case.id, q: j.case.q, text: j.run.text }; });
  const rs = run(groups, byId); rs.forEach(r => console.log(line(r)));
  if (!rs.length) console.log('改写一致性：没有分组（改写组.json 为空）');
  process.exit(rs.some(r => !r.ok) ? 1 : 0);
}
