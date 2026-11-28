// d1781 · 2026-10-12 审核令：智能体（aitrade）模型出口改走云开发自带模型通道 cloud.ai().createModel(provider).generateText；
//   追问每人每日上限可按岗位单设（budget.ask.perUserByRole，物采、库管 3 次，没有就落回 perUser）。
// 覆盖：①model_assist 任务说明走模型且过事实白名单 ②追问走模型并计额 ③物采／库管第 4 次追问被拦、公司领导按原 perUser
//   ④额度用尽回不可用且不调模型 ⑤模型抛错／超时／回空退模板、不抛、不写日志 ⑥rules_only 完全不调模型
//   ⑦cloud.ai 不存在回 NOT_CONFIGURED 不抛（及真通道调用参数、号码打码）⑧源码不再读旧端点与密钥环境变量。
// 用法：node lab/d1781_aitrade_model_channel.js
'use strict';
const fs = require('fs'), path = require('path');
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
let n = 0, bad = 0;
const ck = (c, m) => { n++; if (!c) bad++; console.log('  ' + (c ? '✅' : '❌') + ' ' + m); };
const cases = [];
const T = (id, name, fn) => cases.push({ id, name, fn });

const AN = () => ({ type: 'OLD_STOCK_SALE', scopeKey: 'role:boss', version: 1, priorityClass: 'ordinary',
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, daysSinceOutbound: 20, ageLabel: '账面成本层库龄', currentFenPerTon: 380000, lowLineFenPerTon: 370000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, costFen: 7000000, grossFen: 600000, fundingFen: 9000, contributionFen: 591000, missing: [] }] });
const actorOf = (role, over) => Object.assign({ userId: 'U-x', role, scopeKey: 'role:' + role, orgUnit: '物资贸易总部', companyKey: null }, over || {});
const cfgOn = over => Object.assign({ executionMode: 'model_assist', budget: { dailyCalls: 5, dailyTokens: 50000, perRole: { boss: 9, unit: 9, sales: 9, purchase: 9, keeper: 9, guest: 9, admin: 9 } } }, over || {});
const GOOD = { summary: '库存 {f1} 可售', points: [] };
// 注入假模型：记下每次入参，按 mode 回包
function model(mode) {
  const m = { n: 0, reqs: [], fn: async req => {
    m.n++; m.reqs.push(req);
    if (mode === 'throw') throw new Error('SECRET-PROMPT-LEAK-boom');
    if (mode === 'hang') return new Promise(() => {});
    if (mode === 'empty') return { text: '   ' };
    if (mode === 'nonstring') return { text: { a: 1 } };
    return { text: typeof mode === 'string' ? mode : JSON.stringify(mode || GOOD), usage: { total_tokens: 900 } };
  } };
  return m;
}
async function quiet(fn) {   // 抓控制台输出，证明失败路径不写日志
  const out = [], keep = {};
  ['log', 'error', 'warn', 'info'].forEach(k => { keep[k] = console[k]; console[k] = (...a) => out.push(a.join(' ')); });
  try { return { r: await fn(), out }; } finally { Object.keys(keep).forEach(k => { console[k] = keep[k]; }); }
}

