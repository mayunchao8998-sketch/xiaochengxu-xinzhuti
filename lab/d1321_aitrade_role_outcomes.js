// d1321 · Codex 0003 第二节第 12 项（P044/P049）：AI 贸易四岗位入口按服务端 allowedActions 接齐，业务经理「其他」改统一原因面板。
// 查：①服务端 tradeDetail 给的 tradeFeedback 令牌带上本岗本任务能选的结果（outcomes＝writes.js ENUM／VKIND 同一份，不另抄）；
//     ②物采「需要说明」、库管「资料待补」、客户「不再需要」、运维「未解决」：服务端给了这个结果才画按钮，点了按后端结果名提交，端到端写入成功；
//       服务端没给（旧回包没有 outcomes、领导安排的核实子任务没有资料待补）就不画——前端不造权限、不做假按钮；
//     ③业务经理「暂无需求／其他」只选原因、不出数量字段；「其他」是一层原因面板（选一项→坞「反馈需求」提交），不再分段套分段。
// 跑法：node lab/d1321_aitrade_role_outcomes.js
'use strict';
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const F = require('./aitrade/fixtures');
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef';
const W = M('writes.js');
const cand = () => ({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1',
  ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
  scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
  needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }, { taskKind: 'quote', role: 'purchase', userId: 'U-P1' }, { taskKind: 'verify', role: 'keeper', userId: 'U-K1' }, { taskKind: 'diagnose', role: 'admin' }] });
const gcand = () => ({ type: 'CUSTOMER_PLAN_HELP', priorityClass: 'important', scopeKey: 'co:co-g1', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
  facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 1000, companyDemandMilli: 2000, publicAvailableMilli: 3000 } }, scenarios: [], needs: [{ taskKind: 'verify', role: 'guest', userId: 'U-G1a' }] });
async function seed(c) { F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; await M('store.js').upsertCase(c, { cfg: F.S.ai_trade_config[0], users: F.S.users }); return F.S.ai_trade_tasks; }
const det = (who, taskId) => { F.as('oT-' + who); return F.call({ action: 'tradeDetail', taskId: taskId }); };
const fbTok = r => ((r && r.data && r.data.allowedActions) || []).filter(a => a.action === 'tradeFeedback')[0];

