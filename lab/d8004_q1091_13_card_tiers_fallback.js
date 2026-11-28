// -*- coding: utf-8 -*-
// d8004 · 问1091-13：卡片带来的问法（规格、在库吨数、卖／压各档盈亏已在句子里）模型超时后，程序兜底走 getSellOrHold，
//   参数只带规格；缺吨数、报价时按「问题里已带各档盈亏」直接比（问1029-07 tiersGiven），不回「先补吨数报价」。
//   线上原记录：11-11 admin「规格「Φ32×12000」在库 22.491 吨，现在卖 −674.73，压 30 天 −978.36，压 60 天 −1,281.99，卖还是压？」，超时后 route-fallback 只带 spec。
//   1 卡片句 + 模型超时：兜底答复含「建议现在卖」且含三档数，不含「还差」
//   2 另一组数（压 60 天最好）同一规则：含「建议压 60 天」
//   3 反证：句子里不带各档盈亏数 → 照旧追问「还差」，不编结论
// 撤修 D8004_MUT=notiers（缺参时不按各档比）→ 1 红。末行「共 N 项，通过 M，失败 K」。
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

hook(process.env.D8004_MUT || '', { notiers: ['index.js', "const tg = TG.tiersGiven(q0);", "const tg = null;"] });
const H = require('./aieval/harness.js');
const stub = async p => { const e = new Error('模型调用超时（总预算用尽）'); e.code = 'LLM_BUDGET'; throw e; };
const run = async q => { const r = await H.runOnce({ id: 'd8004', who: 'o-a', q, history: [], seed: [] }, stub); return String((r && r.text) || (r && r.run && r.run.text) || JSON.stringify(r)); };
(async () => {
  const a = await run('规格「Φ32×12000」在库 22.491 吨，现在卖 −674.73，压 30 天 −978.36，压 60 天 −1,281.99，卖还是压？');
  ok(/建议现在卖/.test(a) && /674\.73/.test(a) && /1,281\.99/.test(a) && !/还差/.test(a), '1 卡片句：按卡上各档直接比 ← ' + a.slice(0, 60).replace(/\n/g, '/'));
  const b = await run('规格「Φ32×12000」在库 22.491 吨，现在卖 −674.73，压 30 天 −100.00，压 60 天 200.50，卖还是压？');
  ok(/建议压 60 天/.test(b) && !/还差/.test(b), '2 换一组数同规则 ← ' + b.slice(0, 60).replace(/\n/g, '/'));
  const c = await run('规格「Φ32×12000」在库 22.491 吨，卖还是压？');
  ok(/还差/.test(c) && !/建议/.test(c), '3 反证：没带各档盈亏 → 追问 ← ' + c.slice(0, 60).replace(/\n/g, '/'));
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