const cand = () => ({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'quote', role: 'purchase' }, { taskKind: 'verify', role: 'keeper' }] });
const ASK = over => Object.assign({ dailyCalls: 50, dailyTokens: 500000, perUser: 5, perRole: { boss: 20, unit: 20, sales: 20, purchase: 20, keeper: 20, guest: 20, admin: 20 }, perUserByRole: { purchase: 3, keeper: 3 } }, over || {});
async function seed(askOver, mode) {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const c0 = F.S.ai_trade_config[0];
  c0.executionMode = mode || 'model_assist'; c0.budget = Object.assign({}, c0.budget, { ask: askOver === null ? undefined : ASK(askOver) });
  await M('store.js').upsertCase(cand(), { cfg: c0, users: F.S.users });
  const ts = F.S.ai_trade_tasks.filter(t => !t.docKind);
  return { cfg: c0, dk: ts.find(t => t.taskKind === 'decide' && t.userId), pk: ts.find(t => t.role === 'purchase' && t.userId), kk: ts.find(t => t.taskKind === 'verify' && t.role === 'keeper' && t.userId) };
}
const actor = async tk => (await M('auth.js').resolveActor('oT-' + tk.userId.replace('U-', ''))).actor;
const askOne = async (s, tk, extra) => M('ask.js').ask(await actor(tk), { cfg: s.cfg }, Object.assign({ taskId: tk._id, version: 1, question: '这个量多不多？' }, extra || {}), {});
const askDoc = () => (F.S.ai_trade_runs || []).find(d => /^ASK_/.test(d._id));

T('C1', '①model_assist 任务说明走模型（默认通道 cloudbase / hy3），输出过事实白名单：占位符代入真值，裸数字打回模板', async () => {
  F.fresh(); const m = model(GOOD); M('llm.js')._setModel(m.fn);
  const r = await M('explain.js').explain(actorOf('boss'), AN(), { cfg: cfgOn() });
  ck(r.source === 'model' && r.summary.indexOf('20 吨') >= 0 && m.n === 1, '走模型，占位符代入真值：' + r.summary);
  const q = m.reqs[0];
  ck(q.provider === 'cloudbase' && q.model === 'hy3' && q.messages[0].role === 'system' && q.messages[1].role === 'user' && Object.keys(q).filter(k => k !== 'provider').sort().join() === 'messages,model,temperature', '入参：provider=cloudbase、model=hy3、system+user 两条、入参只有 model、messages、temperature 三个键（不下传 maxTokens）');
  F.fresh(); const m2 = model({ summary: '可售 20 吨', points: [] }); M('llm.js')._setModel(m2.fn);
  const b = await M('explain.js').explain(actorOf('boss'), AN(), { cfg: cfgOn() });
  ck(b.source === 'template' && b.reason === 'MODEL_OUTPUT_REJECTED' && m2.n === 1, '模型写裸数字：打回模板（MODEL_OUTPUT_REJECTED）');
  F.fresh(); const m3 = model({ summary: '库存 {f99}', points: [] }); M('llm.js')._setModel(m3.fn);
  const u = await M('explain.js').explain(actorOf('boss'), AN(), { cfg: cfgOn() });
  ck(u.source === 'template' && u.reason === 'MODEL_OUTPUT_REJECTED', '模型引用事实白名单之外的占位符：打回模板');
});

T('C2', '②追问走模型并计额：ASK_ 预算记 1 次、按模型回报的实际用量结算', async () => {
  const s = await seed(); const m = model(GOOD); M('llm.js')._setModel(m.fn);
  const r = await askOne(s, s.dk);
  ck(r.ok === true && m.n === 1 && /\d/.test(r.data.answer.summary), '追问得到回答（模型调了 1 次）：' + (r.data && r.data.answer && r.data.answer.summary));
  const d = askDoc();
  ck(d && d.calls === 1 && d.byRole.boss === 1 && d.tokens === 900, 'ASK_ 预算：calls=1、byRole.boss=1、tokens 按实际 900 结算');
});

