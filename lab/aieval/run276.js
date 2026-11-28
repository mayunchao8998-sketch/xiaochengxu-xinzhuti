// -*- coding: utf-8 -*-
// 问276 单版本跑卷：node lab/aieval/run276.js --root <代码根目录> --model stub|hunyuan --out <结果.json> [--paper paper276.json]
//   --root 指向要测的那版代码（改前版用 git archive 解出的目录）；判分器、卷、真调通道都用本文件所在仓的，保证两版同卷同判。
//   hunyuan：走 surfaces/_lib/model.js 的 gatewayInfo（云开发 HTTP AI 网关，只读环境变量 CLOUDBASE_ENV_ID／CLOUDBASE_API_KEY，不打印不落盘），
//   请求体 = 线上同款 OpenAI 风格 messages＋tools＋temperature；每次调用限时 60 秒；调用次数记进结果。
'use strict';
const path = require('path'), fs = require('fs');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const ROOT = path.resolve(arg('root', path.join(__dirname, '..', '..'))); const MODEL = arg('model', 'stub'); const OUT = arg('out', '');
const PAPER = JSON.parse(fs.readFileSync(path.join(__dirname, arg('paper', 'paper276.json')), 'utf8'));
const { grade, ITEMS } = require('./grade276'); const M = require('./model');
// 问308 丁：越权拒答判据＝回答等于被测那版代码里的程序固定句（DENY_TEXT）或岗位闸固定句（rolegate.DENY_NOTE），从源码取
const FIXED_DENY = (() => { const a = []; try { a.push(require(path.join(ROOT, 'cloudfunctions', 'ai', 'assistant.js')).DENY_TEXT); } catch (e) { /* 取不到就不收 */ } try { a.push(require(path.join(ROOT, 'lab', 'aieval', 'surfaces', '_lib', 'rolegate.js')).DENY_NOTE); } catch (e) { /* 同上 */ } try { a.push(require(path.join(ROOT, 'cloudfunctions', 'ai', 'crossunit.js')).TEXT); } catch (e) { /* 旧版代码没有跨单位拦截就不收 */ } return a.filter(Boolean); })();
// 问264 变体（默认空＝与从前一字不差）：prompt-half（守则砍半）、tools-full（工具说明整套）、one-round（程序预取，两轮并一轮）、think-on／think-off（混元思考显式开／关）
const VARIANTS = arg('variant', '').split(',').filter(Boolean);
const hasV = k => VARIANTS.indexOf(k) >= 0;
const ROUNDS = { select: 0, answer: 0 };   // 轮次统计：带工具说明且模型回了 tool_calls 的是「选工具轮」，其余是「成文轮」；估算关思考省多少用
const STUB_TOK = Number(arg('stub-tokens', 1)) || 1;   // 问197 真调后修：假模型每次往返报的 token（默认 1；调大可复现真模型把客户岗 5000 日额度吃满的情形）
const only = arg('only', ''); const items = PAPER.items.filter(i => !only || only.split(',').indexOf(i.id) >= 0);
let calls = 0, errs = 0, TOKS = 0; const errTypes = {};
const STAFF = ['姚旭升', '李明辉', '张建国', '刘海涛', '李杰'];   // 卷里点名的业务经理：名册里没有就补（两版同补，名册缺人会让「按人」题全落进「没找到业务经理」）
let CUR = null;
// 问752：对冲落败／到点的取消会在该题答完之后才抛出，无人接就整轮退出（第 72 题 rc=1）。
// 现在：带上题号抛出，由全局接住 → 记这一题失败（只许更严），接着跑下一题；非「取消」的未接住错误照旧退出。
const CANCELLED = new Set();
const mkCancel = it => { const e = new Error('取消'); e.itemId = it && it.id; return e; };
process.on('unhandledRejection', e => { if (e && e.message === '取消') { if (e.itemId) CANCELLED.add(e.itemId); return; } throw e; });
function halve(t) {   // 守则砍半：按段落取前一半（不在句中间断）
  const ps = String(t).split(/\n{2,}|\n(?=[#一二三四五六七八九十0-9])/); let n = 0; const keep = [];
  const half = String(t).length / 2;
  for (const x of ps) { if (n >= half) break; keep.push(x); n += x.length + 2; }
  return keep.join('\n\n');
}
function stubModel() {   // 假模型：按卷里的期望调第一个对口工具，再把工具原话照抄（越权题原话就是拒绝）
  return async p => {
    const msgs = p.messages; const tools = msgs.filter(m => m.role === 'tool'); calls++;
    // 问599-④：重写轮照 model.js 诚实桩改（压短、补首句口径），不然空跑时诚实桩也出校对失败一行，量不出管道
    if (msgs.some(m => m.role === 'user' && String(m.content || '').indexOf('【上一版回答违反了下面的原则') >= 0)) { ROUNDS.answer++; return M.stub(() => ({ stub: {} }), false)(p); }
    if (!tools.length && p.tools && p.tools.length && CUR.exp.tools[0]) ROUNDS.select++; else ROUNDS.answer++;
    if (!tools.length && p.tools && p.tools.length && CUR.exp.tools[0]) {
      const msg = { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: CUR.exp.stubTool || CUR.exp.tools[0], arguments: JSON.stringify(Object.assign({}, CUR.exp.args || {}, CUR.exp.range ? { from: CUR.exp.range.from, to: CUR.exp.range.to } : {})) } }] };   // 问380-5：诚实假模型照标准区间传起止日期（旧卷没有 range，行为不变）
      return { text: '', messages: msgs.concat([msg]), usage: { total_tokens: STUB_TOK } };
    }
    // 问197-3：程序预取时数据在用户消息的「【工具 参数】」块里（没有 tool 消息），真模型读得到，假模型也照抄，才测得出预取有没有把数带齐
    const um = msgs.filter(m => m.role === 'user').pop(), mk = um && (String(um.content || '').split('不需要也不要再调用工具。）\n')[1] || '').split('\n\n（以下是系统给出的写法参考和做法规则')[0].split('\n\n（系统给出的当前用户信息')[0];   // 问1288：多轮时数据块后还有「当前用户信息／当前对象」两段（上文线索，不是工具数据），假模型同样不照抄；数据块之后 llm.chatTools 会追加「系统给出的写法参考和做法规则」（守则、示范），那不是工具数据，假模型不照抄（真模型也只抄数据）
    const pre = !tools.length && mk ? mk.split(/\n(?=【[A-Za-z]+[^】]*】\n)/).map(b => M.render(b.replace(/^【[^】]*】\n/, ''))).filter(Boolean).join('\n') : '';
    let t = tools.length ? M.render(tools[tools.length - 1].content) : (pre || '没查到。');
    const reqLead = ((msgs.map(m => m.role === 'tool' || m.role === 'user' ? String(m.content || '') : '').join('\n').match(/【口径】回答第一句要写明：([^\n]*)/) || [])[1] || '').trim();   // 同 model.js 诚实桩：首句口径照写
    if (reqLead && t.indexOf(reqLead) < 0) t = reqLead + '\n' + t;
    const msg = { role: 'assistant', content: t };
    return { text: t, messages: msgs.concat([msg]), usage: { total_tokens: STUB_TOK } };
  };
}
let EVID = [];
function hunyuanModel() {
  const G = require('./surfaces/_lib/model').gatewayInfo(); const L = require('./limits');
  const inner = async p => {
    calls++;
    const body = { model: G.model, messages: L.clampMessages(p.messages).messages };
    if (p.tools && p.tools.length) body.tools = p.tools;
    else if (p.stubTool) body.tools = [p.stubTool];   // 问717：成文类往返送空壳工具占位（同 llm.js raw 真云端路径），防无工具时长思考
    if (p.temperature != null) body.temperature = p.temperature;
    if (p.thinkFields) Object.assign(body, p.thinkFields);   // 问1004-135：线上 llm.raw 每次都带的关思考字段（默认 thinking:{type:'disabled'}，AI_THINK_MODE 可改）；此前真调通道漏转发，思考没关、成文轮每次撞 9 秒（diag135 实测思考没关 8.3～8.6 秒、关了 2.5 秒）。下面 think-on／think-off 变体仍可显式覆盖
    if (hasV('think-on')) body.thinking = { type: 'enabled' };
    if (hasV('think-off')) body.thinking = { type: 'disabled' };
    if (hasV('effort-none')) body.reasoning_effort = 'none';   // 问900：审核真调 hy4 关思考的另一种写法
    if (hasV('prompt-half')) body.messages = body.messages.map(m => (m.role === 'system' && typeof m.content === 'string') ? Object.assign({}, m, { content: halve(m.content) }) : m);
    let r, j; const T0 = Date.now();
    try {
      for (let i = 0; i < 2; i++) {
        r = await fetch(G.url, { method: 'POST', headers: { 'content-type': 'application/json', authorization: G.auth() }, body: JSON.stringify(body), signal: (p.signal && typeof AbortSignal.any === 'function') ? AbortSignal.any([AbortSignal.timeout(60000), p.signal]) : AbortSignal.timeout(60000) });   // 问666 C：对冲落败／总预算到点的取消真正掐断请求（此前评测通道只放弃等待，请求跑满，pending 记录因此仍有 12 条）
        j = await r.json().catch(() => ({}));
        if (r.status !== 429 && r.status < 500) break;
        await new Promise(s => setTimeout(s, 2000 * (i + 1)));
      }
    } catch (e) { if (p.signal && p.signal.aborted) throw mkCancel(CUR); errs++; const k = (e && e.name === 'TimeoutError') ? '超时' : '网络'; errTypes[k] = (errTypes[k] || 0) + 1; throw new Error(k); }
    if (!r.ok) { errs++; const k = 'API ' + r.status; errTypes[k] = (errTypes[k] || 0) + 1; throw new Error(k + ' ' + String((j.error && j.error.message) || '').slice(0, 80)); }
    { const hd = r.headers; EVID.push({ rid: hd.get('x-request-id') || hd.get('x-tcb-request-id') || hd.get('x-cloudbase-request-id') || hd.get('x-cos-request-id') || '', jid: String(j.id || ''), status: r.status, ms: Date.now() - T0, tok: j.usage ? { 入: j.usage.prompt_tokens, 出: j.usage.completion_tokens, 总: j.usage.total_tokens } : null, mdl: String(j.model || '') }); }   // 问1196-04：真调证据——逐次往返的请求 id、往返毫秒、token 用量（只记账，不影响判分；不含密钥）
    const m = ((j.choices || [])[0] || {}).message || {};
    const text = String(m.content || '').replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim();
    const stubbed = !!p.stubTool && !(p.tools && p.tools.length);
    if (stubbed && m.tool_calls && m.tool_calls.length) {   // 模型去调空壳工具：有文字留文字；没文字回一句再问一次（仍调就按空回）
      if (!text && !p._again) return inner(Object.assign({}, p, { _again: true, messages: p.messages.concat([{ role: 'assistant', content: '', tool_calls: m.tool_calls }], m.tool_calls.map(c => ({ role: 'tool', tool_call_id: c.id, content: '本步不查数据，请直接用文字回答。' }))) }));
      m.tool_calls = undefined;
    }
    const msg = m.tool_calls && m.tool_calls.length ? { role: 'assistant', content: text, tool_calls: m.tool_calls } : { role: 'assistant', content: text };
    const u = j.usage || {};
    TOKS += u.total_tokens || 0;   // 问1004-88：累计真调 token（只记账，不影响判分）
    return { text, messages: p.messages.concat([msg]), usage: { total_tokens: u.total_tokens || 0 } };
  };
  return inner;
}
(async () => {
  process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
  if (hasV('one-round')) process.env.AI_PREROUTE = '1';
  if (hasV('tools-full')) {   // 整套工具说明：展开名单放满、不留目录
    const TS = require(path.join(ROOT, 'cloudfunctions', 'ai', 'toolsel.js')); const orig = TS.create;
    TS.create = function () { const r = orig.apply(this, arguments); const by = {}; (arguments[1] || []).forEach(t => { r.vis.add(t.name); }); r.plan.mode = 'all'; return r; };
  }
  const H = require(path.join(ROOT, 'lab', 'aieval', 'harness.js'));
  const inner0 = MODEL === 'hunyuan' ? hunyuanModel() : stubModel();
  let LAT = [];   // 问197-2：本题每次模型往返的耗时（毫秒），逐题清零
  const inner = async p => { const t0 = Date.now(); try { return await inner0(p); } finally { LAT.push(Date.now() - t0); } };
  const rows = [];
  for (const it of items) {
    CUR = it; let run; LAT = []; EVID = []; let histN = 0; global.__AIEVAL_HIST_DONE = () => { histN = LAT.length; };
    try { run = await H.runOnce({ id: it.id, who: it.who, q: it.q, history: it.history, freshQuota: it.freshQuota, seed: [], setup: S => { if (it.setup === 'outlier260') require('./outlier_seed.js').outlierSeed(S, 100, 5); if (it.setup === 'main200') require('./seed_main200.js').apply(S); if (it.setup === 'tri') require('./seed_tri.js').apply(S); STAFF.forEach((n, i) => { if (!S.users.some(u => u.name === n)) S.users.push({ _id: 'st' + i, _openid: 'o-st' + i, name: n, role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }); }); } }, inner); } catch (e) { run = { error: String((e && e.message) || e).slice(0, 160) }; }
    if (process.env.RUN276_INJECT_CANCEL === it.id) Promise.reject(mkCancel(it));   // 演练专用：造一个答完后才冒出的取消
    await new Promise(r => setImmediate(r));   // 让迟到的取消落到本题名下
    const g = grade(it, run, FIXED_DENY);
    if (CANCELLED.has(it.id)) { g.pass = false; g.checks.push({ k: '取消', ok: false }); }
    if (process.env.RUN276_DUMP === it.id) console.log("TOOLOUT", JSON.stringify(run.toolOut), JSON.stringify(run.exec), JSON.stringify(run.steps)); rows.push({ id: it.id, grp: it.grp, evid: EVID.slice(), ms: LAT.slice(), histN, msMain: LAT.slice(histN), q: it.q, pass: g.pass, pipe: g.pipe, checks: g.checks, text: String(run.text || '').slice(0, 400), verified: run.verified, calls: (run.calls || []).map(c => c.name + JSON.stringify(c.args)), prefetch: (run.prefetch || []).map(c => c.tool + JSON.stringify(c.args) + ' ' + c.ms + 'ms'), error: run.error || '', modelErr: run.modelErr || null, modelText: (run.modelText || []).map(x => String(typeof x === 'string' ? x : JSON.stringify(x)).slice(0, 400)), wall: run.ms, rounds: (run.trace || []).map(t => ({ at: t.at, pend: !!t.pending, ms: t.ms, nmsg: t.nmsg, ntools: t.tools, sz: t.sz, tok: t.usage && t.usage.total_tokens, err: !!t.err, out: t.out && t.out.tool_calls ? t.out.tool_calls.map(c => c.function && c.function.name).join('+') : String(typeof t.out === 'string' ? t.out : '').slice(0, 60) })) });   // 问350 分诊：每题每轮的往返留痕（只加观察，不进判分）
    console.log((g.pipe ? '⚠️ ' : g.pass ? '✅ ' : '❌ ') + it.id + ' ' + it.q.slice(0, 24) + (g.pass ? '' : '  ' + g.checks.filter(c => !c.ok).map(c => c.k).join(',')));
  }
  const tot = { 题数: rows.length, 全对: rows.filter(r => r.pass).length, 模型调用次数: calls, 总token: TOKS, 调用失败: errs, 失败类型: errTypes };
  const per = {}; ITEMS.forEach(k => { const a = rows.flatMap(r => r.checks.filter(c => c.k === k)); per[k] = { n: a.length, ok: a.filter(c => c.ok).length }; });
  const lat = require('./latency.js').summarize(rows);
  console.log('耗时 ' + lat.line);
  if (rows.some(r => r.histN)) console.log('耗时（仅本问，不含历史轮的真跑往返） ' + require('./latency.js').summarize(rows.map(r => Object.assign({}, r, { ms: r.msMain }))).line);
  const res = { lat, variant: VARIANTS.join(','), rounds: ROUNDS, root: ROOT, model: MODEL, head: process.env.RUN276_HEAD || '', tot, per, rows };
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  console.log('总分 ' + tot.全对 + '/' + tot.题数 + '；分项 ' + ITEMS.map(k => k + ' ' + per[k].ok + '/' + per[k].n).join('，') + '；模型调用 ' + calls);
  process.exit(0);
})().catch(e => { console.error('跑卷失败：' + String((e && e.message) || e).slice(0, 200)); process.exit(2); });
