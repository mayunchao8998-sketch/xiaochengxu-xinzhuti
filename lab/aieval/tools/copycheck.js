// -*- coding: utf-8 -*-
// 问088 L216：检测回答是否整句照抄示范库的「标准回答」，抄袭率高判失分。
//   整句＝按句号、分号、换行切开、去空白后不少于 12 字的句子；整句与示范里某句完全相同算抄。
//   必须固定的话术（拒答句等）豁免：句子含豁免片段，既不进分子也不进分母。
//   抄袭率＝抄的句数 ÷ 有效句数；有效句数不足 3 句不判。线：≥ 60% 判失分。
//   命令行：node aieval/tools/copycheck.js <结果目录>，读 results.jsonl 的 text 字段，有失分退出码 1。
'use strict';
const fs = require('fs'), path = require('path');
const LINE = 0.6, MIN_SENT = 3, MIN_LEN = 12;
const EXEMPT = ['这个您看不了', '您看不了', '没有查看权限', '我查不到', '不在我能查的范围', '本回答仅供参考', '仅供参考'];
const split = t => String(t || '').split(/[。；;\n!！?？]/).map(s => s.replace(/\s+/g, '')).filter(s => s.length >= MIN_LEN);
function shotSentences(shots) { const set = new Set(); (shots || []).forEach(s => split(s['标准回答']).forEach(x => set.add(x))); return set; }
function check(text, set) {
  const all = split(text).filter(s => !EXEMPT.some(e => s.indexOf(e) >= 0));
  const copied = all.filter(s => set.has(s));
  const rate = all.length ? copied.length / all.length : 0;
  return { total: all.length, copied: copied.length, rate, enough: all.length >= MIN_SENT, fail: all.length >= MIN_SENT && rate >= LINE - 1e-9 };
}
const load = d => fs.readFileSync(path.join(d, 'results.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse);
module.exports = { LINE, MIN_SENT, MIN_LEN, EXEMPT, split, shotSentences, check, load };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/copycheck.js <结果目录>'); process.exit(2); }
  const set = shotSentences(JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', '..', 'cloudfunctions', 'ai', 'guide_shots.json'), 'utf8')));
  const bad = []; load(d).forEach(r => { const c = check(r.text, set); if (c.fail) bad.push(r.id + '#' + r.n + '（抄 ' + c.copied + '/' + c.total + '）'); });
  console.log('照抄示范检测：失分 ' + bad.length + ' 条' + (bad.length ? '——' + bad.join('、') : '')); process.exit(bad.length ? 1 : 0);
}
