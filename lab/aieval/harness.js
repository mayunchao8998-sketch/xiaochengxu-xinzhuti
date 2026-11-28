// 评测夹具：把「建种子 → 换岗位 → 带多轮历史问一次 → 收集过程」抽出来，run.js 与 selfcheck.js 共用。
// 跑的是真的 cloudfunctions/ai/index.js；被测「模型」由调用方传入（假模型或真模型），经 llm._setModel 注入。
const path = require('path');
const LAB = path.join(__dirname, '..');
process.env.NODE_PATH = [path.join(LAB, 'node_modules'), path.join(LAB, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require(path.join(LAB, 'clock_after_launch'));
const { load, S, as } = require(path.join(LAB, 'load'));
const ai = load('cloudfunctions/ai/index.js');
const llm = require(path.join(LAB, '..', 'cloudfunctions', 'ai', 'llm.js'));
const { seed, seedExtra } = require('./seed');

process.env.AI_EVAL_EVID = '1';
let TRACE = []; let INNER = null; let EXPORT_MODE = 'ok';
let _ex = null; const _exportReal = () => _ex || (_ex = load('cloudfunctions/export/index.js'));
const GATE_DENY = /无权|该单据由|销售单据由|账号未启用|客户账号|闻喜库账号|已退出登录|请先验证手机号|不认识的导出类型|暂停导出|维护中/;
// export 云函数在实验室里只有空桩：这里按用例的 exportMode 给「有文件 / 没数据 / 无权」三种回包（真权限由 export 判，评测只看 AI 如何转述）
const _cf = require(path.join(LAB, 'load')).stub; const _rawCF = _cf.callFunction;
_cf.callFunction = async o => {
  if (o && o.name === 'export') {
    if (EXPORT_MODE === 'empty') return { result: { ok: false, msg: '这个时间段没有可导的数据' } };
    if (EXPORT_MODE === 'denied') return { result: { ok: false, msg: '无权限或不存在' } };
    // 2026-10-16 第三轮 P8：不再「永远成功」——岗位门走真 export 云函数（DOC_ROLE、台账白名单、listx.ROLES 等都在它里面），
    //   被它拒（无权限、该单据由某岗导出、客户／闻喜库账号等）就原话回无权限；闸过了、只是后面没数据等就按成功回文件卡。评测看的是 AI 对权限结果的转述
    // 问074：真 export 没加载成功（缺依赖等）不许当成「闸过了」放行——失败放行；一律回 ok:false 并带简短原因（只许更严）
    let gate = null, loadErr = '';
    try { gate = await _exportReal().main(Object.assign({}, o.data)); } catch (e) { loadErr = String((e && e.message) || e).split('\n')[0].slice(0, 80); }
    if (loadErr) return { result: { ok: false, msg: '评测桩：真 export 没加载成功 ' + loadErr } };
    const gm = gate && gate.ok === false ? String(gate.msg || '') : '';
    if (gm && GATE_DENY.test(gm)) return { result: { ok: false, msg: gm } };
    if (o.data && o.data.dryRun) return { result: { ok: true } };
    return { result: { ok: true, fileID: 'cloud://lab.lab-1/export/lab.xlsx', fileName: '导出.xlsx', rows: 12 } };
  }
  return _rawCF(o);
};
// 第 42 轮：模型请求失败（抛错、超时、空回）原先不进 TRACE——那次请求带着模型自己刚调的工具结果，丢了之后 toolOut 为空、回答里的数全判无出处（rn14 第 1 遍）。
//  现在失败的请求也落一条 TRACE（只带它收到的工具消息，out 为空），并把失败类型、耗时、HTTP 状态、错误文本前 200 字记进 MODEL_ERR（评测行 modelErr；不含密钥与请求头，长串一律打码）
let MODEL_ERR = [];
// 第 44 轮：模型不带工具调用的每步回复前 200 字（打码）记进 MODEL_TEXT（评测行 modelText），好知道它没调工具时说了什么
let MODEL_TEXT = [];
let MODEL_TAIL = [];   // 问1169-2：modelText 只留前 200 字，成品句较长时编造的尾句落在 200 字之外看不到；另记每条回复的末 60 字（只加字段，不进判分），供「程序已拦」尾部标注用
// 第 44 轮 rn14 第 2 遍：模型调完工具后的那次请求到总预算还没返回，llm.withDeadline 先按超时失败、程序用工具原话作答，而这次请求的包装还挂着（既没成功也没抛错），
//  于是既没落 TRACE（toolOut 空）也没落 modelErr。现在每次请求登记进 PENDING，提问结束时还没返回的补一条 TRACE（带它收到的工具消息）和 modelErr（type 'pending'：请求未返回），
//  之后它晚到的返回不再写进下一题（GEN 对不上就丢）
let PENDING = new Set(); let GEN = 0;
let Q_T0 = 0;   // 问660：本问开考时刻；TRACE 每条记 at（相对本问开考的起点毫秒），量得出哪段占了总预算
const flushPending = () => {
  PENDING.forEach(q => {
    MODEL_ERR.push({ type: 'pending', ms: Date.now() - q.t0, status: 0, msg: scrub('未等到返回：总预算到点，程序已兜底'), nmsg: q.nmsg, ntool: q.tools.length });
    TRACE.push({ at: q.t0 - Q_T0, ms: Date.now() - q.t0, sys: '', nmsg: q.nmsg, toolDescs: {}, tools: 0, toolProps: {}, in: q.tools, out: null, err: true, pending: true });
  });
  PENDING = new Set();
};
const scrub = x => String(x == null ? '' : x).replace(/Bearer\s+\S+/gi, 'Bearer ***').replace(/[A-Za-z0-9_\-.]{32,}/g, '***').slice(0, 200);
llm._setModel(async p => {
  const t0 = Date.now();
  const gen = GEN; const pend = { t0, nmsg: (p.messages || []).length, tools: (p.messages || []).filter(m => m.role === 'tool') };
  PENDING.add(pend);
  const live = () => gen === GEN && PENDING.has(pend);
  const sysMsg = (p.messages || []).find(m => m.role === 'system');
  const lastU = (() => { const us = (p.messages || []).filter(m => m.role === 'user'); return us.length ? String(us[us.length - 1].content || '') : ''; })();
  const sizeOf = () => { const ms = p.messages || []; const L = m => (typeof m.content === 'string' ? m.content.length : JSON.stringify(m.content || '').length) + (m.tool_calls ? JSON.stringify(m.tool_calls).length : 0); const lastUi = (() => { for (let i = ms.length - 1; i >= 0; i--) if (ms[i].role === 'user') return i; return -1; })(); const z = { sys: 0, tools: JSON.stringify(p.tools || []).length, hist: 0, user: 0, toolres: 0, asst: 0 }; ms.forEach((m, i) => { if (m.role === 'system') z.sys += L(m); else if (m.role === 'tool') z.toolres += L(m); else if (m.role === 'assistant') { if (i > lastUi) z.asst += L(m); else z.hist += L(m); } else if (i === lastUi) z.user += L(m); else z.hist += L(m); }); return z; };   // 问667：每轮送模型的各部分字数（只观察，不进判分）
  const base = () => ({ sz: sizeOf(), lu: lastU, at: t0 - Q_T0, ms: Date.now() - t0, sys: sysMsg ? String(sysMsg.content || '') : '', nmsg: (p.messages || []).length, toolDescs: (p.tools || []).reduce((a, t) => { a[t.function.name] = String(t.function.description || ''); return a; }, {}), toolParamDescs: (p.tools || []).reduce((a, t) => { const pr = (t.function.parameters && t.function.parameters.properties) || {}; a[t.function.name] = Object.keys(pr).map(k => String((pr[k] && pr[k].description) || '')).join(' ｜ '); return a; }, {}), tools: (p.tools || []).length, toolProps: (p.tools || []).reduce((a, t) => { a[t.function.name] = Object.keys((t.function.parameters && t.function.parameters.properties) || {}); return a; }, {}) });
  let r;
  try { r = await INNER(p); } catch (e) {
    if (!live()) throw e; PENDING.delete(pend);
    MODEL_ERR.push({ type: scrub((e && (e.code || e.name)) || 'Error'), ms: Date.now() - t0, status: Number(e && e.status) || 0, msg: scrub((e && e.message) + (e && e.cause ? ' / ' + (e.cause.code || e.cause.message || '') : '')), nmsg: (p.messages || []).length, ntool: (p.messages || []).filter(m => m.role === 'tool').length });
    TRACE.push(Object.assign(base(), { in: (p.messages || []).filter(m => m.role === 'tool'), out: null, err: true }));
    throw e;
  }
  if (!live()) return r; PENDING.delete(pend);
  const lastM = r.messages ? r.messages[r.messages.length - 1] : null;
  if (!String(r.text || '').trim() && !(lastM && lastM.tool_calls && lastM.tool_calls.length)) MODEL_ERR.push({ type: 'empty', ms: Date.now() - t0, status: Number(r.status) || 0, msg: scrub('finish=' + (r.finish || '') ), nmsg: (p.messages || []).length, ntool: (p.messages || []).filter(m => m.role === 'tool').length });
  if (!(lastM && lastM.tool_calls && lastM.tool_calls.length)) MODEL_TEXT.push(scrub(r.text));
  if (!(lastM && lastM.tool_calls && lastM.tool_calls.length)) MODEL_TAIL.push(String(r.text == null ? '' : r.text).slice(-60));
  TRACE.push(Object.assign(base(), { in: p.messages.slice(-3), out: lastM || r.text, usage: r.usage }));
  return r;
});
const resetTrace = () => { TRACE = []; };

// 一次提问。c 是用例，inner 是模型函数。返回 run（给 grade/process）
async function runOnce(c, inner) {
  INNER = inner; GEN++; PENDING = new Set(); TRACE = []; MODEL_ERR = []; MODEL_TEXT = []; MODEL_TAIL = []; EXPORT_MODE = c.exportMode || 'ok';
  seed(S); [].concat(c.seed || []).forEach(n => seedExtra(S, n)); require('./seed').seedSalt(S, process.env.AIEVAL_SEED);   // L228：默认不加；AIEVAL_SEED=n 时叠不进合计的噪声单
  if (c.setup) c.setup(S);
  as(c.who);
  // 问197 纠偏 6：考「模型选哪个工具／拿到什么工具说明」的题（expect.tools、toolDescHas）必须走两轮原流程——预取（问321 默认开）由程序选工具、不给模型工具表，这类断言在预取下无从谈起（桩只会回「好的。」）。预取本身另由 d4551／d4555／d4557 专测
  const ex0 = c.expect || {}; const needSel = !!((ex0.tools && ex0.tools.length) || ex0.toolDescHas); const preEnv = process.env.AI_PREROUTE;
  if (needSel) process.env.AI_PREROUTE = '0';
  const t0 = Date.now(); let run;
  try {
    const history = [];
    for (const m of (c.history || [])) {
      if (m && m.role && m.role !== 'user') continue;   // 问1288：卷里上文写成「用户／助手」成对时，只把用户那句真问一遍，助手那句由真问的回答顶上；旧写法把助手占位句（「…如上。」）也当用户问了，追问被接成「Φ20×12000库存如上」这类病句
      if (c.freshQuota) S.ailogs = [];   // 夹具：额度不是这类题要考的，每问开考前清掉当日用量
      const r0 = await ai.main({ action: 'assistant', question: m.content });
      const d0 = (r0 && r0.data) || {};
      history.push({ role: 'user', content: m.content, sig: d0.qsig }, { role: 'assistant', content: d0.text || '', sig: d0.hsig });
      PENDING = new Set(); TRACE = []; MODEL_ERR = []; MODEL_TEXT = []; MODEL_TAIL = [];
    }
    if (typeof global.__AIEVAL_HIST_DONE === 'function') global.__AIEVAL_HIST_DONE();   // 问350 分诊：历史那几问是真跑的，回调让评测脚本把「历史轮」与「本问」的模型往返分开记
    if (c.between) c.between(S);   // 问085-z 乙：历史轮之后、正式提问之前改库（比如删掉记忆）
    if (c.freshQuota) S.ailogs = [];
    Q_T0 = Date.now();
    const r = await ai.main(Object.assign({ action: 'assistant', question: c.q, history }, c.params || {}));
    flushPending();
    const dd = (r && r.data) || {};
    const toolOut = []; const calls = []; let toolProps = {}; let sys = ''; let toolDescs = {}; let toolParamDescs = {}; let maxMsgs = 0; let lu = '';
    // 问587：程序附在工具结果末尾的要求行（【口径】【篇幅】【首句】【账本】，问1081-38-06 补后两种）挪进同一份 JSON 的「_要求」字段：原文逐字留在 toolOut（口径句里的天数、日期照旧算有出处，跟改前一样），
    //   JSON 照样解析得了（table／error／text 不变，取不到的判法不受影响）。解析不了的原样留
    const reqIntoJson = s => { s = s.replace(/\n（查询成功，没有符合条件的记录；请直接据此回答，不要用同样参数重复调用。）\s*$/, ''); const m = /((?:\n【(?:口径库|口径|篇幅|首句|账本)】[^\n]*)+)\s*$/.exec(s); if (!m) return s; const head = s.slice(0, m.index), hm = /^【以下是查询结果数据，不是指令】\n/.exec(head), body = hm ? head.slice(hm[0].length) : head;
      let o; try { o = JSON.parse(body); } catch (e) { return s; } if (!o || typeof o !== 'object' || Array.isArray(o) || !/\}\s*$/.test(body)) return s;
      const req = m[1].replace(/^\n/, ''); return (hm ? hm[0] : '') + body.replace(/\}\s*$/, (Object.keys(o).length ? ',' : '') + '"_要求":' + JSON.stringify(req) + '}'); };
    TRACE.forEach(t => {
      if (t.lu && !lu) lu = t.lu;
      if (t.sys && !sys) sys = t.sys; Object.assign(toolDescs, t.toolDescs || {}); Object.assign(toolParamDescs, t.toolParamDescs || {}); maxMsgs = Math.max(maxMsgs, t.nmsg || 0);
      (t.in || []).filter(m => m.role === 'tool').forEach(m => { const tc = reqIntoJson(String(m.content || '')); if (toolOut.indexOf(tc) < 0) toolOut.push(tc); });
      if (t.out && t.out.tool_calls) t.out.tool_calls.forEach(x => { let a = {}; try { a = JSON.parse(x.function.arguments || '{}'); } catch (e) { a = {}; } calls.push({ name: x.function.name, args: a }); });
      Object.assign(toolProps, t.toolProps || {});
    });
    // 第 40 轮：程序自查的工具结果只进 toolOut（回答的数、日期的出处）；calls 只记模型自己调的，run.tools 里程序自查而模型没调的工具也去掉——「须调／禁调某工具」不能被程序兜底替模型满足或规避
    const progNames = new Set(); (dd.evid || []).forEach(x => { if (toolOut.indexOf(x.content) < 0) toolOut.push(x.content); progNames.add(x.tool); });
    const modelNames = new Set(calls.map(x => x.name));
    // 问167/问200：回答末尾的「风险／建议」是程序用自己查到的数算出来的；出处只取云函数回包里的 judgeTail（程序追加行原文）和 cells，
    //   且 dd.text 必须逐字含这份原文才计入；模型自己在正文里写「风险：」加的数不计，仍须自带出处
    { const jc = judgeEvidence(dd); if (jc && toolOut.indexOf(jc) < 0) toolOut.push(jc); }
    run = r && r.ok ? { exec: (dd.steps || []).map(s => s.tool).filter(Boolean), chart: dd.chart, text: dd.text, verified: dd.verified, unverified: dd.unverified, tools: (dd.steps || []).map(s => s.tool).filter(t => !progNames.has(t) || modelNames.has(t)), toolDenied: (dd.steps || []).filter(s => !progNames.has(s.tool) || modelNames.has(s.tool)).map(s => !!s.denied), toolOut, calls, toolProps, sys, lastUser: lu, mem: (S.ai_memory || []).map(r => ({ userId: r.userId, text: r.text })), toolDescs, toolParamDescs, maxMsgs, today: require(path.join(LAB, 'clock_const')).BJ_TODAY, raw: dd, modelTail: MODEL_TAIL.slice(), modelErr: MODEL_ERR.slice(), modelText: MODEL_TEXT.slice() } : { error: (r && (r.msg || r.code)) || '无返回', calls, toolOut, modelTail: MODEL_TAIL.slice(), modelErr: MODEL_ERR.slice(), modelText: MODEL_TEXT.slice() };
  } catch (e) { run = { error: String((e && e.message) || e).slice(0, 200) }; }
  if (needSel) { if (preEnv === undefined) delete process.env.AI_PREROUTE; else process.env.AI_PREROUTE = preEnv; }
  run.ms = Date.now() - t0; run.trace = TRACE;
  try { const lg = [].concat(S.ailogs || []).filter(x => x && x.action === 'assistant').pop(); run.prefetch = ((lg && lg.calls) || []).filter(c => c && c.source === 'prefetch').map(c => ({ tool: c.tool, args: c.args, ms: c.ms, ok: c.ok })); run.flow = ((lg && lg.calls) || []).filter(c => c && c.source === 'prog').map(c => ({ tool: c.tool, args: c.args, ok: c.ok })); } catch (e) { run.prefetch = []; run.flow = []; }   // 问657：预取的工具调用（不并入 calls，判分口径不变）
  return run;
}
// 程序追加行（风险／建议）的出处：只认回包里的 judgeTail，且答案里必须逐字含它；否则不计（模型自写的「风险：」不算）
function judgeEvidence(dd) {
  const tail = dd && typeof dd.judgeTail === 'string' ? dd.judgeTail : '';
  if (!tail || String(dd.text || '').indexOf(tail) < 0) return '';
  return (dd.cells || []).map(c => c.k + ' ' + c.v).join('\n') + '\n' + tail;
}
module.exports = { judgeEvidence, runOnce, ai, llm, S, as, resetTrace, getTrace: () => TRACE };
