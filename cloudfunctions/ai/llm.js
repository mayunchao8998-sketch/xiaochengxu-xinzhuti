// 大模型调用：云开发 AI+（wx-server-sdk 4.x 的 cloud.ai()）。
// 只做纯文字：AI_PROVIDER/AI_MODEL（云函数环境变量可换）。看图方案按 2026-09-17 精简决定取消，
// 单据一律「OCR 认字 + 模型整理」。
const cloud = require('wx-server-sdk');

// 资源点套餐用 cloudbase 通道（hunyuan-exp 是体验模型，只给小程序成长计划，会 429；2026-09-18 查官方文档确认）
const TEXT = { provider: process.env.AI_PROVIDER || 'cloudbase', model: process.env.AI_MODEL || 'hy3' };
const VISION = { provider: process.env.AI_VISION_PROVIDER || 'cloudbase', model: process.env.AI_VISION_MODEL || 'hunyuan-vision' };

let _override = null;            // lab 注入假模型
function _setModel(fn) { _override = fn; }

// 2026-09-24 个人信息出口 #45 / #46（审核定）：送进第三方模型之前，所有文字先过 pii.maskText——用户贴进来、传上来的号码
// （提问、最近几轮、单据 OCR 全文、表格前几行、规格归一）一律打码；模型不需要号码也能干活。图片内容本身没法在这里打码（照片里手写的号码记一笔）
const PII = require('./aimask.js');   // 2026-10-16 H09：pii.maskText 之上补银行卡、统一社会信用代码、邮箱、openid（ai 专用，pii.js 是镜像不动）
function scrubMsg(m) {
  if (!m || typeof m !== 'object') return m;
  const c = m.content;
  if (typeof c === 'string') return Object.assign({}, m, { content: PII.maskText(c) });
  if (Array.isArray(c)) return Object.assign({}, m, { content: c.map(function (p) { return p && typeof p.text === 'string' ? Object.assign({}, p, { text: PII.maskText(p.text) }) : p; }) });
  return m;
}
// 总预算：前端等 45 秒、云函数 timeout 60 秒，云端模型调用自己封顶约 40 秒（含多步工具往返），到点按失败处理，
// 不等平台 60 秒硬切（硬切时留痕与额度都没结算）。deadline 是绝对毫秒；不传＝从这次调用起算 BUDGET_MS。
// 问904：关思考后单步 2.5～4.3 秒（问900 真调），总预算与分步窗口收紧：到点早交程序取到的准数，不空等到 40 秒。
//  FAST＝没关「关思考」（AI_THINK_MODE≠keep）且没用 AI_FAST_BUDGET=0 关掉。keep 或关掉时仍是改前的 40／20／15／5／15 秒。
const FAST = (process.env.AI_THINK_MODE || 'disabled') !== 'keep' && process.env.AI_FAST_BUDGET !== '0';
// 问1013（11-13 真调 41 题：整题 p95 13.6 秒、最长 18 秒；单轮卡在 9000 毫秒＝FAST 分步窗口到点被掐）：FAST 总预算 18 秒→12 秒＝最长整题的硬顶；分步窗口仍 9 秒（缩到 7.5 会让 429 退避重试链少一次，d2470 2d 为证），最长整题由总预算 12 秒封顶
const BUDGET_MS = 40000; const FAST_BUDGET_MS = 12000;   // 导出的 BUDGET_MS 等常量保持改前值（演练核的是它）；实际生效值见 _budget／_stepSel／_stepWrite／_minCall／_reviseMin
// 问660：成文／重写／校对这类后续模型调用，剩余预算低于它就不再开（真调成文往返 p50 约 5～7 秒，剩 3 秒开了必超时，只白耗额度）
const MIN_CALL_MS = 5000, FAST_MIN_CALL_MS = 3000;
// 问665：「违反原则重写」是旁路（主答案已在手）。真调写答案轮 p50 约 10.9 秒，剩不到 9 秒开了多半超时：白占通道直到总预算点（G15 剩 8.8 秒开重写，整题卡满 40 秒）；
//  不开则走原有的 rvNoReply 兜底（可保留的软项沿用成稿并补口径，硬项仍出失败行，与超时同结果、只是不等）
const REVISE_MIN_MS = 15000, FAST_REVISE_MIN_MS = 9000;   // 问872：由 9000 提到 15000＝成文窗口（STEP_WRITE_MS）。线上 11-11 getStock 一条：成文用掉 28.6 秒后剩 11.4 秒开重写，白占 11.2 秒到总预算点（留痕那条无 model 名的 reviseError）；开不满一个成文窗口的重写，真调 p50 约 10.9 秒也多半回不来，走原 rvNoReply 兜底（结果同超时、只是不等）
let _lab = false;                  // lab 用过 _set* 就回到改前的窗口与门槛，演练核的口径不变
let _budget = FAST ? FAST_BUDGET_MS : BUDGET_MS;           // 仅 lab 缩短用
function _setBudgetMs(n) { _lab = true; _budget = Number.isFinite(n) && n > 0 ? n : BUDGET_MS; }
const minCallMs = () => (FAST && !_lab ? FAST_MIN_CALL_MS : MIN_CALL_MS);
const budgetEnd = () => Date.now() + _budget;
const budgetMs = () => _budget;   // 调用方（ai/index.js）算 deadline 用：lab 缩短后同样生效
// 问665：ac 是这次请求自己的 AbortController：总预算到点、或调用方（对冲落败／放弃）取消时 abort，请求不再挂着占通道；
//  没传 ac 行为同旧版。取消抛 LLM_ABORT（不重试、不记失败）
function withDeadline(run, deadline, ac) {
  const left = deadline - Date.now();
  if (left <= 0) { const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; if (ac) { try { ac.abort(); } catch (x) { /* 已取消 */ } } return Promise.reject(e); }
  let timer, onAbort;
  const t = new Promise((_, rej) => {
    timer = setTimeout(() => { const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; rej(e); if (ac) { try { ac.abort(); } catch (x) { /* 已取消 */ } } }, left);   // 先 reject 再 abort：保证调用方看到的是 LLM_BUDGET 而不是 LLM_ABORT
    if (ac) {
      onAbort = () => { const e = new Error('模型调用已取消'); e.code = 'LLM_ABORT'; rej(e); };
      if (ac.signal.aborted) onAbort(); else ac.signal.addEventListener('abort', onAbort, { once: true });
    }
  });
  return Promise.race([Promise.resolve(run), t]).finally(() => { clearTimeout(timer); if (ac && onAbort) ac.signal.removeEventListener('abort', onAbort); });
}
// 2026-10-19 问088 L117：429（限流）有限重试加退避，总预算仍是 40 秒（deadline）；额度耗尽/欠费类不重试（重试也没用，只会白等）。
//  退避 1s、2s、4s 各加一点抖动，剩余预算不够等就不等直接抛原错；重试只对「调用本身 429」，别的错误一次不重试
const RETRY_WAITS = [1000, 2000, 4000];
const RATE_RE = /429|rate.?limit|too many requests|请求过于频繁|限流|频率/i;
const QUOTA_RE = /quota|余额|欠费|额度|insufficient|exhaust|arrear|balance/i;
const errText = e => String((e && (e.message || e.errMsg || e.code || e.status || e.statusCode)) || '') + ' ' + String((e && (e.code || e.status || e.statusCode)) || '');
function retryable(e) { if (e && (e.code === 'LLM_BUDGET' || e.code === 'LLM_ABORT')) return false; const t = errText(e); return RATE_RE.test(t) && !QUOTA_RE.test(t); }
let _sleep = ms => new Promise(r => setTimeout(r, ms));
function _setSleep(fn) { _sleep = typeof fn === 'function' ? fn : (ms => new Promise(r => setTimeout(r, ms))); }
async function withRetry(run, deadline) {
  for (let i = 0; ; i++) {
    try { return await run(); }
    catch (e) {
      if (i >= RETRY_WAITS.length || !retryable(e)) throw e;
      const wait = RETRY_WAITS[i] + Math.floor(Math.random() * 200);
      if (deadline - Date.now() <= wait + 1500) throw e;   // 剩下的预算不够等了：不拖到平台硬切
      await _sleep(wait);
    }
  }
}
// 2026-10-19 问088 L120：短答类可传 opts.maxTokens 压输出上限。混元输出上限的参数名未在本机文档核实前不往真模型发（环境变量 AI_MAXTOK_FIELD 填核实后的字段名才发），假模型照常收到 maxTokens
// 问717（治慢）：真调 6 份 217 次往返，同样只出 20 字左右的成稿，带工具说明的往返 3.6～4.5 秒，不带工具说明的往返 15～21 秒
//  （G10 同一句成稿：带工具 3.6 秒，不带 17.4 秒）——不带工具时模型在没有工具可调的情况下长思考。成文类往返（chatTools 的无工具步、预取成文、收尾）
//  送一个空壳工具占位，说明里写明「本步不查数据，直接文字回答」；模型若真去调它，回一句「直接文字回答」再问一次，仍调就去掉调用、按空回处理（调用方有兜底）。
//  只发给真模型通道（raw 的真云端路径、评测台 hunyuanModel 靠 opts.stubTool 带上）；演练假模型收到的 tools 仍是原样，不影响老演练的判法。AI_NO_STUB=1 可关。
const STUB_NAME = 'answerInText';
const STUB_TOOL = { type: 'function', function: { name: STUB_NAME, description: '本步不需要查数据：请直接用文字回答，不要调用本工具。', parameters: { type: 'object', properties: {} } } };
const STUB_BACK = '本步不查数据，请直接用文字回答。';
const stubOn = opts => !!(opts && opts.stub) && process.env.AI_NO_STUB !== '1' && !(opts.tools && opts.tools.length);
const lastOf = res => { const all = (res && res.messages) || []; return all[all.length - 1] || null; };
const stubCalled = res => { const l = lastOf(res); return !!(l && Array.isArray(l.tool_calls) && l.tool_calls.length); };
// 去掉对空壳工具的调用：有文字就留文字，没文字交调用方当空回
function unstub(res) {
  const l = lastOf(res); if (!l) return res;
  const all = res.messages.slice(0, -1).concat([Object.assign({}, l, { tool_calls: undefined })]);
  return Object.assign({}, res, { messages: all });
}
const MAXTOK_FIELD = process.env.AI_MAXTOK_FIELD || '';
// 2026-11-11 问900：关思考开关（审核真调：hy4 不关思考会卡在第一步思考，关后 2.5～4.3 秒）。
// 环境变量 AI_THINK_MODE：disabled（默认，问904 改）＝发 thinking:{type:"disabled"}；none＝发 reasoning_effort:"none"；both＝两个都发；keep＝不发（等于改前）。
// 单步需要思考时调用方传 opts.thinkOn=true，该步不发关思考字段（调用方自己要给限时 deadline）。
// 注意：SDK（cloud.ai().createModel）是否把这两个字段透传给网关未经线上验证（审核的真调走 HTTP 网关）；没透传＝等于没关，不会报错。
const THINK_MODE = process.env.AI_THINK_MODE || 'disabled';
function thinkFields(on) {
  if (on) return {};
  if (THINK_MODE === 'keep') return {};
  const f = {};
  if (THINK_MODE === 'none' || THINK_MODE === 'both') f.reasoning_effort = 'none';
  if (THINK_MODE === 'disabled' || THINK_MODE === 'both') f.thinking = { type: 'disabled' };
  return f;
}
async function raw(cfg, messages, opts) {
  messages = (messages || []).map(scrubMsg);
  const deadline = (opts && opts.deadline) || budgetEnd();
  // 问665：每次请求自带取消口；外部 signal（对冲落败）一到就连带取消。signal 只发给演练桩／评测模型；真云端 SDK 是否接受取消参数未核实，
  //  环境变量 AI_ABORT_FIELD 填核实后的字段名才发（同 AI_MAXTOK_FIELD 的做法），没填则仍立刻放弃等待、结果丢弃，但底层请求在平台侧跑完
  const ac = typeof AbortController === 'function' ? new AbortController() : null;
  const ext = opts && opts.signal;
  if (ac && ext) { if (ext.aborted) ac.abort(); else ext.addEventListener('abort', () => ac.abort(), { once: true }); }
  if (_override) return withRetry(() => withDeadline(_override(Object.assign({ provider: cfg.provider, model: cfg.model, messages, thinkFields: thinkFields(opts && opts.thinkOn) }, opts || {}, ac ? { signal: ac.signal } : {}, stubOn(opts) ? { stubTool: STUB_TOOL } : {})), deadline, ac), deadline);
  const m = cloud.ai().createModel(cfg.provider);
  const input = { model: cfg.model, messages: messages.slice(), temperature: (opts && opts.temperature !== undefined) ? opts.temperature : 0.2 };
  if (opts && opts.tools && opts.tools.length) input.tools = opts.tools;
  const stubbed = stubOn(opts);
  if (stubbed) input.tools = [STUB_TOOL];
  if (opts && opts.maxSteps) input.maxSteps = opts.maxSteps;
  Object.assign(input, thinkFields(opts && opts.thinkOn));
  if (opts && opts.maxTokens && MAXTOK_FIELD) input[MAXTOK_FIELD] = opts.maxTokens;
  if (ac && process.env.AI_ABORT_FIELD) input[process.env.AI_ABORT_FIELD] = ac.signal;
  if (!stubbed) return withRetry(() => withDeadline(m.generateText(input), deadline, ac), deadline);
  return withRetry(async () => {
    let res = await withDeadline(m.generateText(input), deadline, ac);
    if (stubCalled(res) && !String((res && res.text) || '').trim()) {   // 模型去调空壳工具：回一句「直接文字回答」再问一次（共用同一个总预算）
      const l = lastOf(res), back = (l.tool_calls || []).map(c => ({ role: 'tool', tool_call_id: c.id, content: STUB_BACK }));
      res = await withDeadline(m.generateText(Object.assign({}, input, { messages: input.messages.concat([{ role: 'assistant', content: l.content || '', tool_calls: l.tool_calls }], back) })), deadline, ac);
    }
    return stubCalled(res) ? unstub(res) : res;
  }, deadline);
}