(async () => {
  console.log('【d1321】AI 贸易四岗位入口与业务经理「其他」（Codex 0003 第 12 项）');
  console.log('\n① 服务端：反馈令牌带本岗能选的结果');
  const NEW = { P1: ['purchase', 'quote', 'need_clarification'], K1: ['keeper', 'verify', 'materials_pending'], G1a: ['guest', 'verify', 'no_need'], A1: ['admin', 'diagnose', 'unresolved'] };
  for (const who of ['S1', 'P1', 'K1', 'G1a', 'A1']) {
    const ks = who === 'G1a' ? await seed(gcand()) : await seed(cand());
    const role = { S1: 'sales', P1: 'purchase', K1: 'keeper', G1a: 'guest', A1: 'admin' }[who];
    const t = ks.find(x => x.role === role && x.userId);
    if (!t) { ok(false, who + '：种子里有任务'); continue; }
    const r = await det(who, t._id), tk = fbTok(r);
    ok(!!tk && Array.isArray(tk.outcomes) && tk.outcomes.join() === Object.keys(W.ENUM[role]).join(), who + '（' + role + '）：outcomes＝writes.ENUM.' + role + '：' + (tk && tk.outcomes ? tk.outcomes.join('/') : '没有'));
    if (NEW[who]) {
      const out = NEW[who][2];
      F.as('oT-' + who);
      const w = tk ? await F.call({ action: 'tradeFeedback', taskId: t._id, version: r.data.version, expectedRev: r.data.rev, outcome: out, details: {}, actionToken: tk.actionToken, bizKey: tk.bizKey, reqId: 'd1321-' + who + '-0001' }) : null;
      ok(w && w.ok === true && t.state === 'done' && t.result && t.result.outcome === out, who + '：用这个令牌提交 ' + out + ' 写入成功（' + (w && (w.code || 'ok')) + '）');
    }
  }
  { // 领导安排的核实子任务：结果表是 VKIND，没有资料待补
    const ks = await seed(cand()); const t = ks.find(x => x.role === 'keeper' && x.userId); t.verifyKind = 'stock_fact';
    const tk = fbTok(await det('K1', t._id));
    ok(!!tk && tk.outcomes && tk.outcomes.join() === Object.keys(W.VKIND.stock_fact).join() && tk.outcomes.indexOf('materials_pending') < 0, '库管核实子任务：outcomes＝VKIND.stock_fact（' + (tk && tk.outcomes ? tk.outcomes.join('/') : '没有') + '），不含资料待补');
  }
  { const ks = await seed(cand()); const t = ks.find(x => x.taskKind === 'decide' && x.userId); const r = await det(t.userId.replace('U-', ''), t._id);
    ok(r.ok && !fbTok(r) && (r.data.allowedActions || []).every(a => a.outcomes === undefined), '领导决定任务：没有反馈令牌，也不挂 outcomes'); }

  console.log('\n② 页面：四个按钮只按服务端给的结果画');
  let page = null, writes = [], script = [];
  const reg = (rel, exp) => { const p = require.resolve(path.join(MP, rel)); require.cache[p] = { id: p, filename: p, loaded: true, exports: exp }; };
  reg('utils/aiTrade.js', { read: () => Promise.resolve(script.shift()), epochOf: () => 0, write: (a, d, h) => { writes.push([a, d, h]); return Promise.resolve({ ok: true }); }, status: () => Promise.resolve({ ok: true }), reqOf: () => 'rid1' });
  reg('utils/aiTradeNav.js', { toList() {}, toSettings() {}, toAsk() {} });
  reg('utils/aiTradeUnk.js', { sync() {}, has: () => false, clear() {}, mark() {}, get: () => null });
  reg('utils/api.js', { unkAlertText: () => '', modal() {} });
  reg('utils/go.js', { go() {} });
  global.wx = { getDeviceInfo: () => ({ benchmarkLevel: 50 }), showActionSheet() {}, showModal() {}, showToast() {}, pageScrollTo() {} };
  global.Page = def => { page = Object.assign({}, def, { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.keys(o).forEach(k => { if (k.indexOf('.') > 0) { const [a, b] = k.split('.'); this.data[a] = Object.assign({}, this.data[a], { [b]: o[k] }); } else this.data[k] = o[k]; }); } }); };
  require(path.join(MP, 'pages/aitrade/detail.js'));
  const tick = () => new Promise(r => setImmediate(r));
  const R = (k, label, display, x) => Object.assign({ k, label, display }, x || {});
  const RV = {
    sales: { cust: [R('own', '客户归属', '你')], rows: [R('customer', '客户', '甲'), R('spec', '规格', 'X'), R('qty', '吨数', '40 吨', { edit: true }), R('day', '需要日期', '10-20', { edit: true }), R('price', '意向价（非报价）', '—')], pre: { qty: '40', day: '2026-10-20' }, plan: null },
    purchase: { limits: [R('q', '数量上限', '40 吨')], origin: null },
    keeper: { rows: [R('spec', '规格', 'X'), R('ref', '原单', '—')] },
    guest: { order: [R('st', '订单状态', '—')], progress: [] },
    admin: { diag: [R('run', 'runid', 'RUN_scan')] }
  };
  const kindOf = r => r === 'purchase' ? 'quote' : r === 'admin' ? 'diagnose' : 'verify';
  const det2 = (role, outs, o) => ({ ok: true, data: Object.assign({ taskId: 't1', caseId: 'c1', taskKind: kindOf(role), version: 2, rev: 3, caseRev: 4, stale: false, finished: false, signError: null, role: role, title: 'x', headline: 'x', evidence: [], sources: [], missing: [], scenarios: [], decision: null, roleView: RV[role],
    form: role === 'sales' ? { specKey: 'HRB400E|16|12' } : null, allowedActions: [Object.assign({ action: 'tradeFeedback', actionToken: 'tk', bizKey: 'bk' }, outs ? { outcomes: outs } : {})] }, o || {}) });
  const load = async (role, outs, o) => { page.onLoad({ taskId: 't1' }); page._alive = true; script = [det2(role, outs, o)]; writes = []; await page.reload(); };
  const btns = () => ((page.data.rb && page.data.rb.btns) || []).map(b => b.t);
  const CASES = [['purchase', '需要说明', 'need_clarification'], ['keeper', '资料待补', 'materials_pending'], ['guest', '不再需要', 'no_need'], ['admin', '未解决', 'unresolved']];
  for (const [role, label, out] of CASES) {
    await load(role, Object.keys(W.ENUM[role]));
    const b = ((page.data.rb && page.data.rb.btns) || []).filter(x => x.t === label)[0];
    ok(!!b, role + '：服务端给了 ' + out + ' → 画「' + label + '」（' + btns().join('/') + '）');
    if (b) { page.rowBtn({ currentTarget: { dataset: { a: b.a } } }); await tick(); }
    const w = writes.filter(x => x[0] === 'tradeFeedback')[0];
    ok(!!w && w[1].outcome === out && JSON.stringify(w[1].details) === '{}' && w[1].actionToken === 'tk', role + '：点了按 ' + out + ' 提交、带服务端令牌');
    await load(role, null);
    ok(btns().indexOf(label) < 0, role + '：回包没有 outcomes → 不画「' + label + '」');
    await load(role, Object.keys(W.ENUM[role]).filter(x => x !== out));
    ok(btns().indexOf(label) < 0, role + '：outcomes 里没有 ' + out + ' → 不画');
  }
  await load('keeper', Object.keys(W.VKIND.stock_fact), { verifyReq: { kind: 'stock_fact', round: 1, note: '核一下', reason: null } });
  ok(btns().indexOf('资料待补') < 0 && btns().indexOf('无法核实') >= 0, '库管核实子任务：服务端结果表没有资料待补，不画；无法核实照旧');
  await load('purchase', Object.keys(W.ENUM.purchase), { stale: true }); page.rowBtn({ currentTarget: { dataset: { a: 'clarify' } } }); await tick();
  ok(writes.length === 0, '版本过期（canFb 假）：点了也不提交');

  console.log('\n③ 业务经理「暂无需求／其他」：只选原因、不出数量字段；「其他」一层原因面板');
  const X = fs.readFileSync(path.join(MP, 'pages/aitrade/detail.wxml'), 'utf8');
  ok(!/class="seg sub"/.test(X), '没有第二层分段（seg sub）');
  ok(/wx:if="\{\{rb\.rows && !rb\.unit && \(!rb\.seg \|\| seg === 'need'\)\}\}"/.test(X), '需求行（吨数／需要日期等）只在「有需求」出');
  ok(/<view class="tiers rsn" wx:if="\{\{rb\.seg && seg === 'other'\}\}"><view class="tier \{\{sub === item\.k \? 'on' : ''\}\}" wx:for="\{\{others\}\}" wx:key="k" data-k="\{\{item\.k\}\}" bindtap="subTap"><text class="tl">\{\{item\.t\}\}<\/text><\/view><\/view>/.test(X), '「其他」出一层原因面板（和暂缓、安排核实同一种选项块）');
  await load('sales', Object.keys(W.ENUM.sales));
  ok((page.data.others || []).map(x => x.k).join() === 'price_mismatch,delivery_mismatch,unreachable', '原因三项，都在服务端结果表里：' + (page.data.others || []).map(x => x.t).join('/'));
  await load('sales', ['demand_confirmed', 'no_demand', 'unreachable']);
  ok((page.data.others || []).map(x => x.k).join() === 'unreachable', '服务端只给了联系不上：原因面板只出这一项');
  await load('sales', Object.keys(W.ENUM.sales)); page.segTap({ currentTarget: { dataset: { k: 'other' } } }); page.subTap({ currentTarget: { dataset: { k: 'delivery_mismatch' } } });
  page.dockTap({ currentTarget: { dataset: { t: '反馈需求' } } }); await tick();
  ok(writes[0] && writes[0][1].outcome === 'delivery_mismatch', '其他 → 选交期对不上 → 反馈需求：delivery_mismatch');
  console.log(bad ? '\n❌ d1321 有 ' + bad + ' 项不过' : '\n✅ d1321 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 抛错 ' + (e && e.stack)); console.log('\n❌ d1321 抛错'); process.exit(1); });
