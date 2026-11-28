// d2090 · 2026-10-16 AI 检查修复第三路（aitrade 云函数）：
//   A01 H09  watch.defaultStock 读平铺的 f.stock（原读 f.facts.stock，恒空，J05 永远发不出）
//   A02      watch 日上限把站外 outbox 里 accepted 等真实状态也算进去（原只数 sent）
//   A03      watch 扫描翻页读完全部规则文档（原只读前 100 个）
//   A04      remind_scan.todayCounts 只读今天、翻页读完（原不带日期只取前 1000）
//   A05      业务经理 G18 不带寄存货计划（stockOwner 非空）
//   A06      feedback.decide 不批准缺数据的方案
//   A07      站外提醒发之前复核收件人：已移出／退休／登出的不发
//   A07b     同上：退休、退出登录、换岗三种各一遍（并入审核补）
//   A10      反馈带 customerRef：寄存货计划超过 100 张时翻页找自营计划（并入审核补）
//   A08      敏感词：入货价、价差；客户催单话术补同义，但「价格上涨的品种另行通知」仍放行
//   A09      G17 的 lastOutDay 按规格键存（订单里写法不同也认同一规格）
// 每项带撤修反证：把改的那句换回旧写法，子进程只跑该项，须变红。
// 用法：node lab/d2090_aitrade_review_fixes.js            （全跑＋反证）
//       node lab/d2090_aitrade_review_fixes.js --only A01  （子进程用）
'use strict';
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const HERE = __dirname, ROOT = path.join(HERE, '..');
const F = require('./aitrade/fixtures');
// 内联订单／价目构造（不引 g56_fixture，它依赖 api 云函数，反证子进程里没有）
const G = {
  P20: 'Φ20×12000',
  IN: (id, date, spec, w, price) => ({ _id: id, code: id, mode: 'in', date, voided: false, totalWeight: w, items: [{ spec, weight: w, settled: true, costPrice: price, costAmount: w * price }] }),
  OUT: (id, date, spec, w, amt) => ({ _id: id, code: id, mode: 'out', date, voided: false, payStatus: 'paid', totalWeight: w, items: [{ spec, weight: w, saleAmount: amt }] }),
  PR: (dia, guide) => ({ diameter: dia, category: '螺纹钢', date: '2026-10-09', mill: guide + 103, spread: 103 })
};
const M = n => require(path.join(F.FN_DIR, n));
const KEY = 'lab-only-sign-key-0123456789abcdef', MIN = 60000;
const NOON = Date.parse('2026-10-12T04:00:00Z');   // 北京 12:00，不在免打扰内
const cases = [];
const T = (id, name, fn, mut) => cases.push({ id: id, name: name, fn: fn, mut: mut });
const WATCH = 'cloudfunctions/aitrade/watch.js', RS = 'cloudfunctions/aitrade/remind_scan.js', NT = 'cloudfunctions/aitrade/notify.js';
const addWatch = (uid, state) => F.S.ai_trade_config.push({ _id: 'WATCH_' + uid, docKind: 'watch', userId: uid, rev: 1, rules: [{ specKey: 'K1', name: 'K1规格', belowTon: 10 }], state: state || { K1: { below: false, seq: 0 } } });
const stubStock = tons => { const src = M('source.js'); src.readFacts = async () => ({ complete: true, stock: [{ specKey: 'K1', displaySpec: 'K1规格', availableMilli: tons * 1000 }] }); };
const cfg = () => F.S.ai_trade_config.find(c => c._id === 'CONFIG');

T('A01', 'H09：watch 默认库存读平铺的 stock，低于线时真发出站内通知', async ck => {
  F.fresh(); F.tradeOn(); stubStock(5); addWatch('U-B0');
  const r = await M('watch.js').scan(cfg(), { now: NOON });
  ck(!r.skipped && r.fired === 1, '默认取库存（不注入替身）：触发 1 条（' + JSON.stringify(r) + '）');
  ck((F.S.ai_trade_watchnotes || []).length === 1, '站内通知落库 1 条');
}, [WATCH, 'Array.isArray(f.stock)) return null;', 'Array.isArray(f.facts && f.facts.stock)) return null;']);

