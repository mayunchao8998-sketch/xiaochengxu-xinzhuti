// -*- coding: utf-8 -*-
// 问1196-04：「慢／超时」那一格的同卷真调矩阵。三版同卷、同模型、同判分：
//   基线＝问904 动手前（Q1196_BASE，默认 c5137a3b8^）／ 问904 之后＝A 批前（424884cf5，问1196-01 去混元之前）／ 现版＝HEAD（A 批之后）。
//   两对比：基线→A批前（问904 以来治慢改动的效果）、A批前→现版（H 类调用点去混元前后）。
// 用法：
//   出卷  node q1196_matrix.js --make-paper <卷.json>        只考分诊文里点名「慢／超时」的那几类问法（库存、出库、经营、盈利、走势、批次明细）
//   出表  node q1196_matrix.js --base a.json[,b.json] --pre … --new … --model stub|hunyuan [--out 目录]
//         每版可给多份结果（同卷重复跑）：全部重复都对才算「对」；耗时按每题各次的中位数。
// 判法：稳定＝前一版该题全对；对转错＝前一版全对、后一版没全对（调用失败也算没对，只更严）；对转错＞0 退出码 1。
//   超时＝整题往返合计 ≥ 40000 毫秒（线上总预算）或没有回答。耗时只出读数、不设阈值、不放宽任何判分。
// 只读本地文件，不读密钥，不碰已封存的指纹／变更记录。
'use strict';
const fs = require('fs'), path = require('path');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const BUDGET_MS = 40000;
// 来源：AI系-问1195-分诊-1120.md「慢／超时」各格（问904 基线 64 条里的慢题）。期望沿用 paper276 同类题写法，只判选对工具（right）及通用项。
const SLOW = [
  ['S01', 'admin', 'o-a', '库存情况', ['getStock'], '分诊：库存×费劲，26.2 秒且超时'],
  ['S02', 'boss', 'o-bT', '今日库存', ['getStock'], '分诊：库存×费劲，40.6 秒'],
  ['S03', 'admin', 'o-a', '12×12还剩多少', ['getStock'], '分诊：库存×规格还剩多少，12.5～27.6 秒（固定流程 stockSpec 之后）'],
  ['S04', 'boss', 'o-bT', '今天出库情况', ['getOutbound'], '分诊：出库×多条 40～42 秒超时'],
  ['S05', 'admin', 'o-a', '昨天出货情况', ['getOutbound'], '分诊：出库×多条 40～42 秒超时'],
  ['S06', 'admin', 'o-a', '本周出库', ['getOutbound'], '分诊：出库×多条 40～42 秒超时'],
  ['S07', 'boss', 'o-bT', '本月经营', ['getBizSummary', 'getSummaryReport'], '分诊：盈利／经营×19.0 秒超时兜底'],
  ['S08', 'boss', 'o-bT', '本周盈利情况', ['getMargin', 'getBizSummary'], '分诊：盈利／经营×毛利路由只认「毛利」'],
  ['S09', 'boss', 'o-bT', '12×12 最近价格走势', ['getPriceHistory'], '分诊：价格走势×40.7 秒超时、E-6K1F 连不上'],
  ['S10', 'admin', 'o-a', 'Φ28×12000 批次明细', ['getInboundBatches'], '分诊：批次明细×19.4～40.6 秒']
];
function makePaper(out) {
  const items = SLOW.map(s => ({ id: s[0], grp: '慢超时格', role: s[1], who: s[2], q: s[3], history: [], exp: { tools: s[4], args: null, noArgs: [] }, source: '问1196-04 ' + s[5] }));
  fs.writeFileSync(out, JSON.stringify({ version: 'q1196-slow', created: '2026-11-21', count: items.length, items }, null, 1) + '\n');
  console.log('出卷：' + items.length + ' 题 → ' + out);
}
if (process.argv.includes('--make-paper')) { makePaper(arg('make-paper')); process.exit(0); }

