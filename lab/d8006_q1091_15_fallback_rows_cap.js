// -*- coding: utf-8 -*-
// d8006 · 问1091-15：「本月经营」模型超时、程序兜底把两个工具（getSales、getBizSummary）的话都原样贴出，各带全部明细行，一屏超 1400 字。
//   层＝工具侧统一输出格式（兜底排表的行数）：兜底里有两个以上工具的结果时，每个只排前 3 行并写明「共 N 行，这里只列前 3 行」；只有一个工具时仍 12 行（不动原答）。
//   （问1167-04：问1180／1181 起 getSales 由问句判下发形态，总数问不附逐笔表；本演练第 1 项问句带「明细」，两个工具都有行可封顶；断言一字未松）
//   1 两工具兜底：每个工具的明细行 ≤ 3，带「这里只列前 3 行」说明，抬头句和数原样在
//   2 反证：withRows 不传上限（单工具兜底及其他兜底）仍 12 行＋原说明
//   3 withRows 传上限 3：只列 3 行并写明共 N 行
// 撤修 D8006_MUT=nocap（不限行）→ 1 红。末行「共 N 项，通过 M，失败 K」。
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

hook(process.env.D8006_MUT || '', { nocap: ['index.js', "fbText(o, z.length > 1 ? 3 : 0)", "fbText(o, 0)"] });
const H = require('./aieval/harness.js');
const mk = names => async p => { const m = p.messages; const nt = m.filter(x => x.role === 'tool').length;
  if (!p.tools || !p.tools.length || nt >= names.length) { const e = new Error('超时'); e.code = 'LLM_BUDGET'; throw e; }
  return call(m, [names[nt]], 'x'); };
const run = async (names, q) => { const r = await H.runOnce({ id: 'd8006', who: 'o-a', q: q || '本月经营', history: [], seed: [] }, mk(names)); return String((r && r.text) || ''); };
const rowsOf = t => t.split('\n').filter(l => /^(日期|项目) /.test(l)).length;
(async () => {
  const S = ['getSales', { from: '2026-11-01', to: '2026-11-11' }], B = ['getBizSummary', { period: 'custom', start: '2026-11-01', end: '2026-11-11' }];
  const a = await run([S, B], '本月经营，成交明细也列一下');
  ok(rowsOf(a) <= 6 && (a.match(/这里只列前 3 行/g) || []).length === 2 && /294,240\.00 元/.test(a) && /毛利率/.test(a), '1 两工具兜底每个只列前 3 行 ← 明细行 ' + rowsOf(a) + '，' + a.length + ' 字');
  const FG = require(path.join(AI, 'finalgate.js')), rows = Array.from({ length: 14 }, (_, i) => ({ 日期: '2026-11-' + (i + 1), 吨: 10 + i }));
  const w = FG.withRows('抬头', rows);
  ok(w.split('\n').filter(l => /^日期/.test(l)).length === 12 && /其余见下方明细/.test(w), '2 反证：不传上限（单工具兜底、其他兜底）仍 12 行＋原说明');
  const w3 = FG.withRows('抬头', rows, 3);
  ok(w3.split('\n').filter(l => /^日期/.test(l)).length === 3 && /共 14 行，这里只列前 3 行/.test(w3), '3 传上限 3：只列 3 行并写明共 14 行');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