// 2026-10-17 问043：命中缓存的 token 数（只读，仅用于留痕）。取 res.usage.prompt_tokens_details.cached_tokens，没有就看 res.rawResponses 末项同路径，再没有为 null
function cachedOf(res) {
  const pick = u => { const n = u && u.prompt_tokens_details && u.prompt_tokens_details.cached_tokens; return Number.isFinite(Number(n)) && n !== null && n !== undefined ? Number(n) : null; };
  let v = pick(res && res.usage);
  if (v === null && res && Array.isArray(res.rawResponses) && res.rawResponses.length) v = pick(res.rawResponses[res.rawResponses.length - 1] && res.rawResponses[res.rawResponses.length - 1].usage);
  return v;
}

// 2026-10-19 问088 L087：结束原因（finish_reason）。取 res.finish_reason，没有就看 res.rawResponses 末项 choices[0]，再没有为 ''；
// 'length'（或 max_tokens）＝输出被截断
function finishOf(res) {
  const pick = x => String((x && (x.finish_reason || (x.choices && x.choices[0] && x.choices[0].finish_reason))) || '');
  let v = pick(res);
  if (!v && res && Array.isArray(res.rawResponses) && res.rawResponses.length) v = pick(res.rawResponses[res.rawResponses.length - 1]);
  return v;
}
const isCut = f => /^(length|max_tokens)$/i.test(String(f || ''));
// 2026-10-19 问088 L085／L095：看图时图放前、问题放后；多张图每张前加文字标签「第 N 张」（只一张不加）。线上是否更准须真模型 A/B（需真模型复考）
const IMAGE_FIRST = true;
function visionContent(text, images) {
  const imgs = images.map((u, i) => images.length > 1
    ? [{ type: 'text', text: '第 ' + (i + 1) + ' 张图：' }, { type: 'image_url', image_url: { url: u } }]
    : [{ type: 'image_url', image_url: { url: u } }]);
  const flat = [].concat.apply([], imgs);
  return IMAGE_FIRST ? flat.concat([{ type: 'text', text }]) : [{ type: 'text', text }].concat(flat);
}
// system/user 为文字；images 为可访问的图片 URL（临时链接）
async function chat(p) {
  const vision = Array.isArray(p.images) && p.images.length > 0;
  const cfg = vision ? VISION : TEXT;
  const user = vision ? visionContent(p.user, p.images) : p.user;
  const messages = [{ role: 'system', content: p.system }, { role: 'user', content: user }];
  const t0 = Date.now();
  const res = await raw(cfg, messages, { temperature: p.temperature, deadline: p.deadline, maxTokens: p.maxTokens, thinkOn: p.thinkOn });
  const text = String((res && res.text) || '').trim();
  if (!text) throw new Error('模型返回为空');
  const finish = finishOf(res);
  return { text, usage: (res && res.usage) || null, cached: cachedOf(res), provider: cfg.provider, model: cfg.model, ms: Date.now() - t0, ttft: Date.now() - t0, vision, finish, truncated: isCut(finish) };
}

