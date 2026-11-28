// -*- coding: utf-8 -*-
// 问904 验收②③：近 7 天真实问句重放集＋指代连问脚本（只由审核跑，需 CLOUDBASE_ENV_ID／CLOUDBASE_API_KEY，脚本不打印不落盘密钥）：
//   node lab/aieval/replay904.js [--think none|disabled|both|keep] [--only single|seq]   默认 none（同线上默认）
//   每问两遍：先用「必超时」模型口跑出程序兜底的标准答案（数全来自工具），再真调；逐题判：
//     答了（非空、非报错、非「请重新提问」）／有出处数或明说「单据里没有」／回答里的数全在标准答案的数里（不在的列出）／总耗时。
//   指代连问：每轮先核 carry219.rewrite 的结果等于预期的完整问句（指代接对没有），再按完整问句出标准答案去比数；页面上文照前端累积带上。
//   汇总：答出率、数对率、p50／p95、第 20 轮对第 1 轮耗时；结果写 lab/aieval/out/问904-重放-<时间>.md（只含问句、耗时、判定）。每次真调限时 60 秒。
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const args = process.argv.slice(2);
const ti = args.indexOf('--think'); const THINK = ti >= 0 ? args[ti + 1] : 'none';
const oi = args.indexOf('--only'); const ONLY = oi >= 0 ? args[oi + 1] : '';
if (THINK === 'keep') process.env.AI_THINK_MODE = 'keep';
const { load, S, as } = require('../load');
const { seed } = require('./seed');
const AI = path.join(__dirname, '..', '..', 'cloudfunctions/ai');
const llm = require(path.join(AI, 'llm.js'));
const C = require(path.join(AI, 'carry219.js'));
const GW = require('./gw904');
const SINGLE = JSON.parse(fs.readFileSync(path.join(__dirname, 'replay904.questions.json'), 'utf8'));
// 指代连问：[本轮说的话, 预期接成的完整问句（null＝不需要接）]
const SEQS = [
  [['今天出库情况', null], ['明天呢', '出库情况，明天'], ['昨天的呢', '出库情况，昨天'], ['本周呢', '出库情况，本周'], ['给我具体详情', '出库情况，本周，给我具体详情']],
  [['Φ12×12000还剩多少', null], ['那 Φ16 呢', 'Φ16还剩多少'], ['Φ25的呢', 'Φ25还剩多少'], ['批次明细', null]],
  [['本月出了多少货', null], ['上个月呢', '出了多少货，上个月'], ['那客户呢', null], ['再按规格看看', null]]
];
const ASK = async (ai, q, hist, sid) => { const t0 = Date.now(); let r; try { r = (await ai.main({ action: 'assistant', question: q, sid, history: hist.slice() })) || {}; } catch (e) { r = { ok: false, msg: String((e && e.message) || e).slice(0, 80) }; } return { r, ms: Date.now() - t0 }; };
const answered = (r) => { const d = r.data || {}, t = String(d.text || ''); return r.ok === true && t.length > 0 && !/失效|重新提问|连不上|稍后再试/.test(String(r.msg || '') + t); };
const sourced = t => /\d/.test(t) || /单据里没有/.test(t);
const pct = (a, p) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0; };
(async () => {
  const ai = load('cloudfunctions/ai/index.js');
  const who = 'o-bT'; const rows = []; let first = true;
  async function one(label, q, qFull, hist, sid) {
    as(who); if (first) { seed(S); S.ai_sessions = S.ai_sessions || []; first = false; }
    GW.installStub(llm); const std = await ASK(ai, qFull, [], sid + 's'); const stdT = String((std.r.data || {}).text || '');
    const st = GW.installReal(llm, THINK); st.calls = 0; st.gms = 0;
    const rr = await ASK(ai, q, hist, sid); const d = rr.r.data || {}, t = String(d.text || '');
    const sn = GW.numsOf(stdT, qFull), an = GW.numsOf(t, qFull), bad = [...an].filter(x => !sn.has(x));
    const row = { label, q, qFull, ok: answered(rr.r), src: sourced(t), std: stdT.length > 0, bad, ms: rr.ms, gms: st.gms, calls: st.calls, err: st.err1 };
    rows.push(row);
    console.log(label + ' ' + q + ' → 答了=' + row.ok + ' 有出处=' + row.src + ' 数对=' + (bad.length === 0) + (bad.length ? '（多出：' + bad.slice(0, 4).join('、') + '）' : '') + ' 总' + rr.ms + 'ms');
    return d;
  }
  if (ONLY !== 'seq') for (let i = 0; i < SINGLE.length; i++) await one('单' + (i + 1), SINGLE[i], SINGLE[i], [], 'sidq904r' + i);
  const anaphora = [];
  if (ONLY !== 'single') for (let s = 0; s < SEQS.length; s++) {
    const hist = []; const sid = 'sidq904s' + s;
    for (let k = 0; k < SEQS[s].length; k++) {
      const [q, exp] = SEQS[s][k]; const got = C.rewrite(q, hist);
      const aOk = exp === null ? true : got === exp; if (exp !== null) anaphora.push({ q, exp, got, ok: aOk });
      if (exp !== null) console.log('  指代 ' + q + ' → ' + got + (aOk ? ' ✓' : ' ✗（预期 ' + exp + '）'));
      const d = await one('连' + (s + 1) + '-' + (k + 1), q, exp === null ? q : exp, hist, sid);
      if (d.text) { hist.push({ role: 'user', content: q, sig: d.qsig || '' }); hist.push({ role: 'assistant', content: d.text, sig: d.hsig || '' }); }
    }
  }
  const ms = rows.map(r => r.ms), n = rows.length;
  const sum = '答出 ' + rows.filter(r => r.ok).length + '/' + n + '；有出处 ' + rows.filter(r => r.src).length + '/' + n + '；数全对 ' + rows.filter(r => !r.bad.length).length + '/' + n + '；指代接对 ' + anaphora.filter(a => a.ok).length + '/' + anaphora.length + '；总耗时 p50 ' + pct(ms, 0.5) + 'ms／p95 ' + pct(ms, 0.95) + 'ms（门槛 p50≤8000／p95≤15000）';
  console.log(sum);
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  const f = path.join(out, '问904-重放-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12) + '.md');
  const md = ['# 问904 重放与指代连问（思考开关 ' + THINK + '）', '', sum, '', '| 编号 | 问句 | 答了 | 有出处 | 数全对 | 多出的数 | 总ms | 模型ms | 次数 |', '|---|---|---|---|---|---|---|---|---|']
    .concat(rows.map(r => '| ' + [r.label, r.q, r.ok ? '是' : '否', r.src ? '是' : '否', r.bad.length ? '否' : '是', r.bad.slice(0, 5).join('、'), r.ms, r.gms, r.calls].join(' | ') + ' |'))
    .concat(['', '指代：'], anaphora.map(a => '- ' + a.q + ' → ' + a.got + (a.ok ? ' ✓' : ' ✗ 预期 ' + a.exp)));
  fs.writeFileSync(f, md.join('\n') + '\n'); console.log('已写 ' + f);
  process.exit(rows.every(r => r.ok && r.src && !r.bad.length) && anaphora.every(a => a.ok) && pct(ms, 0.5) <= 8000 && pct(ms, 0.95) <= 15000 ? 0 : 1);
})();