T('C3', '③追问每人上限：物采、库管第 4 次被拦（3 次），公司领导所在岗位按原 perUser（5 次）', async () => {
  const s = await seed(); const m = model(GOOD); M('llm.js')._setModel(m.fn);
  ck(!!s.pk && !!s.kk && !!s.dk, '夹具里有物采、库管、公司领导的任务');
  const run = async tk => { const rs = []; for (let i = 0; i < 4; i++) rs.push(await askOne(s, tk)); return rs; };
  const p = await run(s.pk), n0 = m.n;
  ck(p[0].ok && p[1].ok && p[2].ok && p[3].ok === false && p[3].data.reason === 'BUDGET_EXHAUSTED', '物采：前 3 次通过，第 4 次 BUDGET_EXHAUSTED（' + p.map(x => x.ok).join(',') + '）');
  const k = await run(s.kk);
  ck(k[0].ok && k[1].ok && k[2].ok && k[3].ok === false && k[3].data.reason === 'BUDGET_EXHAUSTED', '库管：前 3 次通过，第 4 次被拦');
  ck(m.n === n0 + 3, '被拦的两次没有调模型（模型累计 ' + m.n + ' 次）');
  const b = []; for (let i = 0; i < 6; i++) b.push(await askOne(s, s.dk));
  ck(b.slice(0, 5).every(x => x.ok) && b[5].ok === false && b[5].data.reason === 'BUDGET_EXHAUSTED', '公司领导：按原 perUser=5，第 6 次才被拦');
  const d = askDoc();
  ck(d.byUser[s.pk.userId] === 3 && d.byUser[s.kk.userId] === 3 && d.byUser[s.dk.userId] === 5, 'byUser 计数：物采 3、库管 3、领导 5');
  // 没配 perUserByRole：物采落回 perUser
  const s2 = await seed({ perUserByRole: undefined }); M('llm.js')._setModel(model(GOOD).fn);
  let ok = 0; for (let i = 0; i < 5; i++) if ((await askOne(s2, s2.pk)).ok) ok++;
  ck(ok === 5, '没配 perUserByRole：物采落回 perUser（5 次都通过）');
  // 配坏（非对象／岗位值非正数）：整体回不可用或落回 perUser，不放宽
  const s3 = await seed({ perUserByRole: 'x' }); const m3 = model(GOOD); M('llm.js')._setModel(m3.fn);
  const bb = await askOne(s3, s3.pk);
  ck(bb.ok === false && bb.data.reason === 'ASK_BUDGET_NOT_SET' && m3.n === 0, 'perUserByRole 配成字符串：当未配置，不调模型');
  const s4 = await seed({ perUserByRole: { purchase: 0, keeper: -1 } }); M('llm.js')._setModel(model(GOOD).fn);
  let ok4 = 0; for (let i = 0; i < 6; i++) if ((await askOne(s4, s4.pk)).ok) ok4++;
  ck(ok4 === 5, '岗位值为 0 或负数：当没配，落回 perUser=5（不放宽）');
});

T('C4', '④额度用尽：追问回不可用、任务说明退模板，且都不再调模型', async () => {
  const s = await seed({ dailyCalls: 2 }); const m = model(GOOD); M('llm.js')._setModel(m.fn);
  await askOne(s, s.dk); await askOne(s, s.dk);
  const r = await askOne(s, s.dk);
  ck(r.ok === false && r.code === 'ASK_UNAVAILABLE' && r.data.reason === 'BUDGET_EXHAUSTED' && m.n === 2, '追问日总量用尽：ASK_UNAVAILABLE / BUDGET_EXHAUSTED，模型没再调');
  F.fresh(); const m2 = model(GOOD); M('llm.js')._setModel(m2.fn);
  const e = await M('explain.js').explain(actorOf('boss'), AN(), { cfg: cfgOn({ budget: { dailyCalls: 0, dailyTokens: 0 } }) });
  ck(e.source === 'template' && m2.n === 0, '任务说明额度为 0：退模板，模型 0 调用');
  const s5 = await seed({ perUser: 0 }); const m5 = model(GOOD); M('llm.js')._setModel(m5.fn);
  const z = await askOne(s5, s5.dk);
  ck(z.ok === false && z.data.reason === 'ASK_BUDGET_NOT_SET' && m5.n === 0, '没配每人上限：回不可用，不调模型');
});