T('A02', 'watch 日上限：今天站外已 accepted 的条数也占名额', async ck => {
  F.fresh(); F.tradeOn(); stubStock(5); addWatch('U-B0');
  const cap = M('notify.js').capOf(cfg()), day = require(path.join(F.FN_DIR, 'runtime/bjday.js')).bjDay(NOON);
  for (let i = 0; i < cap; i++) F.S.ai_trade_outbox = (F.S.ai_trade_outbox || []).concat([{ _id: 'OB' + i, userId: 'U-B0', kind: 'notify', state: 'accepted', sentDay: day, createdAt: new Date(NOON - 3600e3).toISOString() }]);
  const r = await M('watch.js').scan(cfg(), { now: NOON });
  ck(r.fired === 0 && r.blocked === 1, '今天已有 ' + cap + ' 条 accepted：本条被日上限挡住（' + JSON.stringify(r) + '）');
}, [WATCH, 'used = todayN + sent;', 'used = todayN;']);

T('A03', 'watch 扫描：130 个人有规则全部扫到，不止前 100', async ck => {
  F.fresh(); F.tradeOn(); stubStock(5);
  const base = F.S.users.find(u => u._id === 'U-B0');
  for (let i = 0; i < 130; i++) { const id = 'U-W' + String(i).padStart(3, '0'); F.S.users.push(Object.assign({}, base, { _id: id, _openid: 'oT-' + id })); addWatch(id); }
  const r = await M('watch.js').scan(cfg(), { now: NOON });
  ck(r.users === 130 && r.fired === 130, '130 人全触发（' + JSON.stringify(r) + '）');
}, [WATCH, "{ docKind: 'watch' }, 50)", "{ docKind: 'watch' }, 1)"]);

T('A04', 'todayCounts：只读今天并翻页读完（1100 条往日行不挤掉今天的 250 条）', async ck => {
  F.fresh(); F.tradeOn();
  const old = [], now = [];
  for (let i = 0; i < 1100; i++) old.push({ _id: 'OLD' + String(i).padStart(5, '0'), remind: true, userId: 'U-OLD', remindKey: 'k' + i, remindContent: 'c' + i, createdAt: new Date(NOON - 3 * 86400e3).toISOString() });
  for (let i = 0; i < 250; i++) now.push({ _id: 'TD' + String(i).padStart(5, '0'), remind: true, userId: 'U-X' + (i % 5), remindKey: 'k' + i, remindContent: 'c' + i, createdAt: new Date(NOON).toISOString() });
  F.S.ai_trade_outbox = old.concat(now);
  let r = null, err = null; try { r = await M('remind_scan.js').todayCounts(M('store.js'), NOON); } catch (e) { err = e; }
  ck(!err && r && Object.keys(r.by).sort().join() === 'U-X0,U-X1,U-X2,U-X3,U-X4' && Object.keys(r.by['U-X4']).length === 50, '今天 5 人各 50 条全读到，往日行不计（' + (err ? err.message : r && Object.keys(r.by).join()) + '）');
}, [RS, 'gte(store.dayStartIso(day)) }, 50)', 'gte(store.dayStartIso(day)) }, 1)']);

