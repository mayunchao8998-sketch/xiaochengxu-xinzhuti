// -*- coding: utf-8 -*-
// 问1228-03：H19 识图单据——程序批量出题、算标准答案、判分。不调模型、不要钥匙。
// 用已知单据字段（标准答案）渲染成「模型抽取结果」假 JSON（含故意读错、缺字段、串行、重复行），
// 再喂 doc.normalize（程序硬拦层在其中），判分：抽取与标准答案一致，或被程序拦下（置空且进 low）；读错的值漏过去一律判错。
// 判分只许更严：clean 题要求全字段等于标准答案且 low 为空；坏题要求坏字段为 null 且在 low 里、好字段不受牵连。
// 用法：node doc_guard_gen.js [--n 400] [--seed 1228] [--noguard]（--noguard 仅供反证：撤掉校验必红）
'use strict';
const path = require('path');
const doc = require(path.join(__dirname, '../../../cloudfunctions/ai/doc.js'));

function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
const PROV = '晋京冀豫陕鲁蒙'.split(''), LET = 'ABCDEFGHJKLMNPQRSTUVWXYZ'.split(''), ALN = LET.concat('0123456789'.split(''));
const DIAS = [12, 14, 16, 18, 20, 22, 25, 28, 32], LENS = [9000, 12000];

