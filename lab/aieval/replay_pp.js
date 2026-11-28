// -*- coding: utf-8 -*-
// 盈利与价格评测离线重判（第 36 轮）：取真模型落盘的 raw_output（答后格式化之前的原文，没有 raw_output 的行用 output），
// 重新过现有代码里的答后兜底（postfix＋profitFix）再判分。不调真模型、不碰密钥。
// node replay_pp.js <out.json> [--split train2] [--id pt17,pt08] [--show]
'use strict';
const fs = require('fs'); const path = require('path');
const A = __dirname; const SF = path.join(A, 'surfaces');
const { grade } = require(path.join(SF, 'profit_price', 'grade'));
require(path.join(SF, '_lib', 'env'));
const { postfix } = require(path.join(SF, '_lib', 'postfix'));
const PFX = require(path.join(A, '..', '..', 'cloudfunctions', 'ai', 'postfix.js'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const rows = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).rows;
const cases = JSON.parse(fs.readFileSync(path.join(SF, 'profit_price', 'cases.' + arg('split', 'train2') + '.json'), 'utf8'));
const only = (arg('id', '') || '').split(',').filter(Boolean);
let n = 0, ok = 0;
rows.forEach(r => {
  if (r.error || (only.length && only.indexOf(r.id) < 0)) return;
  const c = (Array.isArray(cases) ? cases : cases.cases).find(x => x.id === r.id); if (!c) return;
  const raw = r.raw_output !== undefined ? r.raw_output : r.output;
  const t = PFX.profitFix(postfix(raw), { role: c.role, q: c.input.q, data: c.input.data, today: '2026-10-16' });
  const g = grade(c, t); n++; if (g.pass) ok++;
  const fails = g.checks.filter(x => !x.ok).map(x => x.name + (x.why ? '：' + x.why : ''));
  console.log((g.pass ? 'PASS ' : 'FAIL ') + r.id + (r.pass ? '(原过)' : '(原错)') + (fails.length ? '  ' + fails.join('；') : ''));
  if (process.argv.indexOf('--show') > 0 && (!g.pass || r.pass !== g.pass)) console.log('   回答：' + t.replace(/\n/g, ' ⏎ '));
});
console.log('重判 ' + ok + '/' + n);
