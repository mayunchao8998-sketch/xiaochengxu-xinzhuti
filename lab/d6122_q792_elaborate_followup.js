// -*- coding: utf-8 -*-
// d6122 · 问792：展开类追问（「给我具体详情」）承接上一问——按上一问的固定流程重新并行取数，不断成一句没头的话。
//   1 上一问「最近钢材行情怎么样」后追问「给我具体详情」：留痕 calls 有 getMarketRef＋getDaily 两条 prefetch，模型 1 次且不带工具，送模型的问句带上一问
//   2 carry219.elab 层：只认没有对象词的展开类追问（具体详情／详细点／展开讲讲）；带对象的（具体到货多少吨）、上一问太短或本身是追问的不接
//   3 上一问不是固定流程的（查库存）：追问接成整句进模型（带工具），不乱取行情
// 反证 D6122_MUT=noelab（撤追问承接）→ 1、3 红。末行「共 N 项，通过 M，失败 K」。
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
hook(process.env.D6122_MUT || '', { noelab: ['carry219.js', 'if (!cur || cur.length > 12 || !ELAB.test(cur)) return null;', 'if (true) return null;'] });
const H = require('./aieval/harness.js');
const A = require(path.join(AI, 'assistant.js'));
const C = require(path.join(AI, 'carry219.js'));
let ML = [], PROMPTS = [];
const model = async p => { const msgs = p.messages, last = msgs[msgs.length - 1], lt = last && last.role === 'tool' ? String(last.content || '') : '';
  ML.push((p.tools || []).length); PROMPTS.push(msgs.map(m => String(m.content || '')).join('\n'));
  return say(msgs, last && last.role === 'tool' ? strip(lt) : '好的。'); };
const run = async (id, who, q, history) => { PROMPTS = []; ML = []; H.S.ailogs = []; global.__AIEVAL_HIST_DONE = () => { PROMPTS = []; ML = []; }; await H.runOnce({ id, who, q, history: history.filter(m => m.role === 'user'), seed: [] }, model); const lg = [].concat(H.S.ailogs || []).filter(x => x && x.action === 'assistant').pop(); return { ml: ML.slice(), calls: (lg && lg.calls) || [], prompts: PROMPTS.slice() }; };
(async () => {
  const H1 = [{ role: 'user', content: '最近钢材行情怎么样' }, { role: 'assistant', content: '11月进入采暖季，钢价震荡偏弱。' }];
  const a = await run('d6122a', 'o-bT', '给我具体详情', H1);
  const pf = a.calls.filter(c => c.source === 'prefetch');
  ok(pf.map(c => c.tool).sort().join(',') === 'getDaily,getMarketRef' && a.ml.length === 1 && a.ml[0] === 0, '1a 追问「给我具体详情」：并行取 getMarketRef＋getDaily，模型 1 次且不带工具（预取 ' + pf.map(c => c.tool).join('+') + '，模型 ' + a.ml.join(',') + '）');
  ok(a.prompts.some(x => /最近钢材行情怎么样/.test(x) && /具体详情/.test(x)), '1b 送模型的问句带上一问和这一句');
  ok(!!C.elab('具体说说', H1) && !!C.elab('详细点', H1) && !!C.elab('展开讲讲', H1) && !!C.elab('再详细一点', H1), '2a 具体说说／详细点／展开讲讲／再详细一点 都接上文');
  ok(!C.elab('具体到货多少吨', H1) && !C.elab('详细列出18*9库存', H1), '2b 带对象的不当展开追问');
  ok(!C.elab('给我具体详情', []) && !C.elab('给我具体详情', [{ role: 'user', content: '行情' }]) && !C.elab('给我具体详情', [{ role: 'user', content: '详细点' }]), '2c 没上文、上一问太短、上一问也是追问的不接');
  const H2 = [{ role: 'user', content: '18*9现在库存多少' }, { role: 'assistant', content: '25.609 吨。' }];
  const b = await run('d6122b', 'o-bT', '详细点', H2);
  ok(!b.calls.some(c => c.tool === 'getMarketRef') && b.prompts.some(x => /18\*9现在库存多少/.test(x) && /详细点/.test(x)), '3 上一问是库存：追问接成整句进模型，不乱取行情');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