T('A05', '业务经理 G18 不带寄存货计划（stockOwner）', async ck => {
  F.fresh(); F.tradeOn();
  const S1 = F.S.users.find(u => u._id === 'U-S1');
  const mk = (id, extra) => Object.assign({ _id: id, schemeCode: 'FA-' + id, status: 'pending', salesOpenid: S1._openid, rows: [{ spec: G.P20, weight: 30, quotePrice: 900 }] }, extra || {});
  const prices = [G.PR(20, 910)], at = Date.parse('2026-10-12T01:00:00Z');
  const plan = ps => M('remind_scan.js').plan({ orders: [], plans: ps, prices: prices, users: [S1] }, at).filter(x => x.userId === S1._id && x.id === 'G18').length;
  ck(plan([mk('P1')]) === 1, '正例：自营计划出 1 条 G18');
  ck(plan([mk('P2', { stockOwner: '某内部单位' })]) === 0, '寄存货计划：不出 G18');
}, [RS, '.filter(p => !(p && p.stockOwner))', '.filter(p => true)']);

T('A06', 'feedback.decide：缺数据的方案不能批准，拒绝仍可', async ck => {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY; F.tradeOn({ responsibility: { companyDeciders: ['U-B0'] } });
  const cand = { type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
    facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: [] },
    scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000, missing: ['quote'] }],
    needs: [{ taskKind: 'decide', role: 'boss' }] };
  await M('store.js').upsertCase(cand, { cfg: cfg(), users: F.S.users });
  const act = (await M('auth.js').resolveActor('oT-B0')).actor;
  const go = async (decision, rid) => {
    const t = F.S.ai_trade_tasks.find(x => !x.docKind && x.taskKind === 'decide' && x.userId === 'U-B0'), cs = F.S.ai_trade_cases[0];
    const tk = M('token.js').issue(act, { action: 'tradeDecide', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation || 0 });
    F.as('oT-B0');
    return F.call({ action: 'tradeDecide', taskId: t._id, decision: decision, scenarioId: 'sell_now', version: cs.currentVersion, reason: '测试', reqId: rid, bizKey: tk.bizKey, expectedRev: t.rev, expectedCaseRev: cs.rev, actionToken: tk.actionToken });
  };
  const a = await go('approve', 'd2090-a06-1');
  ck(a.ok === false && a.code === 'SCENARIO_INCOMPLETE', '批准缺数据方案：被拒 SCENARIO_INCOMPLETE（' + a.code + '）');
  ck(F.S.ai_trade_cases[0].state === 'open', '案例仍待决定');
  const r = await go('reject', 'd2090-a06-2');
  ck(r.ok === true, '拒绝同一方案仍可（' + (r.code || 'ok') + '）');
}, ['cloudfunctions/aitrade/feedback.js', "if (Array.isArray(sc.missing) && sc.missing.length) throw", "if (false) throw"]);

