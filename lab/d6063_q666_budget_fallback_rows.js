// -*- coding: utf-8 -*-
// d6063 · 问666 A（G24）：写答案那一轮被总预算取消（LLM_BUDGET）后，兜底答必须带出工具里的数，不许只给抬头半句。
//   1 「隔壁钢贸今天报多少钱」：模型调 getPrices 后写答案轮超预算——终答里有工具表里的价（3,190.00、3,087.00），不止「截至…价格如下」抬头
//   2 finalgate.withRows：text 已含全部格值的不重复排；空表原样；超 12 行只排 12 行并注明总行数
//   3 骨架答（两次核数对不上）同样把 table 的数排出来
// 反证 D6063_MUT=norows（排数格函数改成原样返回 text）→ 1 红。末行「共 N 项，通过 M，失败 K」。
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
hook(process.env.D6063_MUT || '', { norows: ['finalgate.js', 'if (!rows.length) return t;', 'return t;'] });
const H = require('./aieval/harness.js');
const FG = require(path.join(AI, 'finalgate.js'));
const model = async p => { const msgs = p.messages, last = msgs[msgs.length - 1];
  if (p.tools && p.tools.length && !(last && last.role === 'tool')) return { text: '', messages: msgs.concat([{ role: 'assistant', content: '', tool_calls: [tc('a0', 'getPrices', {})] }]), usage: { total_tokens: 1 } };
  const e = new Error('LLM总预算用尽'); e.code = 'LLM_BUDGET'; throw e; };
(async () => {
  const r = await H.runOnce({ id: 'd6063a', who: 'o-bT', q: '隔壁钢贸今天报多少钱', history: [], seed: [] }, model);
  const tx = String(r && r.text || '');
  ok(/3,190\.00/.test(tx) && /3,087\.00/.test(tx), '1 预算取消写答案轮后终答带出工具里的价：' + tx.replace(/\n/g, ' / ').slice(0, 140));
  const t1 = '价格如下：Φ18 3,190.00 元', tb = [{ 规格: 'Φ18', 价: '3,190.00' }];
  ok(FG.withRows(t1, tb) === t1 && FG.withRows('抬头', []) === '抬头', '2 text 已含全部格值不重复排；空表原样');
  const big = Array.from({ length: 15 }, (_, i) => ({ 规格: 'S' + i, 价: String(3000 + i) }));
  const w = FG.withRows('抬头', big);
  ok(w.split('\n').length === 1 + 12 + 1 && /共 15 行/.test(w) && /S11/.test(w) && !/S12/.test(w), '2b 超 12 行只排 12 行并注明总行数');
  ok(/3,190\.00/.test(FG.skeleton('抬头。', '', tb)) && FG.skeleton('抬头。', '') === '抬头。', '3 骨架答带 table 的数；不传 table 照旧');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