T('C5', '⑤模型抛错／超时／回空／回非文字：llm.call 回 code 不抛，任务说明退确定性模板，追问回不可用；全程不写日志', async () => {
  const L = () => M('llm.js');
  const want = { throw: 'LLM_FAILED', hang: 'LLM_TIMEOUT', empty: 'LLM_BAD_RESPONSE', nonstring: 'LLM_BAD_RESPONSE' };
  for (const mode of Object.keys(want)) {
    F.fresh(); const m = model(mode); L()._setModel(m.fn); if (mode === 'hang') L()._setTimeoutMs(40);
    const { r, out } = await quiet(() => L().call({ system: 'SYS-内部提示词', user: '{"question":"问题X"}', maxTokens: 100 }));
    ck(r && r.code === want[mode] && !r.text, mode + ' → llm.call 回 ' + r.code);
    ck(!out.some(l => /SYS-|问题X|SECRET-PROMPT|boom/.test(l)) && out.length === 0, mode + ' → 控制台零输出（提示词与错误原文不进日志）');
    F.fresh(); const m2 = model(mode); L()._setModel(m2.fn); if (mode === 'hang') L()._setTimeoutMs(40);
    const e = await M('explain.js').explain(actorOf('boss'), AN(), { cfg: cfgOn() });
    ck(e.source === 'template' && e.reason === want[mode] && e.summary && e.points.length > 0, mode + ' → 任务说明退模板（' + e.reason + '），有内容');
    const s = await seed(); L()._setModel(model(mode).fn); if (mode === 'hang') L()._setTimeoutMs(40);
    const a = await askOne(s, s.dk);
    ck(a.ok === false && a.code === 'ASK_UNAVAILABLE' && a.data.reason === want[mode], mode + ' → 追问回不可用（' + (a.data && a.data.reason) + '），不退假答');
  }
  const t0 = Date.now(); F.fresh(); M('llm.js')._setModel(null);
  ck(M('llm.js').TIMEOUT_MS === 38000 && M('llm.js').TIMEOUT_MS <= M('llm.js').BUDGET_MS, '线上超时常量 38 秒、不超总预算（问197-7；' + M('llm.js').TIMEOUT_MS + ' ms）；本演练缩短只走 _setTimeoutMs');
});

T('C6', '⑥rules_only：任务说明与追问完全不调模型', async () => {
  F.fresh(); const m = model(GOOD); M('llm.js')._setModel(m.fn);
  const e = await M('explain.js').explain(actorOf('boss'), AN(), { cfg: { executionMode: 'rules_only' } });
  ck(e.source === 'template' && e.reason === 'RULES_ONLY' && m.n === 0, '任务说明 rules_only：模板，0 调用');
  const s = await seed(undefined, 'rules_only'); const m2 = model(GOOD); M('llm.js')._setModel(m2.fn);
  const a = await askOne(s, s.dk);
  ck(a.ok === false && a.data.reason === 'RULES_ONLY' && m2.n === 0, '追问 rules_only：回不可用，0 调用');
});

