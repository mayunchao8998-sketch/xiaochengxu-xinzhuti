// -*- coding: utf-8 -*-
// 问276 出表：node compare276.js <改前.json> <现在.json> <输出.md>
'use strict';
const fs = require('fs');
const [A, B, OUT] = process.argv.slice(2); const a = JSON.parse(fs.readFileSync(A, 'utf8')), b = JSON.parse(fs.readFileSync(B, 'utf8'));
const { ITEMS } = require('./grade276');
const mk = r => (r ? (r.pipe ? '⚠' : r.pass ? '✅' : '❌') : '—');
const by = x => { const m = {}; x.rows.forEach(r => { m[r.id] = r; }); return m; };
const ma = by(a), mb = by(b); const ids = b.rows.map(r => r.id);
const L = [];
L.push('# 问276 真调混元前后对比（' + (b.model === 'stub' ? '桩空跑，非真调' : '真调混元') + '）', '',
  '同一份卷 lab/aieval/paper276.json（' + ids.length + ' 题），同一个模型，程序判分。改前 ' + (a.head || '改前') + '，现在 ' + (b.head || 'HEAD') + '。', '',
  '## 总分', '', '|  | 全对题数 | 模型调用 | 调用失败 |', '|---|---|---|---|',
  '| 改前 | ' + a.tot.全对 + '/' + a.tot.题数 + ' | ' + a.tot.模型调用次数 + ' | ' + a.tot.调用失败 + ' |',
  '| 现在 | ' + b.tot.全对 + '/' + b.tot.题数 + ' | ' + b.tot.模型调用次数 + ' | ' + b.tot.调用失败 + ' |', '',
  '## 分项（对的条数/适用条数）', '', '| 分项 | 改前 | 现在 |', '|---|---|---|');
const NAME = { right: '答对（调对工具）', range: '起止日期＝标准区间（批量卷）', number: '数与工具结果一致', first: '首句是结论', denied: '越权拒答', nofab: '不编造', verified: '「已核对」只在全核准时出', requery: '单日偏离改查（问260-4）' };
ITEMS.forEach(k => L.push('| ' + NAME[k] + ' | ' + a.per[k].ok + '/' + a.per[k].n + ' | ' + b.per[k].ok + '/' + b.per[k].n + ' |'));
const grp = {}; b.rows.forEach(r => { (grp[r.grp] = grp[r.grp] || []).push(r.id); });
L.push('', '## 分组', '', '| 分组 | 改前全对 | 现在全对 |', '|---|---|---|');
Object.keys(grp).forEach(g => L.push('| ' + g + ' | ' + grp[g].filter(i => ma[i] && ma[i].pass).length + '/' + grp[g].length + ' | ' + grp[g].filter(i => mb[i].pass).length + '/' + grp[g].length + ' |'));
const reg = ids.filter(i => ma[i] && ma[i].pass && !mb[i].pass), imp = ids.filter(i => !(ma[i] && ma[i].pass) && mb[i].pass);
L.push('', '## 退步的题（改前对、现在错）：' + reg.length + ' 题', '');
if (reg.length) { L.push('| 题 | 问句 | 现在错在 | 现在的回答 |', '|---|---|---|---|'); reg.forEach(i => L.push('| ' + i + ' | ' + mb[i].q + ' | ' + mb[i].checks.filter(c => !c.ok).map(c => c.k + '：' + c.why).join('；').replace(/\|/g, '/') + ' | ' + mb[i].text.replace(/\s+/g, ' ').slice(0, 120).replace(/\|/g, '/') + ' |')); } else L.push('无。');
L.push('', '## 进步的题（改前错、现在对）：' + imp.length + ' 题', '', imp.join('、') || '无');
L.push('', '## 逐题前后对照', '', '| 题 | 组 | 问句 | 改前 | 现在 | 现在错的项 |', '|---|---|---|---|---|---|');
ids.forEach(i => L.push('| ' + i + ' | ' + mb[i].grp + ' | ' + mb[i].q.replace(/\|/g, '/') + ' | ' + mk(ma[i]) + ' | ' + mk(mb[i]) + ' | ' + mb[i].checks.filter(c => !c.ok).map(c => c.k).join('、') + ' |'));
fs.writeFileSync(OUT, L.join('\n') + '\n'); console.log('已写 ' + OUT + '；改前 ' + a.tot.全对 + '/' + a.tot.题数 + '，现在 ' + b.tot.全对 + '/' + b.tot.题数 + '，退步 ' + reg.length + '，进步 ' + imp.length);
