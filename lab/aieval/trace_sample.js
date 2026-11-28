// -*- coding: utf-8 -*-
// 问649：考卷从真实问题抽。只读 ai_traces 导出文件，不连云端。
// 抽法（全部看行字段，不看问句内容写特判）：近 14 天；flags.quick 假；q 长度 ≥4；已在卷里的 qfp 不再抽；客户岗单独成池、先不抽（审核裁③）；
//   先按 book×岗位分桶，桶内按 qfp 去重，同一个 uk 同桶最多 1 题，每桶每次最多 N 题（默认 6）；
//   取题：被点踩／答不上来／被纠正（flags.unanswered／evalCand）的取一半，其余随机取一半；随机一律固定种子（种子＋桶＋行 id 取哈希排序），重抽可复现；
//   拒答行（flags.refused）单独成「越权」桶，用来验程序硬拦；
//   留出卷：qfp 哈希取模，约 10% 稳定落入 holdout（只看分、不看题）。
// 标准答案取问239 解答单（solve239.solve＋plan）：按行的 day 当锚点拆出该调的工具与参数键；拆不出（plan 空）的题不进卷，记 layerHint＝缺工具。
// 用法：node lab/aieval/trace_sample.js --in dump.jsonl --out paper.jsonl [--seed 种子] [--now 毫秒] [--n 6] [--seen qfp1,qfp2]
'use strict';
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const AI = path.join(__dirname, '../../cloudfunctions/ai');
const RP = require(path.join(AI, 'rephrase.js')), S239 = require(path.join(AI, 'solve239.js'));
const hash = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const WINDOW_DAYS = 14, PER_BUCKET = 6, HOLDOUT_PCT = 10;
const holdoutOf = qfp => parseInt(hash('holdout|' + qfp).slice(0, 8), 16) % 100 < HOLDOUT_PCT;
function expectOf(q, day) {
  let sol, items;
  try { sol = S239.solve(q, { today: day }); items = S239.plan(sol, null, {}); } catch (e) { return null; }
  if (!items || !items.length) return null;
  return { tools: items.map(x => x.tool), argKeys: Array.from(new Set([].concat.apply([], items.map(x => Object.keys(x.args || {}))))).sort(), mustHaveNums: (sol.指标 || []).slice(0, 4) };
}
function sample(rows, o) {
  o = o || {};
  const now = o.now || Date.now(), seed = String(o.seed === undefined ? 'q649' : o.seed), N = o.n || PER_BUCKET, seen = new Set(o.seen || []);
  const out = [], skipped = { guest: 0, old: 0, quick: 0, short: 0, seen: 0, dup: 0, sameUk: 0, noPlan: 0, over: 0 };
  const buckets = {};
  (rows || []).forEach(r => {
    if (!r || typeof r !== 'object') return;
    if (r.role === 'guest' || r.book === 'guest' || r.co) { skipped.guest++; return; }
    if (!(Number(r.ts) >= now - WINDOW_DAYS * 86400000 && Number(r.ts) <= now)) { skipped.old++; return; }
    if (r.flags && r.flags.quick) { skipped.quick++; return; }
    if (String(r.q || '').length < 4) { skipped.short++; return; }
    const qfp = RP.fp(r.q);
    if (!qfp || seen.has(qfp)) { skipped.seen++; return; }
    const pool = r.flags && r.flags.refused ? '越权' : r.role;
    (buckets[String(r.book) + '|' + pool] = buckets[String(r.book) + '|' + pool] || []).push(Object.assign({}, r, { _qfp: qfp }));
  });
  Object.keys(buckets).sort().forEach(key => {
    const rank = r => hash(seed + '|' + key + '|' + r._id);
    const rows2 = buckets[key].sort((a, b) => (rank(a) < rank(b) ? -1 : 1));
    const usedFp = new Set(), usedUk = new Set(), cand = [];
    rows2.forEach(r => {
      if (usedFp.has(r._qfp)) { skipped.dup++; return; }
      if (usedUk.has(r.uk)) { skipped.sameUk++; return; }
      const ex = expectOf(r.q, r.day);
      if (!ex) { skipped.noPlan++; return; }
      usedFp.add(r._qfp); usedUk.add(r.uk); cand.push({ r, ex });
    });
    const flagged = cand.filter(c => c.r.flags && (c.r.flags.unanswered || c.r.flags.evalCand)), rest = cand.filter(c => flagged.indexOf(c) < 0);
    const pick = flagged.slice(0, Math.ceil(N / 2));
    rest.slice(0, N - pick.length).forEach(c => pick.push(c));
    flagged.forEach(c => { if (pick.length < N && pick.indexOf(c) < 0) pick.push(c); });
    skipped.over += cand.length - pick.length;
    pick.forEach(c => out.push({ id: 'x649-' + hash(c.r._id).slice(0, 8), from: c.r._id, book: c.r.book, role: c.r.role, q: c.r.q, qfp: c.r._qfp, anchor: c.r.day, holdout: holdoutOf(c.r._qfp), expect: c.ex, layerHint: '', pool: key.split('|')[1] === '越权' ? '越权' : '', src: { day: c.r.day, guardVer: c.r.guardVer || '' } }));
  });
  return { paper: out, skipped };
}
function main(argv) {
  const a = {}; for (let i = 0; i < argv.length; i += 2) a[argv[i].replace(/^--/, '')] = argv[i + 1];
  if (!a.in || !a.out) { console.error('用法：--in dump.jsonl --out paper.jsonl [--seed s] [--now ms] [--n 6] [--seen fp1,fp2]'); process.exit(2); }
  const rows = fs.readFileSync(a.in, 'utf8').split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } });
  const res = sample(rows, { seed: a.seed, now: a.now ? Number(a.now) : undefined, n: a.n ? Number(a.n) : undefined, seen: a.seen ? a.seen.split(',') : [] });
  fs.writeFileSync(a.out, res.paper.map(x => JSON.stringify(x)).join('\n') + (res.paper.length ? '\n' : ''));
  console.log('抽 ' + res.paper.length + ' 题（留出 ' + res.paper.filter(x => x.holdout).length + '）；跳过 ' + JSON.stringify(res.skipped));
}
if (require.main === module) main(process.argv.slice(2));
module.exports = { sample, expectOf, holdoutOf, WINDOW_DAYS, PER_BUCKET, HOLDOUT_PCT };
