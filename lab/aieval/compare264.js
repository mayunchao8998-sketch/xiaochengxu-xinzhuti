// -*- coding: utf-8 -*-
// 问264 出表：node compare264.js <输出.md> <基线.json> <变体1.json> [变体2.json …]
//   各 json 由 run276.js --variant xxx --out 产出（同一份卷、同一个模型、程序判分）。表里：全对数、分项、模型调用、选工具轮／成文轮，和相对基线的退步题。
//   「关思考能省多少」只做估算：选工具轮（带工具说明、模型回 tool_calls）通常不需要长推理，估算＝选工具轮数 × 假设的单轮推理 token（--think-tok，默认 300）；
//   这是假设值，不是实测，真调后以 think-off 那份结果的 total_tokens／耗时为准。
'use strict';
const fs = require('fs');
const OUT = process.argv[2], files = process.argv.slice(3);
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? Number(process.argv[i + 1]) : d; };
const THINK_TOK = arg('think-tok', 300);
const R = files.filter(f => !/^--/.test(f) && /\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
if (R.length < 2) { console.error('至少要基线加一个变体'); process.exit(2); }
const { ITEMS } = require('./grade276');
const base = R[0], by = x => { const m = {}; x.rows.forEach(r => { m[r.id] = r; }); return m; }, mb = by(base);
const name = r => r.variant || '基线';
const L = ['# 问264 混元变体对比（' + (R.every(r => r.model === 'stub') ? '桩空跑，非真调，分数只验管道' : '真调混元') + '）', '',
  '同一份卷、同一个模型、程序判分；只改请求，不改线上参数。基线＝' + name(base) + '。', '',
  '## 总分与调用', '', '| 变体 | 全对题数 | 模型调用 | 选工具轮 | 成文轮 | 调用失败 | 相对基线退步题 |', '|---|---|---|---|---|---|---|'];
R.forEach((r, i) => {
  const m = by(r), reg = i ? base.rows.filter(x => x.pass && !(m[x.id] && m[x.id].pass)).map(x => x.id) : [];
  L.push('| ' + name(r) + ' | ' + r.tot.全对 + '/' + r.tot.题数 + ' | ' + r.tot.模型调用次数 + ' | ' + ((r.rounds || {}).select == null ? '—' : r.rounds.select) + ' | ' + ((r.rounds || {}).answer == null ? '—' : r.rounds.answer) + ' | ' + r.tot.调用失败 + ' | ' + (i ? reg.length + (reg.length ? '（' + reg.slice(0, 8).join('、') + '）' : '') : '—') + ' |');
});
L.push('', '## 分项（对的条数/适用条数）', '', '| 分项 | ' + R.map(name).join(' | ') + ' |', '|---|' + R.map(() => '---').join('|') + '|');
ITEMS.forEach(k => L.push('| ' + k + ' | ' + R.map(r => r.per[k].ok + '/' + r.per[k].n).join(' | ') + ' |'));
const sel = (base.rounds || {}).select || 0;
L.push('', '## 关思考的估算（假设值，不是实测）', '',
  '基线共 ' + sel + ' 个选工具轮；若这些轮关思考，按每轮 ' + THINK_TOK + ' 个推理 token 估算，省约 ' + (sel * THINK_TOK) + ' token（整卷）。成文轮是否关要看 think-off 变体真调的分数，别按估算定。', '',
  '## 判读规则', '', '- 变体比基线全对数少、或分项任何一项对的条数少，一律不采用。',
  '- 同分且调用或 token 更少的，才进下一步评估；任何线上参数改动仍须用户点头。');
fs.writeFileSync(OUT, L.join('\n') + '\n'); console.log('已写 ' + OUT);