T('A07', '站外提醒发之前复核收件人：入队后被移出的人不再发', async ck => {
  const APPID = 'wxLAB0000000000', TM = id => ({ id: id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  process.env.NOTICE_APPID = APPID; process.env.AI_TRADE_SIGN_KEY = KEY;
  F.fresh(); F.tradeOn({ notify: { externalEnabled: true, appid: APPID, templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0'], environment: 'test' }, quietHoursBJ: null });
  F.S.orders = [G.IN('L2', '2026-10-05', G.P20, 60, 1000), G.OUT('O1', '2026-09-01', G.P20, 5, 4500)]; F.S.prices = [G.PR(20, 910)]; F.S.plans = [];
  F.S.ai_trade_config = F.S.ai_trade_config.concat([{ _id: M('notify.js').prefId('U-B0'), userId: 'U-B0', rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }]);
  F.setClock(NOON);
  const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
  const opt = k => ({ owner: 'w1', appid: APPID, send: send, detailPage: 'pages/lab/detail', force: true, kinds: k });
  await M('tick.js').run(opt(['remind']));
  const rows = () => (F.S.ai_trade_outbox || []).filter(o => o.remind === true && o.userId === 'U-B0');
  ck(rows().length > 0, '前提：给公司领导入队了 ' + rows().length + ' 条提醒');
  F.S.users.find(u => u._id === 'U-B0').status = 'removed';
  await M('tick.js').run(opt(['send']));
  ck(sent.length === 0 && rows().every(o => o.state === 'cancelled' && o.reason === 'RECIPIENT_INVALID'), '被移出的人：实发 0，全部取消 RECIPIENT_INVALID（实发 ' + sent.length + '，状态 ' + [...new Set(rows().map(o => o.state))].join() + '）');
}, [NT, "|| !recipients.valid(u, d.role, 'remind', await gate.newGateOn(store.biz))", "|| u.status === 'retired'"]);

T('A07b', '站外提醒发之前复核收件人：入队后退休、退出登录、换岗的人同样不再发', async ck => {
  const APPID = 'wxLAB0000000000', TM = id => ({ id: id, verified: true, purpose: 'trade', fields: { title: 'thing1', time: 'time2' } });
  for (const [label, change] of [['退休', u => { u.status = 'retired'; }], ['退出登录', u => { u.loggedOut = true; }], ['换岗到业务经理', u => { u.role = 'sales'; }]]) {
    process.env.NOTICE_APPID = APPID; process.env.AI_TRADE_SIGN_KEY = KEY;
    F.fresh(); F.tradeOn({ notify: { externalEnabled: true, appid: APPID, templates: { important: TM('TM-lab-imp'), ordinary: TM('TM-lab-ord') }, allowUserIds: ['U-B0'], environment: 'test' }, quietHoursBJ: null });
    F.S.orders = [G.IN('L2', '2026-10-05', G.P20, 60, 1000), G.OUT('O1', '2026-09-01', G.P20, 5, 4500)]; F.S.prices = [G.PR(20, 910)]; F.S.plans = [];
    F.S.ai_trade_config = F.S.ai_trade_config.concat([{ _id: M('notify.js').prefId('U-B0'), userId: 'U-B0', rev: 1, mutedTypes: [], reviewAt: null, externalOptIn: true }]);
    F.setClock(NOON);
    const sent = [], send = async m => { sent.push(m); return { errCode: 0 }; };
    const opt = k => ({ owner: 'w1', appid: APPID, send: send, detailPage: 'pages/lab/detail', force: true, kinds: k });
    await M('tick.js').run(opt(['remind']));
    const rows = () => (F.S.ai_trade_outbox || []).filter(o => o.remind === true && o.userId === 'U-B0');
    ck(rows().length > 0, label + '：前提入队 ' + rows().length + ' 条');
    change(F.S.users.find(u => u._id === 'U-B0'));
    await M('tick.js').run(opt(['send']));
    ck(sent.length === 0 && rows().every(o => o.state === 'cancelled' && o.reason === 'RECIPIENT_INVALID'), label + '：实发 0，全部取消 RECIPIENT_INVALID（实发 ' + sent.length + '，状态 ' + [...new Set(rows().map(o => o.state))].join() + '）');
  }
}, [NT, "|| !recipients.valid(u, d.role, 'remind', await gate.newGateOn(store.biz))", "|| u.status === 'removed'"]);

T('A10', '反馈带 customerRef：本人名下前 150 张都是寄存货计划、第 151 张是自营计划，仍认作本人客户', async ck => {
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = KEY;
  const cand = { type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
    facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: '账面成本层库龄', currentFenPerTon: 380000 }, missing: ['quote'] },
    scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
    needs: [{ taskKind: 'decide', role: 'boss' }, { taskKind: 'verify', role: 'sales', userId: 'U-S1' }] };
  await M('store.js').upsertCase(cand, { cfg: F.S.ai_trade_config[0], users: F.S.users });
  F.S.plans = [];
  for (let i = 0; i < 150; i++) F.S.plans.push({ _id: 'PA' + String(i).padStart(3, '0'), salesOpenid: 'oT-S1', companyKey: 'co-y', stockOwner: '某内部单位', rows: [] });
  F.S.plans.push({ _id: 'PZ', salesOpenid: 'oT-S1', companyKey: 'co-y', rows: [] });
  const cs = F.S.ai_trade_cases[0], t = F.S.ai_trade_tasks.find(x => x.taskKind === 'verify' && x.userId === 'U-S1');
  const actor = (await M('auth.js').resolveActor('oT-S1')).actor;
  const k = M('token.js').issue(actor, { action: 'tradeFeedback', targetKind: 'task', targetId: t._id, rev: t.rev, caseRev: cs.rev, version: cs.currentVersion, generation: t.generation || 0 });
  F.as('oT-S1');
  const r = await F.call({ action: 'tradeFeedback', taskId: t._id, version: cs.currentVersion, reqId: 'a10-fb-0001', bizKey: k.bizKey, expectedRev: t.rev, actionToken: k.actionToken,
    outcome: 'demand_confirmed', details: { customerRef: 'co-y', specKey: 'HRB400E|16|12', quantityMilli: 5000, neededBy: '2026-10-20' } });
  ck(r && r.ok === true, '第 151 张自营计划能认到：反馈成功（' + JSON.stringify(r && (r.code || r.ok)) + '）');
}, ['cloudfunctions/aitrade/writes.js', "k < 50 && !n; k++", "k < 1 && !n; k++"]);

T('A08', '敏感词：入货价、价差按越权拦；客户催单话术补同义；价格上涨通知类句子仍放行', async ck => {
  const ex = M('explain.js'), gAn = () => ({ type: 'CUSTOMER_PLAN_HELP', scopeKey: 'co:co-g1', version: 1, facts: { trigger: { companyKey: 'co-g1', companyOrderMilli: 5000 }, missing: [] }, scenarios: [] });
  F.fresh();
  const gv = M('view.js').projectForActor((await M('auth.js').resolveActor('oT-G1a')).actor, gAn());
  const direct = txt => { const w = {}; const out = ex.render({ summary: txt, points: [] }, gv, 'guest', w); return { out: out, rule: w.rule }; };
  for (const t of ['再等就贵 {f1}', '价格要上涨，请尽快下单 {f1}', '库存不多了 {f1}', '即将调价 {f1}', '后面更贵 {f1}']) { const d = direct(t); ck(d.out === null && d.rule === 'PRESSURE', '客户：「' + t + '」被拦（' + d.rule + '）'); }
  for (const t of ['本月价格上涨的品种另行通知 {f1}', '请抓紧确认收货 {f1}']) { const d = direct(t); ck(d.out !== null, '客户：「' + t + '」放行'); }
  const sv = M('view.js').projectForActor((await M('auth.js').resolveActor('oT-S1')).actor, { type: 'OLD_STOCK_SALE', scopeKey: 'role:sales', version: 1, facts: { trigger: {}, missing: [] }, scenarios: [] });
  for (const [t, who] of [['看看入货价', 'sales'], ['看看價差', 'sales'], ['看看价差', 'purchase']]) { const w = {}; const out = ex.render({ summary: t, points: [] }, sv, who, w); ck(out === null && /COST|PROFIT/.test(String(w.rule)), who + '：「' + t + '」被拦（' + w.rule + '）'); }
}, ['cloudfunctions/aitrade/explain.js', "'入货价', '入貨價', ", ""]);

T('A09', 'G17：lastOutDay 按规格键存，订单里规格写法不同也认同一规格', async ck => {
  const R = require(path.join(F.FN_DIR, 'runtime/remind_stock.js')), sk = require(path.join(F.FN_DIR, 'runtime/speckey.js')).specKey;
  const spec = 'Φ20×9000', variant = 'Φ20x9000';
  const orders = [G.IN('L1', '2026-08-15', spec, 40, 900), G.OUT('O1', '2026-10-10', variant, 5, 4500)];
  const inp = R.companyInput(orders, [], [G.PR(20, 910)], '2026-10-12', 20000);
  ck(sk(variant) === sk(spec) && inp.lastOutDay && Object.keys(inp.lastOutDay).indexOf(sk(spec)) >= 0, 'lastOutDay 的键含规格键 ' + sk(spec) + '（实得 ' + JSON.stringify(Object.keys(inp.lastOutDay || {})) + '）');
}, ['cloudfunctions/aitrade/runtime/remind_stock.js', 'sk = SPECKEY(it.spec); if', 'sk = it.spec; if']);

async function runCases(only) {
  let n = 0, bad = 0;
  for (const c of cases) {
    if (only && only !== c.id) continue;
    console.log('\n【' + c.id + '】' + c.name);
    try { await c.fn((cond, msg) => { n++; if (cond) console.log('  ✅ ' + msg); else { bad++; console.log('  ❌ ' + msg); } }); }
    catch (e) { n++; bad++; console.log('  ❌ ' + c.id + ' 抛错：' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e)); }
  }
  return { n: n, bad: bad };
}
function mutantRun(c) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2090-'));
  try {
    for (const rel of ['cloudfunctions/aitrade', 'lab/aitrade', 'lab/stubs', 'miniprogram/utils', 'miniprogram/pages/aitrade']) fs.cpSync(path.join(ROOT, rel), path.join(tmp, rel), { recursive: true });
    fs.copyFileSync(path.join(ROOT, 'miniprogram/app.json'), path.join(tmp, 'miniprogram/app.json'));
    fs.mkdirSync(path.join(tmp, 'lab'), { recursive: true });
    for (const f of fs.readdirSync(HERE)) if (/^(load|clock_after_launch)\.js$/.test(f)) fs.copyFileSync(path.join(HERE, f), path.join(tmp, 'lab', f));
    try { fs.symlinkSync(path.join(HERE, 'node_modules'), path.join(tmp, 'lab', 'node_modules')); } catch (e) { /* 没有就算 */ }
    try { fs.symlinkSync(path.join(HERE, 'vendor'), path.join(tmp, 'lab', 'vendor')); } catch (e) { /* 没有就算 */ }
    fs.copyFileSync(__filename, path.join(tmp, 'lab', path.basename(__filename)));
    const f = path.join(tmp, c.mut[0]); let src = fs.readFileSync(f, 'utf8');
    for (let i = 1; i < c.mut.length; i += 2) { if (src.split(c.mut[i]).length !== 2) return { applied: false }; src = src.replace(c.mut[i], () => c.mut[i + 1]); }
    fs.writeFileSync(f, src);
    const o = cp.spawnSync(process.execPath, [path.join(tmp, 'lab', path.basename(__filename)), '--only', c.id], { encoding: 'utf8', timeout: 120000 });
    const m = /通过 (\d+)、失败 (\d+)/.exec(o.stdout || '');
    return { applied: true, red: !m || Number(m[2]) > 0, line: m ? m[0] : '子进程没跑完' };
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}
(async () => {
  const oi = process.argv.indexOf('--only'), only = oi > 0 ? process.argv[oi + 1] : null;
  console.log('\n【d2090】AI 检查修复第三路：aitrade 九处');
  const r = await runCases(only);
  let n = r.n, bad = r.bad;
  F.realClock && F.realClock();
  if (only) console.log('\nd2090：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  if (!only) {
    console.log('\n【反证】每项改回旧写法一处，子进程只跑该项，须变红');
    for (const c of cases) {
      if (!c.mut) continue;
      const m = mutantRun(c); n++;
      const ok = m.applied && m.red;
      if (!ok) bad++;
      console.log('  ' + (ok ? '✅' : '❌') + ' 反证 ' + c.id + '：' + c.mut[0] + ' 改回 → ' + (m.applied ? (m.red ? '变红（' + m.line + '）' : '仍绿（' + m.line + '）') : '改坏点没找到'));
    }
    console.log('\nd2090：通过 ' + (n - bad) + '、失败 ' + bad + '；退出码 ' + (bad ? 1 : 0));
  }
  process.exit(bad ? 1 : 0);
})();