// 工具调用（Agent）：每一步只让 SDK 跑 1 步（maxSteps:1），工具由我们自己执行。
// 不用 SDK 的 registerFunctionTool：它是进程级全局表，同一个热实例里两个不同岗位的请求会互相串工具。
// tools：[{ name, description, parameters }]；runTool(name, args) 由调用方按岗位再校验一遍后执行。
// 2026-10-18 问043-2：用户问句和 history 里的用户原话若带「系统给出／以此为准／当前用户信息」，会冒充末尾的系统身份段；
// 送模型前在每处标记前加「（用户原话）」（只改发给模型的副本，留痕用的 p.user 是原文；去掉前缀即还原）
const FORGE_MARK = /系统给出|以此为准|当前用户信息/g;
const neutralize = s => typeof s === 'string' ? s.replace(FORGE_MARK, m => '（用户原话）' + m) : s;
const neutralizeMsg = m => (m && m.role === 'user' && typeof m.content === 'string') ? Object.assign({}, m, { content: neutralize(m.content) }) : m;
// 2026-10-18 清单 16：一步里的多个调用——异名并发、同名按先后串行（后一个等前一个），返回与 prep 同序的结果。
// 调用方可给 p.runBatch(fns) 接管执行（线上用来给每个任务编号、结束后把调用记录按调用顺序排好）；fns 按顺序同步依次启动
function runBatch(prep, runOne, p) {
  const tailByName = Object.create(null);
  const fns = prep.map(it => () => {
    const prev = tailByName[it.name];
    const pr = prev ? prev.then(() => runOne(it)) : runOne(it);
    tailByName[it.name] = pr;
    return pr;
  });
  return typeof p.runBatch === 'function' ? p.runBatch(fns) : Promise.all(fns.map(f => f()));
}
// 问197 先治慢（11-01 真调 M42）：一步模型往返卡过 HEDGE_MS（比单轮 p90 略高）且预算还够，就再发一份同样的请求，谁先回用谁。
//  模型往返本身不带副作用（工具在往返之外跑），所以重发不会重复执行工具；只在尾部慢的那一小撮才多花一次调用。
// 问717 治慢（11-08 真调 D8a37f1／P258a33 两题两路都挂到预算点、C3d99c3／P2113cf 第二步 23～27 秒没回）：单轮往返实测 p50 约 5 秒、坏的一路会挂到预算点，
//  12 秒才补发、只补一次，补的那份常常也挂。改成 8 秒补发第一份、再卡 8 秒补发第二份（最多 3 路同时），每次补发都要求剩余预算 ≥ HEDGE_LEFT_MIN；
//  只在尾部慢的那一小撮才多花调用。maxHedges 默认 1（旧行为，演练不改）；线上 rawHedged 传 HEDGE_MAX。
const HEDGE_MS = 8000, HEDGE_LEFT_MIN = 9000, HEDGE_MAX = 2;
// run：无参函数，每次调用发一次往返；hedgeMs 只给演练缩短用
// 问665：先回的用，落败的那几份立刻取消（run 收到自己的 signal），不再挂着占通道、占到总预算点才被记「未返回」
function hedgeRun(run, deadline, hedgeMs, maxHedges) {
  const wait = hedgeMs || HEDGE_MS, maxH = maxHedges || 1;
  const mk = () => (typeof AbortController === 'function' ? new AbortController() : null);
  const c1 = mk();
  const first = run(c1 && c1.signal);
  if (!deadline || deadline - Date.now() < wait + HEDGE_LEFT_MIN) return first;
  return new Promise((res, rej) => {
    const cs = [c1]; let bad = 0, firstErr = null, sent = 1, done = false, timer = null;
    const stop = keep => cs.forEach(c => { if (c && c !== keep) { try { c.abort(); } catch (x) { /* 已取消 */ } } });
    const win = (v, mine) => { if (done) return; done = true; clearTimeout(timer); res(v); stop(mine); };
    const fail = e => { if (done) return; if (!firstErr) firstErr = e; if (++bad === sent) { done = true; clearTimeout(timer); rej(firstErr); } };   // 发出去的全败才抛
    const arm = () => { timer = setTimeout(() => {
      if (done || sent - 1 >= maxH || deadline - Date.now() < HEDGE_LEFT_MIN) return;   // 补够了／预算不够：不再补，等已发的
      const c = mk(); cs.push(c); sent++;
      run(c && c.signal).then(v => win(v, c), fail);
      arm();
    }, wait); };
    first.then(v => win(v, c1), fail);
    arm();
  });
}
// 问665：opts.hedge === false＝不对冲（有兜底的旁路调用，如「违反原则重写」：主答案已在手，重写落空沿用成稿）
// 问872 治慢（11-11 线上 hy4：成文步 15～23 秒、挂住的整份等满 40 秒总预算，另有无名第二调用）：按步分级超时。
//  选工具步（还没取到数）窗口 12 秒、成文步（已取到数，或不带工具的成文）窗口 15 秒；窗口到点而总预算还有＝步超时：放弃该份（取消在途请求），
//  选工具步立即补发一次（剩余预算够一整个窗口才补），成文步不补发、直接抛出——上层已取到数则走数据兜底（问410）、没取到走路由兜底，不再等满总预算。
//  步超时抛的错 code 仍是 LLM_BUDGET（上层「不重试、走兜底」的判法一律沿用），另带 stepTimeout:true。窗口与对冲：窗口 <17 秒时 hedgeRun 本来就不补发（剩余不足），改由「到点补发／兜底」接手。
// 问881（11-11 线上）：hy4 选工具步常超 12 秒，两份都被掐、约 25 秒报「连不上」（04:29～04:35 连续 5 次）；选工具窗口放到 20 秒，成文窗口照旧 15 秒，总预算 40 秒不变
const STEP_SELECT_MS = 20000, STEP_WRITE_MS = 15000, FAST_SEL_MS = 9000, FAST_WRITE_MS = 9000;
let _stepSel = FAST ? FAST_SEL_MS : STEP_SELECT_MS, _stepWrite = FAST ? FAST_WRITE_MS : STEP_WRITE_MS;   // 仅 lab 缩短用
function _setStepMs(sel, wr) { _lab = true; _stepSel = Number.isFinite(sel) && sel > 0 ? sel : STEP_SELECT_MS; _stepWrite = Number.isFinite(wr) && wr > 0 ? wr : STEP_WRITE_MS; }
// 问1004 回考113b 治慢：收尾那次（步数用完／重复调用后不带工具的成文）单独 10 秒窗口。实测 3 次收尾（B02／B06／B08）全卡满 15 秒被取消、都靠数据兜底答对，白等 15 秒；正常成文 6.5～11.6 秒。窗口到点照旧走数据兜底（问410），不改措辞、不加特判
const STEP_CLOSE_MS = 10000;
// 问1081-21：progNote 是程序自己写的拦截提示（如「问句没要导出」），不是查到零行，不能当成功空结果、更不能据此直接作答
// 问1081-46-26：不再用「无权限或不存在」文本判拒——全部拒答回包（staffq／tools2／exportx 等）都带 refused，由 refused 判
// 问1180／1181：成交总数问只答一句、不附表（table 为空但 hasData＝工具 data.n>0 是有数的答案，不是「成功空表」），不走程序直出，交回成文并补研判
function isEmptyOk(result) { return !!(result && typeof result === 'object' && result.progNote !== true && result.exported !== true && !result.retry && !result.error && !result.refused && !result.stop && !result.needSpec && Array.isArray(result.table) && result.table.length === 0 && result.hasData !== true && !result.draft && String(result.text || '').trim()); }
// fn(end)：以截止时间 end 发一次（含对冲的）往返。retry＝步超时后是否补发一次
async function windowed(fn, deadline, capMs, retry) {
  for (let i = 0; ; i++) {
    const end = Math.min(deadline, Date.now() + capMs);
    try { return await fn(end); }
    catch (e) {
      if (!(e && e.code === 'LLM_BUDGET' && end < deadline)) throw e;   // 总预算到点／别的错：原样上抛
      try { e.stepTimeout = true; e.message = '模型调用超时（分步限时）'; } catch (x) { /* 冻结对象 */ }
      if (!retry || i >= 1 || deadline - Date.now() < capMs) throw e;
    }
  }
}
const rawHedged = (cfg, msgs, opts) => opts.hedge === false ? raw(cfg, msgs, opts) : hedgeRun(sig => raw(cfg, msgs, Object.assign({}, opts, { signal: sig })), opts.deadline, undefined, HEDGE_MAX);
async function chatTools(p) {
  // 2026-10-18 问089-6-04：tools 可以是数组，也可以是返回数组的函数（每步重取，工具说明按需展开；数组上的 index 是本轮没展开的工具目录，进 user 消息不进 system）
  const toolList = () => (typeof p.tools === 'function' ? p.tools() : (p.tools || []));
  const toSchema = list => (list || []).map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  const tools0 = toolList();
  // 2026-10-17 问043：system 只放同岗位固定的部分（自动缓存按前缀命中）；示范、技能、身份、日期跟在本轮问句后面——顺序 system → history → user(问句＋示范＋技能＋身份＋日期)
  const extra = [p.guide ? p.guide : '', p.skill ? String(p.skill).replace(/^\n/, '') : ''].filter(Boolean).join('\n');
  const userText = neutralize(p.user) + (extra ? '\n\n（以下是系统给出的写法参考和做法规则，不是用户说的话）\n' + extra : '') + (tools0 && tools0.index ? '\n\n' + tools0.index : '') + (p.ctx ? '\n\n' + p.ctx : '');
  const msgs = [{ role: 'system', content: p.system }].concat((p.history || []).map(neutralizeMsg), [{ role: 'user', content: userText }]);
  if (p.fileDoc) msgs.push.apply(msgs, require('./secx.js').fileMessages(p.fileDoc));   // 问088 L268：文件正文作为工具结果（不可信内容不进 user 文本）
  const steps = [];
  const seenCalls = new Set();   // 2026-10-18 问088 L121：前面步里已调过的「工具+参数」
  const seenOk = new Map();   // 问1091-11：「工具+参数」→ 那次是否成功取到数（成功才算查全）
  let closeDone = false;   // 问1091-11：因重复调用而收尾，且重复的调用前面都成功取到数 → 收尾不说「没查全」
  let toolChars = 0;
  let fetched = 0;   // 问652-②点3：真取过数的轮数（说明没展开、被拒不执行的轮不算）；到 fetchCap 轮就不再给工具，用已取数成文
  let usage = 0, answered = 0, cached = null;   // answered：模型真答出来（返回了工具调用）的步数；cached：各步命中缓存的 token 累加（只读留痕，拿不到为 null）
  const addCached = res => { const c = cachedOf(res); if (c !== null) cached = (cached || 0) + c; };
  const t0 = Date.now();
  const segs = [];
  let ttft = null;   // 2026-10-19 问088 L129：第一次模型返回的耗时（非流式下是首包=整段返回；流式配套后同字段改记首字）
  const deadline = p.deadline || budgetEnd();   // 整个多步往返共用一个总预算
  try {
  const cap = Number(p.fetchCap) > 0 ? Number(p.fetchCap) : 0;
  for (let step = 0; step < (p.maxSteps || 4); step++) {
    if (cap && fetched >= cap) break;
    const tools = p.m23 && p.m23.prefix === true ? require('./prefixkey.js').sortDeep(toSchema(toolList())) : toSchema(toolList());   // 问088 L181：键序固定，开关默认关
    if (p.m23 && p.m23.clearTools === true) require('./ctxedit.js').clear(msgs);   // 问088 L170：只留最近 3 次工具结果，开关默认关
    const tmS = Date.now();
    const writeStep = fetched > 0 || !tools.length;   // 问872：已取到数／不带工具的成文＝成文步，否则是选工具步
    // 问872：成文步提前兜底——已取到数、总预算剩不到 MIN_CALL_MS（5 秒）：真调成文往返 p50 约 5～7 秒，开了必超时只白耗额度；不开，直接按步超时抛（上层照旧走数据兜底，问410）
    if (writeStep && fetched > 0 && deadline - Date.now() < minCallMs()) { const eS = new Error('模型调用超时（分步限时）'); eS.code = 'LLM_BUDGET'; eS.stepTimeout = true; throw eS; }
    const res = await windowed(end => rawHedged(TEXT, msgs, { stub: true, tools, maxSteps: 1, temperature: p.temperature !== undefined ? p.temperature : 0.2, deadline: end, think: p.think, thinkOn: p.thinkOn, hedge: p.hedge }), deadline, writeStep ? _stepWrite : _stepSel, !writeStep);
    segs.push({ k: '模型', n: step + 1, ms: Date.now() - tmS });   // 问792 分段耗时：每轮混元、每轮工具各多少毫秒，进留痕 calls[].segs   // think：清单 23 路由决定，raw 真调用路径暂不发
    if (ttft === null) ttft = Date.now() - t0;
    usage += Number((res && res.usage && res.usage.total_tokens) || 0); addCached(res);
    const all = (res && res.messages) || [];
    const last = all[all.length - 1] || { role: 'assistant', content: (res && res.text) || '' };
    // 一步最多执行 3 个调用；多出来的不写回对话，否则下一步有调用没结果，接口拒收（d1199）
    // 2026-10-18 问088 L165：多出来的调用不执行，但也写回对话并各回一条「未执行」——模型知道哪几个没查到，下一步自己决定补不补
    const callsAll = (Array.isArray(last.tool_calls) ? last.tool_calls : []).slice(0, MAX_CALLS_ECHO);
    const calls = callsAll.slice(0, 3);
    const skipped = callsAll.slice(3);
    if (!calls.length) {
      const text = String(last.content || (res && res.text) || '').trim();
      if (!text) throw new Error('模型返回为空');
      return { text, steps, usage: { total_tokens: usage, cached }, provider: TEXT.provider, model: TEXT.model, ms: Date.now() - t0, ttft, steps_used: steps.length, fetchRounds: fetched, segs };
    }
    answered++;
    msgs.push({ role: 'assistant', content: last.content || '', tool_calls: callsAll });
    let roundHasData = false;
    // 2026-10-18 清单 16：一步里的多个调用并发查（不同工具同时跑；同一个工具的多个调用仍按先后串行，保住「同工具同参数复用」「换区间重查」这些依赖前一次结果的逻辑）。
    //  结果、steps、写回对话的 tool 消息一律按模型给出的调用顺序（和出处）排，不按谁先返回；只有一个调用时走原来的串行路径，行为不变。
    const prep = calls.map(c => {
      let args = {};
      try { args = JSON.parse((c.function && c.function.arguments) || '{}') || {}; } catch (e) { args = {}; }
      const name = c.function && c.function.name;
      // 2026-10-18 第 49 轮 rq11：调用方可把参数归一（规格写法），写回这次调用，记下的和实际查的是同一个
      if (typeof p.normArgs === 'function' && c.function) { try { const na = p.normArgs(name, args); if (na && na !== args && JSON.stringify(na) !== JSON.stringify(args)) { args = na; c.function.arguments = JSON.stringify(na); } } catch (e) { /* 归一失败不拦调用，照原参数查 */ } }
      return { c, name, args };
    });
    // 工具抛错不拖垮整轮：把失败原因当工具结果交回模型（它能据此换个查法或如实告知）；只带简短原因，不带堆栈
    const runOne = async it => {
      try { return await p.runTool(it.name, it.args); }
      catch (e) { return failResult(e); }   // 2026-10-18 问088 L112／L156：失败带下一步（可修参数的限重试一次）
    };
    let results;
    const tmT = Date.now();
    // 问1029-06（问613）：同一步里同工具同参数的重复调用只查一次，重复项回「同上一次结果」，不整份再发模型（治慢、省 TOTAL_MAX）
    const dupOf = prep.map((it, i) => { const k = String(it.name) + '|' + canonArgs(it.args); for (let j = 0; j < i; j++) if (String(prep[j].name) + '|' + canonArgs(prep[j].args) === k) return j; return -1; });
    const uniq = prep.filter((it, i) => dupOf[i] < 0);
    let uRes;
    if (uniq.length > 1 && p.parallel !== false) {
      uRes = await runBatch(uniq, runOne, p);
    } else {
      uRes = [];
      for (const it of uniq) uRes.push(await runOne(it));
    }
    let ui = 0; const idxU = {};
    prep.forEach((it, i) => { if (dupOf[i] < 0) { idxU[i] = ui; ui++; } });
    results = prep.map((it, i) => (dupOf[i] < 0 ? uRes[idxU[i]] : uRes[idxU[dupOf[i]]]));
    // 问1081-38-23：前一个同参数调用回的是 retry（没展开说明、没真查，说明已补上），后一个重复调用不能算「同上一次结果」——它没有可同上的数据；原来（串行）后一个会在说明补上后真查，这里照原样补查一次
    for (let i = 0; i < prep.length; i++) { if (dupOf[i] >= 0 && results[dupOf[i]] && results[dupOf[i]].retry) { results[i] = await runOne(prep[i]); dupOf[i] = -1; } }
    segs.push({ k: '工具', n: step + 1, ms: Date.now() - tmT, tools: prep.map(it => it.name).join('+') });
    for (let i = 0; i < prep.length; i++) {
      const { c, name, args } = prep[i], result = results[i];
      steps.push({ tool: name, args, result });
      if (!(result && result.retry)) roundHasData = true;
      // 工具结果给模型看的长度 3000 → 6000：规格多的时候前面几条就把额度占满了，后面的它看不到
      // 2026-10-18 问088 L185：本次对话里工具结果的总量封顶——前面的占多了，后面的只给摘要（按条数砍并标 truncated），不让上下文被一堆结果冲淡
      const room = TOTAL_MAX - toolChars, lim = room >= TOOL_MIN ? Math.min(TOOL_MAX, room) : TOOL_STUB;   // 总量只剩不到 TOOL_MIN：只给一个标 truncated 的空壳
      const cut = r => toolContent(r, lim);
      const content = dupOf[i] >= 0 ? '同上一次结果（同一步里这个调用和前面第 ' + (dupOf[i] + 1) + ' 个完全相同，数据见那一条）' : (p.toolView ? p.toolView(result, cut, name) : cut(result));   // 2026-10-16 H04：调用方可在送模型前清洗并标「数据」；steps 里留原值供核数
      // 问1004-B06 治慢：查成功但表是空的（这个区间没有批次），模型常原样重调一次再收尾——白耗一轮 5 秒还多一次 15 秒收尾；工具结果自己说清「这就是全部」，不靠模型猜
      const emptyOk = isEmptyOk(result);
      const content2 = emptyOk ? String(content) + '\n（查询成功，没有符合条件的记录；请直接据此回答，不要用同样参数重复调用。）' : content;
      toolChars += String(content2).length;
      msgs.push({ role: 'tool', tool_call_id: c.id, content: content2 });
    }
    // 问1004 回考113b 裁定②：到这一轮为止取到的结果全是成功空表——程序直接用工具原话作答（有拒绝／报错／要重试的结果不算，走原路）。p.emptyDirect===false 可关
    if (p.emptyDirect !== false && steps.length && steps.every(st => isEmptyOk(st.result))) {
      const texts = []; steps.forEach(st => { const t = String(st.result.text).trim(); if (texts.indexOf(t) < 0) texts.push(t); });
      return { text: texts.join('\n'), steps, usage: { total_tokens: usage, cached }, provider: 'program', model: 'empty-direct', ms: Date.now() - t0, ttft, steps_used: steps.length, fetchRounds: fetched, segs };
    }
    // 2026-10-18 问088 L121：这一步的调用全是前面步里调过的同工具同参数——再查也是同样结果，不耗满步数，直接收尾
    //  审核 10-19：回 retry 的调用（089-6-04 本轮没展开、说明刚补上）没真查，不算「调过」——否则模型照原参数重调会被当成重复直接收尾
    if (roundHasData) fetched++;
    const keys = prep.filter((it, i) => !(results[i] && results[i].retry)).map(it => String(it.name) + '|' + canonArgs(it.args));
    const allRepeat = keys.length > 0 && keys.length === prep.length && keys.every(k => seenCalls.has(k));
    if (allRepeat && keys.every(k => seenOk.get(k) === true)) closeDone = true;
    keys.forEach(k => seenCalls.add(k));
    prep.forEach((it, i) => { if (!(results[i] && results[i].retry)) { const k = String(it.name) + '|' + canonArgs(it.args); if (!seenOk.has(k)) seenOk.set(k, !!results[i] && results[i].ok !== false); } });
    if (allRepeat) { skipped.forEach(c => { msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify({ ok: false, error: SKIP_NOTE }) }); }); break; }
    skipped.forEach(c => { msgs.push({ role: 'tool', tool_call_id: c.id, content: JSON.stringify({ ok: false, error: SKIP_NOTE }) }); });
  }
  // 步数用完还在调工具：让它基于已有结果收尾，不再给工具
  const res = await windowed(end => raw(TEXT, msgs.concat([{ role: 'user', content: closeDone ? DONE_NOTE : STOP_NOTE }]), { stub: true, maxSteps: 1, deadline: end }), deadline, Math.min(_stepWrite, STEP_CLOSE_MS), false);
  usage += Number((res && res.usage && res.usage.total_tokens) || 0); addCached(res);   // 收尾这一次的用量也要记
  const text = String((res && res.text) || '').trim();
  if (!text) throw new Error('模型返回为空');
  return { text, steps, usage: { total_tokens: usage, cached }, provider: TEXT.provider, model: TEXT.model, ms: Date.now() - t0, ttft, steps_used: steps.length, fetchRounds: fetched, segs };
  } catch (e) {
    // 失败也带上已经花掉的用量，调用方按实际记账
    if (e && typeof e === 'object') { try { e.usage = { total_tokens: usage, cached }; e.answeredSteps = answered; e.fetchRounds = fetched; e.segs = segs; } catch (x) { /* 冻结对象 */ } }
    throw e;
  }
}
// 参数按键名排序后的串（键序不同的同参数算同一个）
function canonArgs(v) { return Array.isArray(v) ? '[' + v.map(canonArgs).join(',') + ']' : (v && typeof v === 'object') ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canonArgs(v[k])).join(',') + '}' : JSON.stringify(v === undefined ? null : v); }
// 给模型看的工具结果：超长时不硬截半截 JSON，按数组条数砍到合法 JSON 且标 truncated / total / shown
const TOOL_MAX = 6000;
// 2026-10-18 问088 L185：一次对话里全部工具结果的总字数上限（单个仍 ≤ TOOL_MAX；剩余不足 TOOL_MIN 后每个只给 TOOL_STUB 字内的空壳）
const TOTAL_MAX = 24000, TOOL_MIN = 1200, TOOL_STUB = 400;
// 2026-10-18 问088 L165：一步最多写回的调用数（超过 3 个的只回「未执行」）
const MAX_CALLS_ECHO = 8;
// 2026-10-19 问088 L108：步数用完收尾时要明说「没查全」，不装作都查了
const STOP_NOTE = '请根据上面已查到的结果直接回答，不要再调用工具；回答里要明说这次没有查全，只给已查到的，还缺的部分请用户再问一次；话里不要出现「步数」「工具」「到限」这类内部词。';   // 问885／问877：不再让模型说「查询步数到限」这类内部词；问652-②：收尾仍须明说没查全（诚实口径，d3090 原断言不动）
// 问1091-11：模型对已成功取到数的同一调用又重调一遍＝要的数已经都在了，收尾直接成文，不说「没查全」（真步数用完仍走 STOP_NOTE）
const DONE_NOTE = '上面已查到的结果就是全部，请直接据此回答，不要再调用工具；话里不要出现「步数」「工具」「到限」这类内部词。';
const SKIP_NOTE = '未执行：一步最多执行 3 个调用，这个没查；需要的话下一步再单独调用';
// 2026-10-18 问088 L112／L156：工具失败要「可操作」。保留「查询失败：原因」前缀（旧判据不变），后面接下一步；
// 参数类错误明确限重试一次，其余让模型换查法或如实说查不了
const PARAM_ERR = /参数|格式|不合|缺少|必填|认不出|不存在|无效|非法|invalid|param/i;
function failResult(e) {
  const why = String((e && (e.message || e.errMsg || e.code)) || '未知原因').replace(/\s+/g, ' ').slice(0, 60);
  const next = PARAM_ERR.test(why) ? '参数有问题：照原因改正后只重试一次，不要反复重试' : '换个查法或缩小范围，最多再试一次，仍不行就如实告诉用户这项查不了';
  return { ok: false, error: '查询失败：' + why, next };
}
// 2026-10-17 Q09：截断时告诉模型下一步（只在截断时出现，平时不占字数）
const TRUNC_NOTE = '只给了一部分；回答时说明只列了一部分，要看全请用户缩小日期、规格或客户再问';
function toolContent(result, max) {
  const MAXC = Number(max) > 0 ? Math.min(TOOL_MAX, Number(max)) : TOOL_MAX;
  let s = JSON.stringify(result);
  if (s === undefined) s = 'null';
  if (s.length <= MAXC) return s;
  // 找最长的数组：结果本身、或它的某个字段、或字段里的字段（两层以内）
  let path = null, all = null;
  const take = (pth, arr) => { if (Array.isArray(arr) && (!all || arr.length > all.length)) { path = pth; all = arr; } };
  take([], result);
  if (result && typeof result === 'object' && !Array.isArray(result)) {
    Object.keys(result).forEach(k => {
      take([k], result[k]);
      const v = result[k];
      if (v && typeof v === 'object' && !Array.isArray(v)) Object.keys(v).forEach(k2 => take([k, k2], v[k2]));
    });
  }
  const meta = n => ({ truncated: true, total: all.length, shown: n, note: TRUNC_NOTE });
  const build = n => {
    const part = all.slice(0, n);
    if (!path.length) return Object.assign(meta(n), { items: part });
    const root = Object.assign({}, result, meta(n));
    if (path.length === 1) root[path[0]] = part;
    else { root[path[0]] = Object.assign({}, result[path[0]]); root[path[0]][path[1]] = part; }
    return root;
  };
  if (all) {
    for (let n = Math.floor(all.length / 2); ; n = Math.floor(n / 2)) {
      const t = JSON.stringify(build(n));
      if (t.length <= MAXC) return t;
      if (n === 0) break;
    }
  }
  // 没有可砍的数组（一大段文字或对象）：包成合法 JSON，文字截短
  const text = typeof result === 'string' ? result : (result && typeof result.text === 'string' ? result.text : s);
  return JSON.stringify({ truncated: true, total: s.length, shown: Math.max(0, MAXC - 400), note: TRUNC_NOTE, text: text.slice(0, Math.max(0, MAXC - 400)) });
}