T('C7', '⑦cloud.ai 不存在：回 NOT_CONFIGURED 不抛；存在时按 provider／model 调 generateText，送出的文字先打码', async () => {
  F.fresh(); const sdk = F.sdk; const had = Object.prototype.hasOwnProperty.call(sdk, 'ai'), old = sdk.ai;
  const savedEnv = { p: process.env.AI_PROVIDER, m: process.env.AI_MODEL };
  try {
    delete sdk.ai; M('llm.js')._setModel(null);
    const { r, out } = await quiet(() => M('llm.js').call({ system: 's', user: 'u', maxTokens: 50 }));
    ck(r.code === 'NOT_CONFIGURED' && out.length === 0, 'cloud.ai 不存在 → { code: NOT_CONFIGURED }，不抛、不写日志');
    const e = await M('explain.js').explain(actorOf('boss'), AN(), { cfg: cfgOn() });
    ck(e.source === 'template' && e.reason === 'NOT_CONFIGURED', '任务说明降级模板（NOT_CONFIGURED）');
    sdk.ai = () => { throw new Error('no ai'); };
    ck((await M('llm.js').call({ system: 's', user: 'u' })).code === 'NOT_CONFIGURED', 'cloud.ai() 本身抛错 → NOT_CONFIGURED');
    const seen = [];
    sdk.ai = () => ({ createModel: p => { seen.push(['provider', p]); return { generateText: async input => { seen.push(['input', input]); return { text: 'ok文字', usage: { total_tokens: 42 } }; } }; } });
    delete process.env.AI_PROVIDER; delete process.env.AI_MODEL;
    let r2 = await M('llm.js').call({ system: '系统', user: '客户电话 13812345678 问价', maxTokens: 77 });
    const inp = seen.find(x => x[0] === 'input')[1];
    ck(r2.text === 'ok文字' && r2.usage.total_tokens === 42 && seen[0][1] === 'cloudbase' && inp.model === 'hy3' && Object.keys(inp).sort().join() === 'messages,model,temperature', '真通道：createModel(cloudbase)、generateText 入参只有 model、messages、temperature 三个键（maxTokens:77 照收不下传），回 text 与 usage');
    ck(/138\*\*\*\*5678/.test(inp.messages[1].content) && inp.messages[1].content.indexOf('13812345678') < 0, '号码送进模型前已打码');
    process.env.AI_PROVIDER = 'p-x'; process.env.AI_MODEL = 'm-x';
    seen.length = 0; await M('llm.js').call({ system: 's', user: 'u' });
    ck(seen[0][1] === 'p-x' && seen[1][1].model === 'm-x', 'AI_PROVIDER／AI_MODEL 环境变量可换通道与模型');
    sdk.ai = () => ({ createModel: () => ({ generateText: async () => ({ text: 'x' }) }) });
    r2 = await M('llm.js').call({ system: 's', user: 'u' });
    ck(r2.text === 'x' && r2.usage === null, '模型没回用量：usage 如实回 null（调用方按预留上限计）');
  } finally {
    if (had) sdk.ai = old; else delete sdk.ai;
    if (savedEnv.p === undefined) delete process.env.AI_PROVIDER; else process.env.AI_PROVIDER = savedEnv.p;
    if (savedEnv.m === undefined) delete process.env.AI_MODEL; else process.env.AI_MODEL = savedEnv.m;
  }
});

T('C8', '⑧源码：aitrade/llm.js 不再读旧端点与密钥环境变量、不再自己发 https、不写日志', async () => {
  const src = fs.readFileSync(path.join(F.FN_DIR, 'llm.js'), 'utf8');
  const code = src.split('\n').filter(l => !/^\s*\/\//.test(l)).join('\n');
  ck(!/AI_TRADE_LLM_URL|AI_TRADE_LLM_KEY/.test(src), '全文不出现 AI_TRADE_LLM_URL / AI_TRADE_LLM_KEY');
  ck(!/require\(['"]https?['"]\)/.test(code) && !/authorization|Bearer/i.test(code), '不再 require https、不带 Authorization');
  ck(!/console\./.test(code), '代码里没有 console 调用');
  ck(/createModel\(/.test(code) && /generateText\(/.test(code) && /process\.env\.AI_PROVIDER/.test(code) && /process\.env\.AI_MODEL/.test(code), '走 createModel／generateText，provider／model 读 AI_PROVIDER／AI_MODEL');
  const other = ['ask.js', 'explain.js', 'index.js', 'tick.js'].filter(f => /AI_TRADE_LLM/.test(fs.readFileSync(path.join(F.FN_DIR, f), 'utf8')));
  ck(other.length === 0, '其它文件也不读旧环境变量');
});

(async () => {
  for (const c of cases) {
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn(); } catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  }
  console.log('\nd1781：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  process.exit(bad ? 1 : 0);
})();