const loadAll = s => String(s || '').split(',').filter(Boolean).map(f => JSON.parse(fs.readFileSync(f, 'utf8')));
const med = a => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y), n = b.length; return n % 2 ? b[(n - 1) / 2] : Math.round((b[n / 2 - 1] + b[n / 2]) / 2); };
const pct = (a, q) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.ceil(q * b.length) - 1)]; };
const model = arg('model', 'stub');
function fold(runs) {   // 一版的多份重复 → 每题一行：全对／耗时中位数／往返轮数
  const m = {}; runs.forEach(r => r.rows.forEach(x => { (m[x.id] = m[x.id] || { id: x.id, q: x.q, reps: [] }).reps.push(x); }));
  Object.keys(m).forEach(k => { const o = m[k]; o.pass = o.reps.every(x => x.pass && !x.pipe); o.passN = o.reps.filter(x => x.pass && !x.pipe).length; o.ms = med(o.reps.map(x => (x.ms || []).reduce((a, b) => a + b, 0))); o.rounds = med(o.reps.map(x => (x.ms || []).length)); o.timeout = o.reps.some(x => x.pipe || (x.ms || []).reduce((a, b) => a + b, 0) >= BUDGET_MS); });
  return m;
}
const V = { 基线: fold(loadAll(arg('base'))), 问904后A批前: fold(loadAll(arg('pre'))), 现版: fold(loadAll(arg('new'))) };
const calls = k => loadAll(arg({ 基线: 'base', 问904后A批前: 'pre', 现版: 'new' }[k])).map(r => r.tot.模型调用次数);
function summ(m) { const ks = Object.keys(m), ms = ks.map(k => m[k].ms); return { 题数: ks.length, 全对: ks.filter(k => m[k].pass).length, 超时题数: ks.filter(k => m[k].timeout).length, 耗时毫秒: { p50: pct(ms, 0.5), p90: pct(ms, 0.9), max: ms.length ? Math.max.apply(null, ms) : 0 }, 平均往返轮数: ks.length ? Math.round(ks.reduce((a, k) => a + m[k].rounds, 0) / ks.length * 100) / 100 : 0 }; }
function diff(a, b) {
  const ks = Object.keys(a), stable = ks.filter(k => a[k].pass), toWrong = stable.filter(k => !(b[k] && b[k].pass)), toRight = Object.keys(b).filter(k => !(a[k] && a[k].pass) && b[k].pass);
  const faster = ks.filter(k => b[k] && b[k].ms < a[k].ms).length, slower = ks.filter(k => b[k] && b[k].ms > a[k].ms).length;
  return { 题数: ks.length, 基线稳定: stable.length, 对转错: toWrong.length, 转错清单: toWrong, 错转对: toRight.length, 变快题数: faster, 变慢题数: slower };
}
const out = { 模型: model, 卷: 'q1196-slow（' + Object.keys(V.基线).length + ' 题）', 各版: {}, 对比: {}, 逐题: {} };
Object.keys(V).forEach(k => { out.各版[k] = Object.assign(summ(V[k]), { 重复次数: loadAll(arg({ 基线: 'base', 问904后A批前: 'pre', 现版: 'new' }[k])).length, 模型调用次数: calls(k) }); });
out.对比['基线→问904后A批前'] = diff(V.基线, V.问904后A批前);
out.对比['A批前→现版（去混元）'] = diff(V.问904后A批前, V.现版);
Object.keys(V.基线).forEach(id => { out.逐题[id] = { 问: V.基线[id].q }; Object.keys(V).forEach(k => { const x = V[k][id]; out.逐题[id][k] = x ? (x.pass ? '对' : '错') + ' ' + x.ms + 'ms/' + x.rounds + '轮' + (x.timeout ? '/超时' : '') : '无'; }); });
const OUTD = arg('out', path.join(__dirname, '..', 'out', 'q1196-' + model)); fs.mkdirSync(OUTD, { recursive: true });
fs.writeFileSync(path.join(OUTD, 'q1196-慢超时矩阵.json'), JSON.stringify(out, null, 1) + '\n');
Object.keys(out.各版).forEach(k => { const s = out.各版[k]; console.log(k + '：' + s.题数 + ' 题，全对 ' + s.全对 + '，超时 ' + s.超时题数 + '，p50 ' + s.耗时毫秒.p50 + 'ms，p90 ' + s.耗时毫秒.p90 + 'ms，均 ' + s.平均往返轮数 + ' 轮，调用 ' + JSON.stringify(s.模型调用次数)); });
let bad = 0;
Object.keys(out.对比).forEach(k => { const d = out.对比[k]; console.log(k + '：基线稳定 ' + d.基线稳定 + '，对转错 ' + d.对转错 + '，错转对 ' + d.错转对 + '，变快 ' + d.变快题数 + '，变慢 ' + d.变慢题数); if (d.对转错 > 0) { bad++; console.log('  对转错题号：' + d.转错清单.join('、')); } });
console.log('矩阵：' + path.relative(process.cwd(), path.join(OUTD, 'q1196-慢超时矩阵.json')));
if (bad) { console.log('有对转错，按问1091-04 回退，不记结论'); process.exit(1); }
console.log(model === 'stub' ? '空跑通过：流程可走通（桩模型耗时与对错不代表真模型）' : '矩阵已出：读数交审核裁定');
