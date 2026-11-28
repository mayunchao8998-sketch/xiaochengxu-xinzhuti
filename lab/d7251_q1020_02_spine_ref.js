// -*- coding: utf-8 -*-
// d7251 · 问1020-02：主干 spine 指代改时段——规格由程序从上一句用户原话抽，日期由程序 periodOf 换算，模型只出路。
// 另：开前「每种配置」同记（关／开 × 命中与否）的取数计划、模型调用次数，供上线前对照（桩模型，不调真混元，真分数和花费未测）。
// 反证：D7251_MUT=<k> 撤修必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const { load } = require('./load');
const MUT = process.env.D7251_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
const SP_F = path.join(AI, 'spine.js');
const MUTS = {
  no_ref_gate: [SP_F, "REF_RE.test(s.replace(/[\\s，,。？?！!]/g, '')) && ", ""],
  no_period_gate: [SP_F, "&& periodOf(s, o.today, A)) {", ") {"],
  min_left: [SP_F, 'const MIN_LEFT_MS = 8000;', 'const MIN_LEFT_MS = 12000;'],
  any_route: [SP_F, "!spec && und.route === '调价历史' &&", "!spec &&"]
};
if (MUT && !MUTS[MUT]) { console.log('没有这个反证 ' + MUT); process.exit(3); }
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
let SP;
if (MUT) {
  const [f, a, b] = MUTS[MUT];
  const mm = load('cloudfunctions/ai/spine.js', { replace: [{ from: a, to: b }] });
  SP = mm.exports || mm;
} else SP = require(SP_F);
const asst = require(path.join(AI, 'assistant.js'));
const TODAY = '2026-11-07';
const BOSS = ['getStock', 'getPrices', 'getSales', 'getBizSummary', 'getApprovals', 'getDocStatus', 'getPriceHistory'];
const base = { role: 'boss', allowed: BOSS, today: TODAY, asst, staff: [{ name: '无关人', role: 'sales', orgUnit: '', ids: ['o-x'] }] };
const und = (route, o) => Object.assign({ route, obj: '', time: '', caliber: '', missing: '' }, o || {});
const hist = (...xs) => xs.map((c, i) => ({ role: i % 2 ? 'assistant' : 'user', content: c }));
const H = hist('Φ16×9000 最近调价走势', 'Φ16×9000 近 30 天调了 3 次。');
const SPEC = asst.specOf('Φ16×9000 最近调价走势');