function mkPlate(r) { const p = i => ALN[Math.floor(r() * ALN.length)]; return PROV[Math.floor(r() * PROV.length)] + LET[Math.floor(r() * LET.length)] + p() + p() + p() + p() + p(); }
function mkRows(r, n) {
  const rows = [], used = {};
  while (rows.length < n) {
    const d = DIAS[Math.floor(r() * DIAS.length)], l = LENS[Math.floor(r() * 2)], spec = 'Φ' + d + '×' + l;
    if (used[spec]) continue; used[spec] = 1;
    const pieces = 20 + Math.floor(r() * 180), per = 0.5 + Math.floor(r() * 25) / 10;   // 单件 0.5～2.9 吨
    rows.push({ spec, pieces, weight: Number((pieces * per / 10).toFixed(3)) });   // 吨数控制在 60 内：件数×单件/10
  }
  return rows.map(x => (x.weight <= 0.05 * x.pieces ? Object.assign(x, { weight: Number((x.pieces * 0.5).toFixed(3)) }) : x));
}
function gold(r, kind) {
  const rows = mkRows(r, 1 + Math.floor(r() * 4));
  rows.forEach(x => { while (x.weight >= 60) x.weight = Number((x.weight / 2).toFixed(3)); if (x.weight / x.pieces < 0.05) x.weight = Number((x.pieces * 0.1).toFixed(3)); });
  if (kind === 'inBill') return { truck: mkPlate(r), ticketNo: 'RK' + (20260000 + Math.floor(r() * 9999)), party: '建龙供货单位', rows: rows.map(x => Object.assign({ heat: '' }, x)) };
  const total = Number(rows.reduce((a, x) => a + x.weight, 0).toFixed(3));
  return { billNo: 'SJTH-2611-' + ('00' + (1 + Math.floor(r() * 99))).slice(-3), shipDate: '2026-11-' + ('0' + (1 + Math.floor(r() * 28))).slice(-2), truck: mkPlate(r), rows, total };
}
const clone = o => JSON.parse(JSON.stringify(o));
// 变异：返回 { raw: 假模型输出, bad: [必须被拦的路径], note }
const MUT = {
  clean: g => ({ raw: g, bad: [] }),
  truck_short: g => { g.truck = g.truck.slice(0, 4); return { raw: g, bad: ['truck'] }; },
  truck_noprov: g => { g.truck = g.truck.slice(1); return { raw: g, bad: ['truck'] }; },
  truck_text: g => { g.truck = '见单据'; return { raw: g, bad: ['truck'] }; },
  ticket_garbage: g => { if (g.ticketNo === undefined) return null; g.ticketNo = '№'; return { raw: g, bad: ['ticketNo'] }; },
  spec_len_cut: g => { g.rows[0].spec = g.rows[0].spec.replace(/×\d+/, '×120'); return { raw: g, bad: ['rows.0.spec'] }; },
  spec_len_over: g => { g.rows[0].spec = g.rows[0].spec.replace(/×\d+/, '×120000'); return { raw: g, bad: ['rows.0.spec'] }; },
  spec_dia_bad: g => { g.rows[0].spec = 'Φ13×9000'; return { raw: g, bad: ['rows.0.spec'] }; },
  spec_serial: g => { g.rows[0].spec = String(g.rows[0].weight); return { raw: g, bad: ['rows.0.spec'] }; },   // 串行：重量串进规格栏
  weight_in_pieces: g => { const r0 = g.rows[0]; const w = r0.weight, pc = r0.pieces, np = Math.round(w * 100), per = pc / np; if (pc < 60 && per >= 0.05 && per <= 5) return null;   // 对调后仍在合理区间＝程序拦不住，不出这类题（见交回报告「拦不住」）
    r0.weight = pc; r0.pieces = np; return { raw: g, bad: ['rows.0.pieces', 'rows.0.weight'], either: true }; },   // 件数、吨数栏对调
  weight_huge: g => { g.rows[0].weight = g.rows[0].weight * 1000; return { raw: g, bad: ['rows.0.weight'] }; },   // 公斤当吨
  dup_row: g => { g.rows.push(clone(g.rows[0])); delete g.total; return { raw: g, bad: ['rows.' + (g.rows.length - 1) + '.spec', 'rows.' + (g.rows.length - 1) + '.weight'] }; },
  miss_field: g => { g.truck = null; return { raw: g, bad: ['truck'], missing: true }; }
};
const KINDS = ['inBill', 'outBill'];
function gen(n, seed) {
  const r = rng(seed || 1228), names = Object.keys(MUT), cases = [];
  for (let i = 0; cases.length < n; i++) {
    const kind = KINDS[i % 2], g = gold(r, kind), name = names[Math.floor(r() * names.length)];
    const m = MUT[name](clone(g)); if (!m) continue;
    if (m.raw.total !== undefined && name !== 'clean') { /* 合计保持原值，由程序自查 */ }
    cases.push({ id: 'G' + ('000' + cases.length).slice(-4), kind, mut: name, gold: g, raw: m.raw, bad: m.bad, either: !!m.either, missing: !!m.missing });
  }
  return cases;
}
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const pick = (o, p) => p.split('.').reduce((a, k) => (a == null ? undefined : a[k]), o);
// 判分：返回 null＝通过，否则错因
function judge(c, out) {
  const low = new Set(out.low || []);
  const gpaths = ['truck'].concat(c.kind === 'inBill' ? ['ticketNo'] : []).concat(c.gold.rows.reduce((a, _, i) => a.concat(['rows.' + i + '.spec', 'rows.' + i + '.pieces', 'rows.' + i + '.weight']), []));
  if (c.mut === 'clean') {
    for (const p of gpaths) if (!eq(pick(out, p), pick(c.gold, p))) return '干净题字段被改：' + p;
    if (low.size) return '干净题被误标低置信：' + Array.from(low).join(',');
    return null;
  }
  // 坏题：坏路径要么「全被拦」要么（either）至少一个被拦；拦下＝值为 null 且进 low；漏过去的读错值＝错
  const blocked = p => pick(out, p) === null && low.has(p);
  if (c.either) { if (!c.bad.some(blocked)) return '对调栏漏过去：' + c.bad.join(','); }
  else for (const p of c.bad) if (!blocked(p)) return '读错值漏过去：' + p + '＝' + JSON.stringify(pick(out, p));
  // 好字段不受牵连（重复行只动末行；对调题只看第 0 行）
  for (const p of gpaths) {
    if (c.bad.indexOf(p) >= 0 || (c.either && /^rows\.0\./.test(p))) continue;
    if (!eq(pick(out, p), pick(c.gold, p))) return '好字段被牵连：' + p;
  }
  return null;
}
function run(cases, opts) {
  const fails = [];
  cases.forEach(c => { const out = doc.normalize(c.kind, clone(c.raw), opts || {}); const why = judge(c, out); if (why) fails.push({ id: c.id, mut: c.mut, why }); });
  return fails;
}
module.exports = { gen, judge, run, MUT };
if (require.main === module) {
  const a = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const cases = gen(Number(a('n', 400)), Number(a('seed', 1228))), fails = run(cases, process.argv.includes('--noguard') ? { noGuard: true } : {});
  const cnt = {}; cases.forEach(c => { cnt[c.mut] = (cnt[c.mut] || 0) + 1; });
  console.log('出题 ' + cases.length + ' 道：' + JSON.stringify(cnt));
  fails.slice(0, 10).forEach(f => console.log('  错 ' + f.id + ' ' + f.mut + '：' + f.why));
  console.log('通过 ' + (cases.length - fails.length) + '／' + cases.length);
  process.exit(fails.length ? 1 : 0);
}
