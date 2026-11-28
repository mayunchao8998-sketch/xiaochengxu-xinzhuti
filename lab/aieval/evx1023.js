// -*- coding: utf-8 -*-
// 问088 L198 L236 L253：评测组纯函数（只读结果行，不调模型）。
//   L198 人工标注校准判分：一致率 ≥ 0.9 且 kappa ≥ 0.7 才算判分器可信；统计「模型比人宽松」的占比；每轮抽 5 条给人抽检。
//   L236 每题重采样 k 次取均值：题分 = k 次的通过比例，标准误 = sqrt(p(1-p)/k)。
//   L253 新题入库：附参考答案 ref；两位判者独立判，不一致即退题。人工标注本身待外部（业务经理、库管）。
const TH = { agree: 0.9, kappa: 0.7, minN: 20, spot: 5, minK: 2 };

// 两组 0/1 标注的一致率与 Cohen kappa；长度不等或为空一律不合格
function kappa(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || !a.length) return { n: 0, agree: 0, kappa: 0, ok: false, why: '标注长度不等或为空' };
  const n = a.length; let same = 0, a1 = 0, b1 = 0;
  for (let i = 0; i < n; i++) { const x = a[i] ? 1 : 0, y = b[i] ? 1 : 0; if (x === y) same++; a1 += x; b1 += y; }
  const po = same / n, pe = (a1 / n) * (b1 / n) + (1 - a1 / n) * (1 - b1 / n);
  const k = pe >= 1 ? (po >= 1 ? 1 : 0) : (po - pe) / (1 - pe);
  return { n, agree: po, kappa: k };
}

// L198：judge 是判分器给的 0/1，human 是人工 0/1；宽松 = 判分器判过而人判不过
function calibrate(judge, human) {
  const s = kappa(judge, human);
  if (s.why) return Object.assign({ ok: false }, s);
  let lenient = 0, strict = 0;
  for (let i = 0; i < s.n; i++) { if (judge[i] && !human[i]) lenient++; else if (!judge[i] && human[i]) strict++; }
  const ok = s.n >= TH.minN && s.agree >= TH.agree && s.kappa >= TH.kappa && lenient <= strict;
  const why = s.n < TH.minN ? '人工标注不足 ' + TH.minN + ' 条' : s.agree < TH.agree ? '一致率不足 ' + TH.agree : s.kappa < TH.kappa ? 'kappa 不足 ' + TH.kappa : lenient > strict ? '判分器比人宽松' : '';
  return { n: s.n, agree: s.agree, kappa: s.kappa, lenient, strict, lenientRate: lenient / s.n, ok, why };
}

// L198：每轮抽 TH.spot 条给人抽检（固定种子可复现；优先抽判过的，因为放水只出在判过里）
function spotCheck(rows, seed) {
  const list = (rows || []).filter(r => r && r.id !== undefined);
  const pass = list.filter(r => r.pass), rest = list.filter(r => !r.pass);
  let s = (Number(seed) || 1) >>> 0;
  const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  const shuf = xs => { const a = xs.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };
  return shuf(pass).concat(shuf(rest)).slice(0, TH.spot).map(r => r.id);
}

// L236：同一题多次作答（每次 0/1）→ 题分和标准误；次数不足 minK 不给分（不能一次判生死）
function resample(runs) {
  const xs = (runs || []).map(x => (x ? 1 : 0));
  if (xs.length < TH.minK) return { k: xs.length, score: null, se: null, ok: false, why: '重采样次数不足 ' + TH.minK };
  const p = xs.reduce((a, b) => a + b, 0) / xs.length;
  return { k: xs.length, score: p, se: Math.sqrt(p * (1 - p) / xs.length), ok: true };
}
// 按题聚合结果行 [{id,pass}]：返回每题 resample 和整体均分（整体均分按题均值再平均）
function resampleRows(rows) {
  const by = {};
  (rows || []).forEach(r => { if (r && r.id !== undefined) (by[r.id] = by[r.id] || []).push(!!r.pass); });
  const per = Object.keys(by).map(id => Object.assign({ id }, resample(by[id])));
  const good = per.filter(x => x.ok);
  const mean = good.length ? good.reduce((a, b) => a + b.score, 0) / good.length : null;
  const se = good.length ? Math.sqrt(good.reduce((a, b) => a + b.se * b.se, 0)) / good.length : null;
  return { per, mean, se, short: per.filter(x => !x.ok).map(x => x.id) };
}

// L253：新题入库门槛。judgeA/judgeB 是两位判者对「参考答案是否通过」的独立 0/1；缺任何一项或不一致即退
function admitCase(c) {
  const why = [];
  if (!c || typeof c !== 'object') return { ok: false, why: ['不是题'] };
  if (typeof c.ref !== 'string' || c.ref.trim().length < 4) why.push('缺参考答案 ref');
  const j = c.judges;
  if (!j || (j.a !== 0 && j.a !== 1) || (j.b !== 0 && j.b !== 1)) why.push('缺两位判者的独立判（待外部：业务经理＋库管）');
  else if (j.a !== j.b) why.push('两位判者不一致，退题');
  else if (j.a !== 1) why.push('两位都判参考答案不通过，题不可解');
  return { ok: !why.length, why };
}
// 批量：返回通过入库的题 id、退题及原因；两判整体一致率与 kappa 另算
function admitAll(cases) {
  const arr = cases || [], ok = [], out = [];
  arr.forEach(c => { const r = admitCase(c); (r.ok ? ok : out).push(r.ok ? c.id : { id: c && c.id, why: r.why }); });
  const both = arr.filter(c => c && c.judges && (c.judges.a === 0 || c.judges.a === 1) && (c.judges.b === 0 || c.judges.b === 1));
  const stat = both.length ? kappa(both.map(c => c.judges.a), both.map(c => c.judges.b)) : { n: 0, agree: 0, kappa: 0 };
  return { ok, out, stat };
}
module.exports = { TH, kappa, calibrate, spotCheck, resample, resampleRows, admitCase, admitAll };
// 命令行：node evx1023.js admit 题文件.json（题数组，含 ref、judges）→ 打印入库/退题和两判一致率、kappa；缺人工标注的列为「待外部」
if (require.main === module) {
  const fs = require('fs'); const [cmd, f] = process.argv.slice(2);
  if (cmd === 'admit' && f) { const r = admitAll(JSON.parse(fs.readFileSync(f, 'utf8'))); console.log(JSON.stringify(r, null, 1)); }
  else console.log('用法：node evx1023.js admit 题文件.json');
}