if (process.env.D7251_DBG) console.log(['Φ20×9000','Φ25×9000','Φ18×9000','Φ12×9000','Φ32×9000','20×9000'].map(x => x + '→' + asst.specOf(x)).join(' '));
(async () => {
  ok(!!SPEC, 'A0 前提：程序能从上一句抽到规格（' + SPEC + '）');
  // A 指代继承
  const p1 = SP.plan(und('调价历史', { time: '上周' }), '那上周呢', Object.assign({}, base, { history: H }));
  const per = SP.periodOf('上周', TODAY, asst);
  ok(p1 && p1.calls[0].tool === 'getPriceHistory' && p1.calls[0].args.spec === SPEC, 'A1 「那上周呢」继承上一句规格走调价历史');
  ok(p1 && per && p1.calls[0].args.from === per.rg[0] && p1.calls[0].args.to === per.rg[1], 'A2 起止日期由程序换算（' + (p1 && p1.calls[0].args.from) + ' 至 ' + (p1 && p1.calls[0].args.to) + '）');
  const p1b = SP.plan(und('调价历史', { time: '上个月' }), '换成上个月', Object.assign({}, base, { history: H }));
  ok(p1b && p1b.calls[0].args.spec === SPEC, 'A3 「换成上个月」同样继承');
  const p1c = SP.plan(und('调价历史', { time: '近7天' }), '近7天呢', Object.assign({}, base, { history: H }));
  ok(p1c && p1c.calls[0].args.spec === SPEC, 'A4 「近7天呢」继承');
  // B 不继承（回落 null）
  ok(SP.plan(und('调价历史', { time: '上周' }), '那上周呢', base) == null, 'B1 没有上文：回落');
  ok(SP.plan(und('调价历史', { time: '上周' }), '那上周呢', Object.assign({}, base, { history: [{ role: 'assistant', content: 'Φ16×9000 三千八' }] })) == null, 'B2 上文只有助手说的规格、没有用户原话：不继承');
  ok(SP.plan(und('调价历史'), '那价格多少呢', Object.assign({}, base, { history: H })) == null, 'B3 指代句没有时间段：不继承，回落');
  ok(SP.plan(und('调价历史', { time: '去年' }), '那去年呢', Object.assign({}, base, { history: H })) == null, 'B4 程序认不出的时间词：不继承，回落');
  { const p5 = SP.plan(und('库存'), '那上周呢', Object.assign({}, base, { history: H })); ok(!p5 || !p5.calls[0].args.spec, 'B5 路不是调价历史：不继承上一句规格'); }
  ok(SP.plan(und('调价历史', { obj: 'Φ20×9000', time: '上周' }), '那上周呢', Object.assign({}, base, { history: H })) == null, 'B6 模型说的对象与程序抽到的规格对不上：回落');
  ok(SP.plan(und('调价历史', { time: '上周' }), '那上周呢', Object.assign({}, base, { role: 'guest', history: H })) == null, 'B7 客户岗：不走');
  ok(SP.plan(und('调价历史', { time: '上周' }), '那上周呢', Object.assign({}, base, { allowed: ['getStock'], history: H })) == null, 'B8 岗位没有 getPriceHistory：回落');
  ok(SP.plan(und('调价历史', { time: '上周' }), '把上周的调价明细导出', Object.assign({}, base, { history: H })) == null, 'B9 带导出词：回落');
  ok(SP.plan(und('调价历史', { time: '上周' }), '上周调价', Object.assign({}, base, { history: H })) == null, 'B10 非指代句（无「那／呢」）、问句里没规格：不继承');
  // C 开前每种配置同记
  const cfg = [];
  for (const sw of ['关', '开']) {
    process.env.AI_SPINE = sw === '开' ? '1' : '0';
    let calls = 0;
    const llm = { chat: async () => { calls++; return { text: JSON.stringify({ 路: '调价历史', 对象: '', 时间: '上周', 口径: '', 缺什么: '' }), usage: { total_tokens: 120 }, model: 'stub' }; } };
    const r = await SP.run(Object.assign({}, base, { llm, q: '那上周呢', history: H, deadline: Date.now() + 60000 }));
    cfg.push({ 开关: sw, 看懂调用: calls, 命中计划: !!(r && r.plan), 计划工具: r && r.plan ? r.plan.calls.map(c => c.tool).join('+') : '无', 看懂token: calls * 120 });
  }
  delete process.env.AI_SPINE;
  // D 预算门槛：FAST 总预算 12 秒下主干必须跑得起来（剩 9 秒能发看懂，剩 7 秒不发）
  const llmD = { chat: async () => ({ text: JSON.stringify({ 路: '库存', 对象: '', 时间: '', 口径: '', 缺什么: '' }), usage: { total_tokens: 1 } }) };
  const u9 = await SP.understand(llmD, '库存多少', [], Date.now() + 9000), u7 = await SP.understand(llmD, '库存多少', [], Date.now() + 7000);
  ok(!!u9.und && u7.fail === '预算不足', 'D1 剩 9 秒发看懂、剩 7 秒不发（问1013 封 12 秒预算后主干不被门槛锁死）');
  console.table(cfg);
  ok(cfg[0].看懂调用 === 0 && !cfg[0].命中计划, 'C1 关：不发看懂调用、不出计划（旧路径）');
  ok(cfg[1].看懂调用 === 1 && cfg[1].命中计划 && cfg[1].计划工具 === 'getPriceHistory', 'C2 开：多 1 次短看懂调用（约 ' + cfg[1].看懂token + ' token），换来固定流程取数');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常 ' + (e && e.stack || e)); process.exit(2); });
