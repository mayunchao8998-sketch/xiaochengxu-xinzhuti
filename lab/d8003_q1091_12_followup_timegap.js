// -*- coding: utf-8 -*-
// d8003 · 问1091-12：续问折成完整问句后带时间词（「预付额度还有多少，明天」），模型整理超时、程序兜底贴出的工具（getCredit）本身没有时间参数
//   → 兜底答复开头明说「这一项没法单独按「明天」取」，不装作按时段取过。线上原记录：11-09 admin「明天呢」，42s 超时，data-fallback 贴 getMyPlans 整体结果。
//   1 上一问是预付额度、本问「明天呢」、调 getMyPlans 后超时 → 答复含「没法单独按」
//   2 反证：上一问同，本问「现在呢」无时间词 → 不加这句
//   3 反证：上一问出库情况、本问「明天呢」（出库工具有日期参数）→ 不加这句
// 撤修 D8003_MUT=nolead（取消加句）→ 1 红。末行「共 N 项，通过 M，失败 K」。
'use strict';// -*- coding: utf-8 -*-
// d5982 · 问652-②点3：一问里让模型自己选工具最多 2 轮（CAP），第 3 轮起不再给工具，用已取数成文；收尾提示改为「上面已有查到的结果，请直接回答」，不再说「没查全」。
//   1 模型想连查 3 轮（getBizSummary、getSales、getStock）：只查前两轮，第 3 轮的 getStock 不查库；末次调用不带工具、收到「直接回答」提示且不含「没查全」
//   2 反证：模型只查 1 轮就成文：照常，没有收尾提示，不被截
//   3 反证：同一轮并行 3 个调用算 1 轮，三个都查
// 判分/闸影响：收尾不再要求回答声明「没查全」，所以「查询步数到限」不再自带免责句；闸里「数不齐」判据看的是回答数字有无出处，不看免责句，本批未改任何闸。
// 撤修 D5982_MUT=nocap（不封顶）→ 1 红。末行「共 N 项，通过 M，失败 K」。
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

hook(process.env.D8003_MUT || '', { nolead: ['index.js', "if (tg) res.text = tg + res.text;", ""] });
const H = require('./aieval/harness.js');
const mk = tool => async p => {
  const msgs = p.messages, last = msgs[msgs.length - 1];
  if (!(last && last.role === 'tool')) return call(msgs, [[tool, {}]], 'x');
  const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; throw e;
};
const run = async (q, h, tool) => { const r = await H.runOnce({ id: 'd8003', who: 'o-a', q, history: [{ content: h }], seed: [] }, mk(tool)); return String((r && r.text) || (r && r.run && r.run.text) || JSON.stringify(r).slice(0, 300)); };
(async () => {
  const a = await run('明天呢', '预付额度还有多少', 'getCredit');
  ok(/没法单独按「明天」取/.test(a), '1 带时间词、工具无时间参数：兜底开头明说 ← ' + a.slice(0, 50).replace(/\n/g, '/'));
  const b = await run('再看一次', '预付额度还有多少', 'getCredit');
  ok(!/没法单独按/.test(b), '2 无时间词不加：' + b.slice(0, 40).replace(/\n/g, '/'));
  const c = await run('明天呢', '今天的指导价', 'getPrices');
  ok(!/没法单独按/.test(c), '3 工具有日期参数不加：' + c.slice(0, 40).replace(/\n/g, '/'));
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
