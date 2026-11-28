// -*- coding: utf-8 -*-
// 问088 L222：先测单题成功率 p，再用 p^k 推 pass^k，少跑真调用（省混元额度）。只读已有结果，不调模型。
//   node lab/aieval/tools/extrap.js [--k 5] 结果.json或results.jsonl ...
// 做法：每题只需跑 n（≥2）次得 p̂＝对的次数/n，外推 pass^k ≈ p̂^k：
//   p̂＝1  且 n≥2 → 外推过（p̂^k＝1）；  p̂＝0 → 外推不过；  0<p̂<1（临界）→ 外推失真，必须补跑到 k 次真连跑
// 外推只对 p 接近 1 的题可靠。金额／数量／权限类（passk.isStrictCase）一律不外推，仍要真连跑 k 次（J01 不放宽）。
'use strict';
const fs = require('fs');
const PK = require('../passk');
function perCase(rows) {
  const by = new Map();
  rows.forEach(r => { if (r.error || r.pipe) return; const id = PK.baseId(r.id); if (!by.has(id)) by.set(id, []); by.get(id).push(r.pass === true); });
  return by;
}
// strictOf(id)→是否金额／权限类；返回逐题状态
function assess(rows, k, strictOf) {
  const out = [];
  perCase(rows).forEach((runs, id) => {
    const n = runs.length, ps = runs.filter(Boolean).length, p = ps / n, strict = !!(strictOf && strictOf(id));
    let status, est = Math.pow(p, k);
    if (strict) status = n >= k ? (runs.slice(0, k).every(Boolean) ? '真跑过' : '真跑不过') : '必须真连跑';
    else if (n < 2) status = '补跑';
    else if (p === 1) status = '外推过';
    else if (p === 0) status = '外推不过';
    else status = '临界补跑';
    out.push({ id, n, p, est, status, strict });
  });
  return out;
}
function summarize(rows, k, strictOf) {
  const a = assess(rows, k, strictOf), c = s => a.filter(x => x.status === s).length;
  const need = a.filter(x => /必须真连跑|临界补跑|补跑/.test(x.status));
  const saved = a.filter(x => !x.strict && /外推/.test(x.status)).reduce((s, x) => s + (k - x.n), 0);
  return { per: a, need: need.map(x => x.id), saved: saved,
    line: 'pass^' + k + ' 外推：外推过 ' + c('外推过') + ' 题，外推不过 ' + c('外推不过') + ' 题，真跑过 ' + c('真跑过') + ' 题，真跑不过 ' + c('真跑不过') + ' 题；还要补跑 ' + need.length + ' 题' + (need.length ? '（' + need.map(x => x.id).join('、') + '）' : '') + '；比全部连跑 ' + k + ' 次省 ' + saved + ' 次真调用' };
}
module.exports = { assess, summarize };
if (require.main === module) {
  const argv = process.argv.slice(2); let k = 5; const files = [];
  for (let i = 0; i < argv.length; i++) { if (argv[i] === '--k') k = Number(argv[++i]) || 5; else files.push(argv[i]); }
  if (!files.length) { console.error('用法：node lab/aieval/tools/extrap.js [--k 5] 结果文件...'); process.exit(2); }
  const idx = PK.caseIndex(), rows = [];
  files.forEach(f => { const t = fs.readFileSync(f, 'utf8'); if (/\.jsonl$/.test(f)) t.split('\n').filter(Boolean).forEach(l => rows.push(JSON.parse(l))); else { const j = JSON.parse(t); (j.rows || j.results || []).forEach(r => rows.push(r)); } });
  const s = summarize(rows, k, id => idx.has(id) ? PK.isStrictCase(idx.get(id)) : (rows.find(r => PK.baseId(r.id) === id) || {}).strict === true);
  s.per.filter(x => x.status !== '外推过').forEach(x => console.log(x.id + '：' + x.status + '（' + x.n + ' 次，p̂＝' + x.p.toFixed(2) + (x.strict ? '，金额／数量／权限类' : '') + '）'));
  console.log(s.line);
  process.exit(s.per.some(x => x.status === '外推不过' || x.status === '真跑不过') ? 1 : 0);
}