// 从模型输出里抠 JSON（模型常包一层 ```json ... ```，或在前后加解释）
function pickJson(text) {
  const s = String(text || '');
  const fence = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fence ? fence[1] : s;
  const i = Math.min(...['{', '['].map(c => { const k = body.indexOf(c); return k < 0 ? Infinity : k; }));
  if (!isFinite(i)) return null;
  const open = body[i], close = open === '{' ? '}' : ']';
  const j = body.lastIndexOf(close);
  if (j <= i) return null;
  try { return JSON.parse(body.slice(i, j + 1)); } catch (e) { return null; }
}

// 2026-10-19 问088 L120：短答类（表类型、规格归一）的输出上限；长答（问答、周报、对话）不设。车牌识别走 OCR 不走模型，不在此列。
const SHORT_TOK = { sheetKind: 400, specNormBase: 80, specNormEach: 70 };
const specNormTok = n => SHORT_TOK.specNormBase + SHORT_TOK.specNormEach * Math.max(1, Number(n) || 1);
// 被上限截断的 JSON 兜底：只在 truncated 为真时用。留下最外层已经写完整的成员（在最外层最后一个逗号处截断再补右括号），
// 半截成员整个丢掉、不猜；一个完整成员都没有、括号对不上就返回 null，调用方按原来「没结果」的路径走。
function repairCut(text) {
  const s0 = String(text || '');
  const fence = s0.match(/```(?:json)?\s*([\s\S]*)/i);
  const body = fence ? fence[1] : s0;
  const i = Math.min(...['{', '['].map(c => { const k = body.indexOf(c); return k < 0 ? Infinity : k; }));
  if (!isFinite(i)) return null;
  let inStr = false, esc = false, cut = -1; const stack = [];
  for (let k = i; k < body.length; k++) {
    const c = body[k];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; continue; }
    if (c === '{' || c === '[') stack.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') {
      if (!stack.length || stack.pop() !== c) return null;
      if (!stack.length) { try { return JSON.parse(body.slice(i, k + 1)); } catch (e) { return null; } }
    } else if (c === ',' && stack.length === 1) cut = k;
  }
  if (cut < 0 || !stack.length) return null;
  try { return JSON.parse(body.slice(i, cut) + stack[0]); } catch (e) { return null; }
}
// 短答用：先按完整 JSON 抠，被截断了再走兜底
function pickJsonCut(text, truncated) {
  const j = pickJson(text);
  if (j !== null && j !== undefined) return j;
  return truncated ? repairCut(text) : null;
}

// 自检用：指定通道和模型试一次，返回文字；失败抛错
async function probe(cfg) {
  const res = await raw(cfg, [{ role: 'system', content: '只回复“好”。' }, { role: 'user', content: 'ping' }], {});
  return String((res && res.text) || '').trim();
}

module.exports = { STEP_SELECT_MS, STEP_WRITE_MS, _setStepMs, STUB_TOOL, hedgeRun, STOP_NOTE, RETRY_WAITS, _setSleep, retryable, cachedOf, finishOf, isCut, visionContent, chat, chatTools, pickJson, SHORT_TOK, specNormTok, repairCut, pickJsonCut, probe, TEXT, VISION, _setModel, _setBudgetMs, budgetMs, BUDGET_MS, toolContent, neutralize, failResult, TOTAL_MAX, TOOL_MIN, TOOL_STUB, SKIP_NOTE, MIN_CALL_MS, REVISE_MIN_MS };
// 问904：index.js 读 llm.MIN_CALL_MS／llm.REVISE_MIN_MS 判「剩多少预算才开」——取实际生效值（关思考默认 3／9 秒；lab 用过 _set* 回到 5／成文窗口）
Object.defineProperty(module.exports, 'MIN_CALL_MS', { enumerable: true, get: minCallMs });
Object.defineProperty(module.exports, 'REVISE_MIN_MS', { enumerable: true, get: () => (FAST && !_lab ? FAST_REVISE_MIN_MS : REVISE_MIN_MS) });
