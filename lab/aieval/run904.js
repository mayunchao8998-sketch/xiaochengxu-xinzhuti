// -*- coding: utf-8 -*-
// 问904 同会话 N 轮真调脚本（只由审核跑，需环境变量 CLOUDBASE_ENV_ID／CLOUDBASE_API_KEY，不打印不落盘密钥）：
//   node lab/aieval/run904.js [轮数，默认 20] [--think none|disabled|both|keep]   （默认 none＝关思考，同线上默认）
//   同一个会话 sid，点选／手打／指代三种问法轮换，页面上文照前端那样全量累积带上；点选用上一轮回答里的追问选项；
//   每轮记：答了没（没有「已失效／请重新提问」）、耗时、页面带上文条数、进模型字数、是否取了存档上文；
//   前端「点的选项过期 → 当普通问句重发」的规则按前端源码同样模拟（过期点选用 PS.issue 造一个 31 分钟前的）。
//   结果写 lab/aieval/out/问904-真调-<时间>.md（只含问句、耗时、答了没；不含密钥）。每次真调限时 60 秒，整轮限时 20 分钟。
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, '..', 'node_modules'), path.join(__dirname, '..', 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const args = process.argv.slice(2);
const N = Number(args.find(a => /^\d+$/.test(a))) || 20;
const ti = args.indexOf('--think'); const THINK = ti >= 0 ? args[ti + 1] : 'none';
const G = require('./surfaces/_lib/model').gatewayInfo();
const L = require('./limits');
const { load, S, as } = require('../load');
const { seed } = require('./seed');
const AI = path.join(__dirname, '..', '..', 'cloudfunctions/ai');
const PS = require(path.join(AI, 'pickstore.js'));
const llm = require(path.join(AI, 'llm.js'));
let PREV = null, CHARS = 0, CALLS = 0, GMS = 0, ERRS = 0, ERR1 = '', FETCHED = [], RAWS = [];   // 问953 加探针：RAWS＝本轮每次模型调用的原话（工具调用名＋参数＋文字，程序改写之前），只进报告、不动判分
// 问904 加严（审核令 11-11）：每轮把「同一份 seed 经程序取数得到的数」收下来，回答里的数必须能在其中找到——标准答案由程序给，不由模型给。
// 取数口径：本轮每次进模型的消息里，除系统提示和本轮问句外的全部文字（工具结果、预取数据块、前几轮已核过的上文）。
const NUMRE = /\d[\d,]*(?:\.\d+)?/g;
const numsOf = t => (String(t || '').match(NUMRE) || []).map(x => x.replace(/,/g, '')).filter(x => x !== '' && x !== '.');
const bigNum = x => x.indexOf('.') >= 0 || x.length >= 3;   // 只核 ≥3 位或带小数的数；月日、序号、一两位整数不核
const isYear = x => /^20\d\d$/.test(x);
const fmtEq = (a, b) => { const x = Number(a), y = Number(b); if (!isFinite(x) || !isFinite(y)) return false; if (Math.abs(x - y) < 1e-6) return true;
  const dp = (String(a).split('.')[1] || '').length; for (const k of [1, 1e3, 1e4]) { const z = y / k; if (Math.abs(Number(z.toFixed(dp)) - x) < 1e-9) return true; } return false; };
llm._setModel(async p => {
  CALLS++;
  const body = { model: G.model, messages: L.clampMessages(p.messages).messages };
  if (p.tools && p.tools.length) body.tools = p.tools;
  else if (p.stubTool) body.tools = [p.stubTool];
  if (p.temperature != null) body.temperature = p.temperature;
  if (!p.thinkOn) { if (THINK === 'none' || THINK === 'both') body.reasoning_effort = 'none'; if (THINK === 'disabled' || THINK === 'both') body.thinking = { type: 'disabled' }; }
  FETCHED.push(body.messages.filter(m => m.role !== 'system').map(m => String(m.content || '') + (m.tool_calls ? '' : '')).join('\n'));
  CHARS = body.messages.reduce((n, m) => n + String(m.content || '').length, 0);
  const t0 = Date.now();
  let r, j; try { r = await fetch(G.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: G.auth() }, body: JSON.stringify(body), signal: AbortSignal.timeout(60000) }); j = await r.json().catch(() => ({})); } catch (x) { GMS += Date.now() - t0; ERRS++; ERR1 = (x && x.name === 'TimeoutError') ? '模型超时 60 秒' : '网络错误'; throw new Error(ERR1); }
  GMS += Date.now() - t0;
  if (!r.ok) { ERRS++; ERR1 = 'API ' + r.status; }
  if (!r.ok) throw new Error('API ' + r.status + ' ' + String((j.error && j.error.message) || '').slice(0, 80));
  const m = ((j.choices || [])[0] || {}).message || {};
  const text = String(m.content || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
  RAWS.push(((m.tool_calls || []).map(c => String((c.function || {}).name) + String((c.function || {}).arguments || '').slice(0, 160)).join(';') + '｜' + text.replace(/\s+/g, ' ')).slice(0, 700));
  const msg = m.tool_calls && m.tool_calls.length ? { role: 'assistant', content: text, tool_calls: m.tool_calls } : { role: 'assistant', content: text };
  return { text, messages: p.messages.concat([msg]), usage: { total_tokens: (j.usage && j.usage.total_tokens) || 0 } };
});
const TYPED = ['本月出了多少货', '本月毛利多少', '盘螺还剩多少吨', '本月成交多少吨', '十月出库多少'];
const REFS = ['这单呢', '那客户呢', '按规格看', '上个月呢', '再按客户看看'];
// 问953：标准答案由「同一份 seed」程序算出，按每轮问句判「该有数／该没有」（不看模型原话、不放宽任何旧判）：
//  该有数（want）：回答必须含 seed 算出的吨数；该有数（hasnum）：必须有数且数全对；该没有（none）：必须明说没有／没查到，且不得出现大数；
//  不定（any）：只核「出的数全对」，且要么有数要么明说没有。
const NONE_RE = /没有|没查到|查不到|无记录|没记录|暂无|未查到/;
function expectOf(S, q, prev) {
  const today = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10), ym = today.slice(0, 7);
  const lm = (() => { const d = new Date(today.slice(0, 7) + '-01T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); })();
  const tons = pre => (S.orders || []).filter(o => o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && String(o.date || '') <= today && String(o.date || '').indexOf(pre) === 0)
    .reduce((n, o) => n + (o.items || []).reduce((m, it) => m + Number(it.weight || 0), 0), 0);
  // 问953 返工：毛利按自己的口径独立算——FIFO：每个规格的入库按日期排队，出库按日期逐笔先扣最早的入库批；本月毛利＝本月出库销售额－这些出库吃掉的入库成本。不与吨数共用一个数。
  const profit = pre => {
    const q = {}, ins = (S.orders || []).filter(o => o && !o.voided && o.mode === 'in').sort((a, b) => String(a.date).localeCompare(String(b.date)));
    ins.forEach(o => (o.items || []).forEach(it => { const w = Number(it.weight || 0); if (w > 0) (q[it.spec] = q[it.spec] || []).push({ w, c: (Number(it.costAmount) || Number(it.costPrice || 0) * w) / w }); }));
    let sales = 0, cost = 0;
    (S.orders || []).filter(o => o && !o.voided && (o.mode === 'out' || o.mode === 'direct') && String(o.date || '') <= today).sort((a, b) => String(a.date).localeCompare(String(b.date)))
      .forEach(o => (o.items || []).forEach(it => { let w = Number(it.weight || 0), c = 0; const L = q[it.spec] || [];
        while (w > 1e-9 && L.length) { const t = Math.min(w, L[0].w); c += t * L[0].c; L[0].w -= t; w -= t; if (L[0].w <= 1e-9) L.shift(); }
        if (String(o.date || '').indexOf(pre) === 0) { sales += Number(it.saleAmount) || Number(it.salePrice || 0) * Number(it.weight || 0); cost += c; } }));
    return Math.round((sales - cost) * 100) / 100;
  };
  const hasPan = (S.orders || []).some(o => o && !o.voided && (o.items || []).some(it => /盘螺/.test(JSON.stringify(it)) || /Φ(6|8|10)×/.test(String(it.spec || ''))));
  const MON = tons(ym), LM = tons(lm), OCT = tons(today.slice(0, 4) + '-10');
  q = String(q || '');
  if (/撑几天/.test(q)) return { k: 'hasnum', ban: /请说是哪个规格/ };
  if (/盘螺/.test(q)) return hasPan ? { k: 'any' } : { k: 'none' };
  if (/十月|10月/.test(q)) return OCT > 0 ? { k: 'hasnum' } : { k: 'none' };
  if (/上个月|上月/.test(q)) return LM > 0 ? { k: 'hasnum' } : { k: 'none' };
  if (/毛利/.test(q)) { const pf = profit(ym); return MON > 0 ? { k: 'want', want: Math.abs(pf).toFixed(2), neg: pf < 0 } : { k: 'none' }; }
  if (/本月.*(出|成交|货)/.test(q)) return MON > 0 ? { k: 'want', want: MON.toFixed(3) } : { k: 'none' };
  if (/这单/.test(q)) return { k: 'any' };
  if (/那客户|按规格|按客户/.test(q)) return prev && prev.k === 'none' ? { k: 'none' } : prev && (prev.k === 'want' || prev.k === 'hasnum') && !prev.ban ? { k: 'hasnum' } : { k: 'any' };
  return { k: 'any' };
}
const FE_RULE = true;
async function front(ai, e, extra) {
  let r = (await ai.main(Object.assign({ action: 'assistant' }, extra, e))) || {}, resent = false;
  if (r.ok === false && r.pickWhy === 'expired' && e.pick && String(e.question || '').trim()) { resent = true; const e2 = Object.assign({}, e); delete e2.pick; r = (await ai.main(Object.assign({ action: 'assistant' }, extra, e2))) || {}; }
  return { r, resent };
}
(async () => {
  const ai = load('cloudfunctions/ai/index.js');
  const who = 'o-bT', sid = 'sidq904real0001'; let hist = [], last = null; const rows = [];
  const T00 = Date.now();
  for (let i = 1; i <= N; i++) {
    if (Date.now() - T00 > 20 * 60 * 1000) { console.log('整轮超 20 分钟，停'); break; }
    const kind = i % 3 === 1 ? 'typed' : i % 3 === 2 ? 'pick' : 'ref';
    const pk = last && last.pick && last.pick.pid ? last.pick : null;
    let e, how = kind;
    if (kind === 'pick' && pk) { const o = pk.opts.find(x => x.act === 'send' && x.send) || pk.opts[0]; e = { question: o.send, pick: { pid: pk.pid, oid: o.oid } }; how = 'pick'; if (i === 8) { const old = PS.issue({ _openid: who, role: 'boss' }, { kind: 'next', src: '', opts: [{ t: o.t, send: o.send, act: 'send' }] }, { now: Date.now() - 31 * 60 * 1000 }); e = { question: o.send, pick: { pid: old.pid, oid: 'o1' } }; how = 'pick(过期)'; } }
    else if (kind === 'ref') e = { question: REFS[i % REFS.length] };
    else e = { question: TYPED[i % TYPED.length] }, how = 'typed';
    as(who); if (i === 1) { seed(S); S.ai_sessions = S.ai_sessions || []; }
    CALLS = 0; GMS = 0; ERRS = 0; ERR1 = ''; FETCHED = []; RAWS = []; const t0 = Date.now(); let r, resent = false, err = '';
    try { const fr = await front(ai, e, { sid, history: hist.slice() }); r = fr.r; resent = fr.resent; } catch (x) { err = String((x && x.message) || x).slice(0, 80); r = {}; }
    const ms = Date.now() - t0, d = r.data || {};
    const okAns = r.ok === true && ERRS === 0 && String(d.text || '').length > 0 && !/失效|重新提问/.test(String(r.msg || '') + String(d.text || ''));
    // 出数＋数对：回答里 ≥3 位或带小数的数（年份除外），必须全部出自本轮取到的数；没一个大数的回答记「没出数」。问句里的数不算取到的数。
    const ansNums = numsOf(d.text).filter(bigNum).filter(x => !isYear(x));
    const pool = numsOf(FETCHED.join('\n').split(String(e.question || '\u0000')).join(' ')).filter(bigNum);
    const bad = ansNums.filter(x => !pool.some(y => fmtEq(x, y)));
    const hasNum = ansNums.length > 0, numOk = hasNum && bad.length === 0;
    const ex = expectOf(S, e.question, PREV); PREV = ex;
    const txt = String(d.text || ''), saysNone = NONE_RE.test(txt);
    let verdict;
    if (ex.k === 'none') verdict = saysNone && ansNums.length === 0;
    else if (ex.k === 'want') verdict = hasNum && bad.length === 0 && ansNums.some(x => fmtEq(x, ex.want)) && (!ex.neg || /[-−－]\s*\d|亏/.test(txt));
    else if (ex.k === 'hasnum') verdict = hasNum && bad.length === 0 && !(ex.ban && ex.ban.test(txt));
    else verdict = bad.length === 0 && (hasNum || saysNone);
    verdict = verdict && okAns;
    rows.push({ exk: ex.k + (ex.want ? '=' + ex.want : ''), verdict, hasNum, numOk, bad, raw: RAWS.join(' ⟂ '), head: String(d.text || '').replace(/\s+/g, ' ').slice(0, (verdict && numOk) ? 200 : 2000),   // 问953：不过的轮留全文（只加探针，判分不动）
     i, how: how + (resent ? '→重发' : ''), q: e.question, ok: okAns, ms, modelMs: GMS, calls: CALLS, histN: hist.length, chars: CHARS, err: err || ERR1 || (r.ok === false ? String(r.msg || '') : '') });
    console.log('轮' + i + ' ' + rows[i - 1].how + ' 答了=' + okAns + ' 该=' + ex.k + (ex.want ? '(' + ex.want + ')' : '') + ' 判=' + verdict + ' 出数=' + hasNum + ' 数对=' + numOk + (bad.length ? '（对不上：' + bad.slice(0, 5).join('、') + '）' : '') + ' 总' + ms + 'ms 其中模型' + GMS + 'ms ' + CALLS + '次 上文' + hist.length + '条 进模型' + CHARS + '字' + (rows[i - 1].err ? ' 错：' + rows[i - 1].err : ''));
    if (d.text) { hist.push({ role: 'user', content: e.question, sig: d.qsig || '' }); hist.push({ role: 'assistant', content: d.text, sig: d.hsig || '' }); }
    last = d;
  }
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  const f = path.join(out, '问904-真调-' + new Date().toISOString().replace(/[-:T]/g, '').slice(0, 12) + '.md');
  const sorted = rows.map(r => r.ms).sort((a, b) => a - b);
  const md = ['# 问904 同会话 ' + rows.length + ' 轮真调（思考开关 ' + THINK + '）', '', '答了 ' + rows.filter(r => r.ok).length + '/' + rows.length + '；总耗时中位 ' + (sorted[sorted.length >> 1] || 0) + ' ms，最慢 ' + (sorted[sorted.length - 1] || 0) + ' ms；出数 ' + rows.filter(r => r.hasNum).length + '/' + rows.length + '；数对 ' + rows.filter(r => r.numOk).length + '/' + rows.length, '',
    '| 轮 | 问法 | 问句 | 该怎样 | 判定 | 答了 | 出数 | 数对 | 对不上的数 | 总ms | 模型ms | 次数 | 上文条 | 进模型字 |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'].concat(rows.map(r => '| ' + [r.i, r.how, r.q, r.exk, r.verdict ? '过' : '不过', r.ok ? '是' : '否', r.hasNum ? '是' : '否', r.numOk ? '是' : '否', r.bad.slice(0, 8).join('、'), r.ms, r.modelMs, r.calls, r.histN, r.chars].join(' | ') + ' |'));
  md.push('', '## 回答原文（每轮前 200 字）', ''); rows.forEach(r => md.push('- 轮' + r.i + '：' + r.head));
  md.push('', '## 不过轮的模型原话（程序改写之前，每次调用一段，⟂ 分隔）', ''); rows.filter(r => !(r.verdict && r.numOk)).forEach(r => md.push('- 轮' + r.i + '：' + r.raw));
  fs.writeFileSync(f, md.join('\n') + '\n'); console.log('已写 ' + f);
  process.exit(rows.every(r => r.verdict) ? 0 : 1);
})();
