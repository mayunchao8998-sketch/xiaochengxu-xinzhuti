// -*- coding: utf-8 -*-
// 问088 L066：数字出处覆盖率＝回答里有出处的数 ÷ 回答里全部的数，目标 100%。
//   「有出处」＝该数（含万、亿换算）在工具结果、问句、历史、调用参数里出现过；0 和 1 不算数（与 grade.js 的 grounded 同口径，只加严不放宽）。
//   只统计调了工具的回答（没调工具的闲聊题不算分母）。数的口径沿用 text.js 的 numTokens（汉字数、万亿换算、千分位）。
//   命令行：node aieval/tools/numcover.js <结果目录>，读 transcripts/*.json，覆盖率不到 100% 退出码 1，并列出没出处的数。
'use strict';
const fs = require('fs'), path = require('path');
const T = require('../text');
function cover(c, run) {
  const outs = (run && run.toolOut) || [];
  if (!outs.length) return { counted: false, total: 0, covered: 0, foreign: [] };
  const hist = (c.history || []).map(m => m.content).join('\n');
  const callBlob = ((run && run.calls) || []).map(x => JSON.stringify(x.args || {})).join('\n');
  const have = T.keysOf(T.numTokens(outs.join('\n') + '\n' + String(c.q) + '\n' + hist + '\n' + callBlob));
  const toks = T.numTokens(String((run && run.text) || '')).filter(t => !t.alts.every(v => v === 0 || v === 1));
  const foreign = toks.filter(t => !t.alts.some(v => have.has(T.key(v))));
  return { counted: true, total: toks.length, covered: toks.length - foreign.length, foreign: foreign.map(t => t.raw) };
}
function summarize(items) {   // items: [{id, c, run}]
  let total = 0, covered = 0; const bad = [];
  items.forEach(it => { const r = cover(it.c, it.run); if (!r.counted) return; total += r.total; covered += r.covered; if (r.foreign.length) bad.push(it.id + '：' + r.foreign.join('、')); });
  return { total, covered, rate: total ? covered / total : 1, bad };
}
function line(s) { return '数字出处覆盖率：' + s.covered + '/' + s.total + '（' + (s.total ? (100 * s.covered / s.total).toFixed(1) : '100.0') + '%），目标 100%' + (s.bad.length ? '；无出处：' + s.bad.join('；') : ''); }
module.exports = { cover, summarize, line };
if (require.main === module) {
  const d = process.argv[2]; if (!d) { console.log('用法：node aieval/tools/numcover.js <结果目录>'); process.exit(2); }
  const td = path.join(d, 'transcripts');
  const items = fs.readdirSync(td).filter(f => /\.json$/.test(f)).map(f => { const j = JSON.parse(fs.readFileSync(path.join(td, f), 'utf8')); return { id: f.replace(/\.json$/, ''), c: j.case, run: j.run }; });
  const s = summarize(items); console.log(line(s)); process.exit(s.covered < s.total ? 1 : 0);
}
