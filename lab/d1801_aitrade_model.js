// d1801 · aitrade 模型侧：⑤失败结算（explain/ask：没调到模型退整笔、调了失败按实际记）⑥aitrade/llm 总预算＋网络失败重试一次
//        ⑩输出被拒 30 分钟负缓存 ⑪英文越权词按词边界（中文不动）。REVERT=1 载入 07c8783c 旧版，必须有红。
'use strict';
const path = require('path');
const F = require('./aitrade/fixtures');
const { req, mk } = require('./d1800_base');
const { ok, done } = mk();
const R = n => req('cloudfunctions/aitrade/' + n);
const M = n => require(path.join(F.FN_DIR, n));
const actorOf = (role, over) => Object.assign({ userId: 'U-x', role: role, scopeKey: 'role:' + role, orgUnit: '物资贸易总部', companyKey: role === 'guest' ? 'co-g1' : null }, over || {});
const AN = () => ({ type: 'OLD_STOCK_SALE', scopeKey: 'role:boss', version: 1, priorityClass: 'ordinary',
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, daysSinceOutbound: 20, ageLabel: '账面成本层库龄', currentFenPerTon: 380000, lowLineFenPerTon: 370000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, costFen: 7000000, grossFen: 600000, fundingFen: 9000, contributionFen: 591000, missing: [] }] });
const cfgOn = () => ({ executionMode: 'model_assist', budget: { dailyCalls: 9, dailyTokens: 90000, perRole: { boss: 9, sales: 9 } } });
const bud = () => (F.S.ai_trade_runs || []).find(x => /^BUDGET_/.test(x._id));
const mkLlm = fn => { const l = { n: 0, call: async r => { l.n++; return fn(r, l.n); } }; return l; };
(async () => {
  // ⑤ explain
  F.fresh(); let E = R('explain.js'), l = mkLlm(() => ({ code: 'NOT_CONFIGURED' }));
  let r = await E.explain(actorOf('boss'), AN(), { cfg: cfgOn(), llm: l });
  let b = bud();
  ok(r.source === 'template' && b && b.calls === 0 && b.tokens === 0 && !(b.byRole && b.byRole.boss), '5 explain：没调到模型（NOT_CONFIGURED）整笔退回（calls=' + (b && b.calls) + ' tokens=' + (b && b.tokens) + '）');
  F.fresh(); E = R('explain.js'); l = mkLlm(() => ({ code: 'LLM_FAILED', usage: { total_tokens: 200 } }));
  r = await E.explain(actorOf('boss'), AN(), { cfg: cfgOn(), llm: l }); b = bud();
  ok(r.source === 'template' && b.calls === 1 && b.tokens === 200, '5 explain：调了失败按实际用量记 200（实得 ' + b.tokens + '）');
  // ⑩ 负缓存
  F.fresh(); E = R('explain.js'); const t0 = Date.now(); F.setClock(t0);
  l = mkLlm(() => ({ text: '这不是JSON', usage: { total_tokens: 100 } }));
  await E.explain(actorOf('boss'), AN(), { cfg: cfgOn(), llm: l });
  F.setClock(t0 + 5 * 60000);
  r = await E.explain(actorOf('boss'), AN(), { cfg: cfgOn(), llm: l });
  ok(l.n === 1 && r.reason === 'MODEL_OUTPUT_REJECTED', '10 被拒后 5 分钟内同输入不再调模型（调用 ' + l.n + ' 次）');
  F.setClock(t0 + 31 * 60000);
  await E.explain(actorOf('boss'), AN(), { cfg: cfgOn(), llm: l });
  ok(l.n === 2, '10 过 30 分钟再调一次（调用 ' + l.n + ' 次）');
  F.realClock();
  // ⑪ 英文词边界
  const word = async (txt, role) => { F.fresh(); const x = await R('explain.js').explain(actorOf(role || 'sales'), AN(), { cfg: cfgOn(), llm: mkLlm(() => ({ text: JSON.stringify({ summary: txt, points: [] }), usage: { total_tokens: 50 } })) }); return x; };
  let x = await word('库存 {f1} 可售 costume 展示');
  ok(x.source === 'model', '11 costume 不含独立词 cost → 放行（' + x.source + '/' + x.reason + '）');
  x = await word('库存 {f1} 可售 cost 偏高');
  ok(x.source === 'template' && x.reason === 'MODEL_OUTPUT_REJECTED', '11 独立词 cost 仍拦');
  x = await word('库存 {f1} 可售 Gross-Profit 偏高');
  ok(x.source === 'template', '11 带连字符的 Gross-Profit 仍拦');
  x = await word('库存 {f1} 可售，成本偏高');
  ok(x.source === 'template' && x.reason === 'MODEL_OUTPUT_REJECTED', '11 中文「成本」仍按子串拦（不变）');
  // ⑤ ask
  const KEY = 'lab-only-sign-key-0123456789abcdef';
  const cand = () => ({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
    facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] }, scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
    needs: [{ taskKind: 'decide', role: 'boss' }] });
  const askFail = async res => {
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
    const c0 = F.S.ai_trade_config[0]; c0.executionMode = 'model_assist';
    c0.budget = Object.assign({}, c0.budget, { ask: { dailyCalls: 5, dailyTokens: 20000, perUser: 5, perRole: { boss: 5, unit: 5, sales: 5, purchase: 5, keeper: 5, guest: 5, admin: 5 } } });
    await M('store.js').upsertCase(cand(), { cfg: c0, users: F.S.users });
    const dk = F.S.ai_trade_tasks.find(t => t.taskKind === 'decide' && t.userId);
    const a = (await M('auth.js').resolveActor('oT-' + dk.userId.replace('U-', ''))).actor;
    const rr = await R('ask.js').ask(a, { cfg: c0 }, { question: '这个量多不多？', version: 1, taskId: dk._id }, { llm: mkLlm(() => res) });
    return { rr, d: (F.S.ai_trade_runs || []).find(y => /^ASK_/.test(y._id)) };
  };
  let q = await askFail({ code: 'NOT_CONFIGURED' });
  ok(q.rr.ok === false && q.d && q.d.calls === 0 && q.d.tokens === 0, '5 ask：没调到模型整笔退回（calls=' + (q.d && q.d.calls) + ' tokens=' + (q.d && q.d.tokens) + '）');
  q = await askFail({ code: 'LLM_FAILED', usage: { total_tokens: 200 } });
  ok(q.d && q.d.calls === 1 && q.d.tokens === 200, '5 ask：调了失败按实际 200 记（实得 ' + (q.d && q.d.tokens) + '）');
  // ⑥ aitrade/llm
  const LL = R('llm.js');
  let n = 0; LL._setModel(async () => { n++; if (n === 1) throw new Error('ECONNRESET'); return { text: 'ok', usage: { total_tokens: 7 } }; });
  let c = await LL.call({ system: 's', user: 'u' });
  ok(c.text === 'ok' && n === 2, '6 网络失败预算内重试一次成功（调用 ' + n + ' 次）');
  n = 0; LL._setModel(async () => { n++; throw new Error('ECONNRESET'); });
  c = await LL.call({ system: 's', user: 'u' });
  ok(c.code === 'LLM_FAILED' && n === 2, '6 重试仍失败只试两次（' + n + '）');
  if (LL._setBudgetMs) LL._setBudgetMs(100); LL._setTimeoutMs && LL._setTimeoutMs(38000);
  n = 0; LL._setModel(() => { n++; return new Promise(() => {}); });
  F.realClock(); const ts = Number(process.hrtime.bigint() / 1000000n); c = await LL.call({ system: 's', user: 'u' }); const el = Number(process.hrtime.bigint() / 1000000n) - ts;
  ok(c.code === 'LLM_TIMEOUT' && el >= 80 && el < 1000 && n === 1, '6 挂起模型按总预算（100ms 缩影）到点失败且超时不重试（' + el + 'ms，' + c.code + '）');
  done('d1801');
})().catch(e => { console.log('  ❌ 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
