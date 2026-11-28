// -*- coding: utf-8 -*-
// 问355 量清：按段统计一次问答的耗时与往返次数（假模型＋假库，段结构是真的、毫秒是模拟的）。
// 用法：node lab/aieval/speedprobe.js [--paper paper350.json] [--n 30] [--db 30] [--model 0] [--out 结果.json]
//   --db N     假库每次读写模拟 N 毫秒（真库约 20～60；只用来让「串行读库」显形，不是实测）
//   --model N  假模型每次往返模拟 N 毫秒（默认 0；真混元 10～25 秒，测不了，见问197 既有记录）
// 分段：前置（进来→第一次模型或取数）、取数（asst.answer 墙钟）、模型（往返次数与墙钟）、后处理（最后一次模型/取数→返回，含自检、落库）
'use strict';
const path = require('path'), fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const N = Number(arg('n', 30)), DBMS = Number(arg('db', 30)), MODMS = Number(arg('model', 0)), OUT = arg('out', '');
const ROOT = path.resolve(arg('root', path.join(__dirname, '..', '..')));
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const TL = { db: [], model: [], tool: [], t0: 0 };
// 假库：每次读写等 DBMS 毫秒，并记时间点
const stub = require(path.join(ROOT, 'lab', 'stubs', 'wx-server-sdk.js'));
const q0 = stub.database().collection('x'), QP = Object.getPrototypeOf(q0);
['get', 'count', 'add', 'update', 'remove', 'set'].forEach(k => { const f = QP[k]; if (typeof f !== 'function') return; QP[k] = async function () { const a = Date.now(); if (DBMS) await sleep(DBMS); const r = await f.apply(this, arguments); TL.db.push([a, Date.now(), k, this && this.name]); return r; }; });
const dp = Object.getPrototypeOf(q0.doc('x')); const dget = (q0.doc('x') || {}).get;
const docOrig = QP.doc; QP.doc = function () { const d = docOrig.apply(this, arguments); ['get', 'set', 'update', 'remove'].forEach(k => { const f = d[k]; if (typeof f !== 'function') return; d[k] = async function () { const a = Date.now(); if (DBMS) await sleep(DBMS); const r = await f.apply(this, arguments); TL.db.push([a, Date.now(), 'doc.' + k]); return r; }; }); return d; };
// 取数：assistant.answer
// 模型：包 runOnce 的 inner
const H = require(path.join(ROOT, 'lab', 'aieval', 'harness.js')); const run0 = H.runOnce;
const asst = require(path.join(ROOT, 'cloudfunctions', 'ai', 'assistant.js'));
const ans0 = asst.answer; asst.answer = async function () { const a = Date.now(); try { return await ans0.apply(this, arguments); } finally { TL.tool.push([a, Date.now()]); } };
const per = []; let CURID = '';
H.runOnce = async function (c, inner) {
  TL.db = []; TL.model = []; TL.tool = []; TL.t0 = Date.now();
  const wrapped = async p => { const a = Date.now(); if (MODMS) await sleep(MODMS); try { return await inner(p); } finally { TL.model.push([a, Date.now(), (p.tools && p.tools.length) || 0, JSON.stringify(p.messages).length]); } };
  const r = await run0.call(this, c, wrapped); const t1 = Date.now();
  const m = TL.model, t = TL.tool, d = TL.db;
  const firstWork = Math.min.apply(null, [].concat(m.map(x => x[0]), t.map(x => x[0]), [t1]));
  const lastWork = Math.max.apply(null, [TL.t0].concat(m.map(x => x[1]), t.map(x => x[1])));
  // 前置里的串行读库：按时间排序后，互不重叠的读库段数＝串行深度
  const pre = d.filter(x => x[0] < firstWork).sort((a, b) => a[0] - b[0]); let depth = 0, end = 0; pre.forEach(x => { if (x[0] >= end) { depth++; end = x[1]; } else end = Math.max(end, x[1]); });
  const post = d.filter(x => x[0] >= lastWork);
  per.push({ ordN: d.filter(x => x[3] === 'orders' && x[2] === 'get').length, id: c.id, q: c.q, ans: require('crypto').createHash('md5').update(String(r && r.text || r && r.error || '')).digest('hex').slice(0, 10), total: t1 - TL.t0, pre: firstWork - TL.t0, preDb: pre.length, preDbSerial: depth, tool: t.reduce((s, x) => s + x[1] - x[0], 0), toolN: t.length, modelN: m.length, model: m.reduce((s, x) => s + x[1] - x[0], 0), modelChars: m.map(x => x[3]), post: t1 - lastWork, postDb: post.length, dbN: d.length });
  return r;
};
// 抽样：每 5 个取 1 个，跨族跨岗位
const paperName = arg('paper', 'paper350.json'); const PAPER = JSON.parse(fs.readFileSync(path.join(__dirname, paperName), 'utf8'));
const step = Math.max(1, Math.floor(PAPER.items.length / N)); const ids = PAPER.items.filter((_, i) => i % step === 0).slice(0, N).map(i => i.id);
process.argv.push('--only', ids.join(','), '--paper', paperName, '--model', 'stub');
process.on('exit', () => {
  const avg = k => Math.round(per.reduce((s, r) => s + r[k], 0) / Math.max(1, per.length));
  const mx = k => Math.max.apply(null, per.map(r => r[k]));
  const sum = {
    题数: per.length, 假库每次毫秒: DBMS, 假模型每次毫秒: MODMS,
    前置: { 均毫秒: avg('pre'), 最长: mx('pre'), 均读库次数: +(per.reduce((s, r) => s + r.preDb, 0) / per.length).toFixed(1), 均串行深度: +(per.reduce((s, r) => s + r.preDbSerial, 0) / per.length).toFixed(1) },
    取数: { 均毫秒: avg('tool'), 均次数: +(per.reduce((s, r) => s + r.toolN, 0) / per.length).toFixed(2) },
    模型: { 均往返次数: +(per.reduce((s, r) => s + r.modelN, 0) / per.length).toFixed(2), 均毫秒: avg('model'), 均每次送入字符: Math.round(per.reduce((s, r) => s + r.modelChars.reduce((a, b) => a + b, 0), 0) / Math.max(1, per.reduce((s, r) => s + r.modelN, 0))), 一次也没调模型的题: per.filter(r => !r.modelN).length },
    后处理: { 均毫秒: avg('post'), 均读写库次数: +(per.reduce((s, r) => s + r.postDb, 0) / per.length).toFixed(1) },
    订单表: { 均读次数: +(per.reduce((s, r) => s + r.ordN, 0) / per.length).toFixed(2) },
    整题: { 均毫秒: avg('total'), 最长: mx('total') }
  };
  console.log('SPEEDPROBE ' + JSON.stringify(sum));
  if (OUT) fs.writeFileSync(OUT, JSON.stringify({ sum, per }, null, 1));
});
require(path.join(ROOT, 'lab', 'aieval', 'run276.js'));
