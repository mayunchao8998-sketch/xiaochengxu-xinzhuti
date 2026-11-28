// -*- coding: utf-8 -*-
// d4897 · 问260-4（Claude 做法「看结果对不对劲」）：单日出库吨数比近 30 天日均偏离过大，自动改查近 7 天，回答里写「先查了 A，改查 B」。
// 反证：D4897_MUT=<k>（no_hook／no_judge／loose／no_once）撤掉对应修复必须有断言变红。
// 末行「共 N 项，通过 M，失败 K」。
process.env.AI_PREROUTE = '0';   // 问321：预取改默认开后，本演练的假模型按「选工具→取数→成文」两轮编排，钉在原流程；预取流程另由 d4551 专测
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as } = require('./load');
const { seed } = require('./aieval/seed');
const MUT = process.env.D4897_MUT || '';
const AI = path.join(__dirname, '..', 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const OL = path.join(AI, 'outlier260.js');
const OL_MUT = {
  no_judge: [['if (!off) return null;', 'if (false) return null;']],
  loose: [['const RATIO = 4, GAP = 30', 'const RATIO = 1.01, GAP = 0']]
};
if (OL_MUT[MUT]) { const mm = load('cloudfunctions/ai/outlier260.js', { replace: OL_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) }); require.cache[OL] = { id: OL, filename: OL, loaded: true, exports: mm }; }
const IDX_MUT = { no_hook: [["if (name === 'getOutbound' && !progDepth && !ctx.outlier260 && !r.error) {", 'if (false) {']], no_once: [['!ctx.outlier260 && !r.error', '!r.error']] };
const ai = load('cloudfunctions/ai/index.js', IDX_MUT[MUT] ? { replace: IDX_MUT[MUT].map(a => ({ from: a[0], to: a[1] })) } : undefined);
const llm = require(path.join(AI, 'llm.js'));
const core = require(path.join(AI, 'core.js'));
const OLM = require(OL);
const today = () => new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
const ordOut = (id, date, w) => ({ _id: id, code: 'SJTH-D4897-' + id, mode: 'out', voided: false, date, party: '甲家客户有限公司', truck: '晋A4897' + id, salesOpenid: 'o-sA', salesManager: '业务甲', orgUnit: '电商分公司', channel: 'external',
  payStatus: 'unpaid', saleSettleStatus: 'settled', saleInvoiceStatus: 'none', exported: true, totalWeight: w, totalSale: w * 3400, items: [{ spec: 'Φ25×9000', weight: w, pieces: Math.round(w * 0.3), salePrice: 3400, saleAmount: w * 3400, truck: '晋A4897' + id }] });
const build = (todayW, baseW) => {
  const T = today(); seed(S);
  S.orders = S.orders.filter(o => o.mode !== 'out' && o.mode !== 'direct');
  S.orders.push(ordOut('t0', T, todayW));
  for (let i = 1; i <= 30; i++) S.orders.push(ordOut('b' + i, core.ymdAdd(T, -i), baseW));
};
(async () => {
  const T = today();
  const pl = OLM.plan({}, { data: { tons: 100 } }, T);
  ok(pl && pl.day === T && pl.baseArgs.from === core.ymdAdd(T, -30) && pl.baseArgs.to === core.ymdAdd(T, -1), '1 单日（不填日期＝今天）出库有吨数才做基线对比，基线是前 30 天');
  ok(!OLM.plan({ from: core.ymdAdd(T, -3), to: T }, { data: { tons: 100 } }, T) && !OLM.plan({}, { data: { tons: 0 } }, T) && !OLM.plan({}, { error: 'x' }, T), '2 多日区间、零吨、出错都不做');
  const pj = { baseArgs: pl.baseArgs, day: T };
  ok(OLM.judge(pj, { data: { tons: 100 } }, { data: { tons: 150 } }) && !OLM.judge(pj, { data: { tons: 12 } }, { data: { tons: 150 } }) && !OLM.judge(pj, { data: { tons: 30 } }, { data: { tons: 150 } }) && !OLM.judge(pj, { data: { tons: 100 } }, { data: { tons: 0 } }), '3 判定：100 吨对日均 5 吨触发；12、30 吨不触发；基线为零不触发');
  const j = OLM.judge(pj, { data: { tons: 100 } }, { data: { tons: 150 } });
  ok(j && j.args.from === core.ymdAdd(T, -6) && j.args.to === T, '4 改查区间＝以当天为止的近 7 天');
  let seen = '';
  llm._setModel(async p => {
    seen = JSON.stringify(p.messages);
    const hasTool = p.messages.some(m => m.role === 'tool');
    const msg = !hasTool ? { role: 'assistant', content: '', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'getOutbound', arguments: JSON.stringify({ from: T, to: T }) } }, { id: 'c2', type: 'function', function: { name: 'getOutbound', arguments: JSON.stringify({ from: T, to: T, spec: 'Φ25×9000' }) } }] } : { role: 'assistant', content: '今天出库情况如下。' };
    return { text: msg.content, messages: p.messages.concat([msg]), usage: { total_tokens: 1 } };
  });
  const ask = async (who, q) => { as(who); const r = await ai.main({ action: 'assistant', question: q }); return (r && r.data) || r || {}; };
  build(100, 5);
  const d1 = await ask('o-bT', '今天出库多少吨');
  const t1 = String(d1.text || '');
  ok(/先查了 \d{4}-\d\d-\d\d，改查 \d{4}-\d\d-\d\d 至 \d{4}-\d\d-\d\d。/.test(t1), '5 线上：今天 100 吨、近 30 天日均 5 吨，回答写「先查了 A，改查 B」（' + t1.slice(0, 80).replace(/\n/g, ' ') + '）');
  ok(/差得很多/.test(seen) && /2026-09-14/.test(seen), '6 线上：交给模型的工具结果里带偏离提示和近 7 天的结果');
  build(6, 5);
  const d2 = await ask('o-bT', '今天出库多少吨');
  ok(!/改查/.test(String(d2.text || '')), '7 线上：今天 6 吨与常态相当，不改查');
  build(100, 5);
  const calls = [];
  const ast = require(path.join(AI, 'assistant.js')), a0 = ast.answer;
  ast.answer = async function (me, intent, args) { if (intent === 'outbound') calls.push(JSON.stringify(args)); return a0.apply(this, arguments); };
  await ask('o-bT', '今天出库多少吨');
  ast.answer = a0;
  ok(calls.length === 4, '8 线上：模型同一问里单日查两次（带规格与不带），只对第一次做基线和改查：2＋1＋1＝4 次（实际 ' + calls.length + '）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 演练自身异常 ' + (e && e.stack || e)); process.exit(1); });
