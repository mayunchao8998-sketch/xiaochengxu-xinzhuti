// -*- coding: utf-8 -*-
// d6061 · 问666 ②：G17「太原市场行情怎么样」走固定流程——程序并行取 getMarketRef＋getDaily，模型只成文一轮（不带工具）。
//   1 领导问「太原市场行情怎么样」：留痕 calls 里有两条 prefetch（getMarketRef、getDaily），模型只被调 1 次且不带工具
//   2 preroute.pick 层：业务经理（有 getMarketRef、无 getDaily）只取 getMarketRef；带规格／对比／走势／有历史的问句不走；客户岗不走
//   3 问607 硬拦不松：预取成文的送模型段里带「数据里没有的不要编」；模型若编一个工具数据里没有的价格，终答不得原样带出该数
// 反证 D6061_MUT=nomarket（撤行情路）→ 1、2 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
function hook(MUT, table) {
  if (!MUT) return;
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) {
    const t = rd.call(this, f, ...r); const m = table[MUT];
    if (!m) { console.log('未知撤修 ' + MUT); process.exit(3); }
    if (String(f) !== path.join(AI, m[0]) || typeof t !== 'string') return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(m[1], m[2]);
  };
  process.on('exit', () => { if (!hit) console.log('撤修没生效：没读到 ' + table[MUT][0]); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const fin = () => { console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0); };
const tc = (id, name, a) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(a || {}) } });
const say = (msgs, t) => ({ text: t, messages: msgs.concat([{ role: 'assistant', content: t }]), usage: { total_tokens: 1 } });
const call = (msgs, list, tag) => ({ text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: list.map((a, i) => tc(tag + i, a[0], a[1])) }]), usage: { total_tokens: 1 } });
const strip = lt => lt.replace(/【[^】]*】[^\n]*\n?/g, '').slice(0, 200) || '好的。';
hook(process.env.D6061_MUT || '', { nomarket: ['preroute.js', 'if (MARKET_FLOW.test(', 'if (false && MARKET_FLOW.test('] });
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
const PR = require(path.join(AI, 'preroute.js'));
let ML = [], PROMPTS = [], INVENT = false;
const model = async p => { const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  ML.push((p.tools || []).length); PROMPTS.push(msgs.map(m => String(m.content || '')).join('\n'));
  if (p.tools && p.tools.length && !(last && last.role === 'tool')) return say(msgs, '太原螺纹今天 9999 元一吨。');   // 没取数就编一个价
  if (INVENT) return say(msgs, '太原螺纹今天 9999 元一吨，行情平稳。');   // 预取成文那一问也编一个工具数据里没有的价
  return say(msgs, strip(lt)); };
const run = async (id, who, q) => { PROMPTS = []; ML = []; H.S.ailogs = []; await H.runOnce({ id, who, q, history: [], seed: [] }, model); const lg = [].concat(H.S.ailogs || []).filter(x => x && x.action === 'assistant').pop(); return { q: [], ml: ML.slice(), calls: (lg && lg.calls) || [] }; };
(async () => {
  const a = await run('d6061a', 'o-bT', '太原市场行情怎么样');
  const pf = a.calls.filter(c => c.source === 'prefetch');
  ok(pf.map(c => c.tool).sort().join(',') === 'getDaily,getMarketRef' && a.ml.length === 1 && a.ml[0] === 0, '1 领导：并行取 getMarketRef＋getDaily，模型 1 次且不带工具（预取 ' + pf.map(c => c.tool).join('+') + '，模型 ' + JSON.stringify(a.ml) + '）');
  ok(PROMPTS.some(x => /数据里没有的不要编/.test(x)), '3 送模型段带「数据里没有的不要编」');
  const ask = { role: 'boss', allowed: ['getMarketRef', 'getDaily', 'getStock'], today: '2026-11-07', asst: A };
  const p1 = PR.pick('太原市场行情怎么样', Object.assign({}, ask, { role: 'sales', allowed: ['getMarketRef', 'getStock'] }));
  ok(p1 && p1.id === 'marketFlow' && p1.calls.length === 1 && p1.calls[0].tool === 'getMarketRef', '2a 业务经理：只取 getMarketRef（工具表没有的不取）');
  ok(PR.pick('现在行情', ask).calls[0].args.fresh === true, '2b 问「现在」传 fresh=true');
  ok(!PR.pick('螺纹Φ18×12000行情怎么样', ask) && !PR.pick('行情走势怎么样', ask) && !PR.pick('行情和上周对比', ask), '2c 带规格／走势／对比的不走固定流程');
  ok(!PR.pick('太原市场行情怎么样', Object.assign({}, ask, { hasHistory: true })) && !PR.pick('太原市场行情怎么样', Object.assign({}, ask, { role: 'guest' })) && !PR.pick('太原市场行情怎么样', Object.assign({}, ask, { allowed: ['getStock'] })), '2d 有历史／客户岗／无行情工具不走');
  INVENT = true;
  const rr = await H.runOnce({ id: 'd6061b', who: 'o-bT', q: '太原市场行情怎么样', history: [], seed: [] }, model);
  const fin2 = JSON.stringify(rr && (rr.text || rr.answer || rr.reply || rr)) || '';
  ok(fin2.indexOf('9999') < 0, '3b 模型编出工具里没有的价（9999），终答不得原样带出（问607 硬拦不松）：' + fin2.slice(0, 120));
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
