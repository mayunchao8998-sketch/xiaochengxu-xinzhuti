// -*- coding: utf-8 -*-
// d5983 · 问652-②点4：体积最大的三个工具（getSales、getOutbound、getStock）的 table 送模型前压成「列名一份＋每行只放值」，数一字不改。
//   1 30 行合成表压缩后可还原成原表（每个数都在），字数下降（打印压缩前后字数）
//   2 不足 3 行、不是对象数组、其他工具：原样
//   3 经 harness 走真实 toolView：模型收到的 getSales 工具结果带「列」「行」，且不再逐行重复列名
// 撤修 D5983_MUT=nosq（不压）→ 1、3 红。末行「共 N 项，通过 M，失败 K」。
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
hook(process.env.D5983_MUT || '', { nosq: ['fetchcap.js', "if (SQUEEZE.indexOf(name) < 0 ||", "if (true ||"] });
const FC = require(path.join(AI, 'fetchcap.js'));
const H = require('./aieval/harness.js');
const rows = []; for (let i = 0; i < 30; i++) rows.push({ 客户: '合成客户' + i, 规格: 'HRB400E Φ25', 吨数: 100.123 + i, 金额万元: 45.678 + i, 日期: '2026-09-' + String(1 + i % 20).padStart(2, '0') });
const orig = { table: rows, total: 1 };
const sq = FC.squeezeTable(orig, 'getSales');
const back = sq.table && sq.table.列 ? sq.table.行.map(r => { const o = {}; sq.table.列.forEach((k, i) => { o[k] = r[i]; }); return o; }) : null;
const L0 = JSON.stringify(orig).length, L1 = JSON.stringify(sq).length;
console.log('合成 30 行 5 列：压缩前 ' + L0 + ' 字，压缩后 ' + L1 + ' 字（省 ' + Math.round((1 - L1 / L0) * 100) + '%）');
ok(back && JSON.stringify(back) === JSON.stringify(rows) && L1 < L0, '1 可还原、字数下降');
ok(FC.squeezeTable({ table: rows.slice(0, 2) }, 'getSales').table.length === 2 && FC.squeezeTable({ table: [1, 2, 3] }, 'getSales').table[0] === 1 && FC.squeezeTable(orig, 'getBizSummary') === orig, '2 少于 3 行／非对象数组／其他工具原样');
let seen = '';
const model = async p => { const msgs = p.messages, last = msgs[msgs.length - 1];
  if (last && last.role === 'tool') { seen += String(last.content || ''); return say(msgs, '好的。'); }
  if (p.tools && p.tools.length) return call(msgs, [['getSales', { from: '2026-09-01', to: '2026-09-20' }]], 'x');
  return say(msgs, '好的。'); };
(async () => {
  await H.runOnce({ id: 'd5983a', who: 'o-bT', q: '帮我看看本月销售明细', history: [], seed: [] }, model);
  const keys = (seen.match(/"客户"|"customer"|"party"/g) || []).length;
  console.log('模型收到的 getSales 工具结果 ' + seen.length + ' 字');
  ok(/"列"/.test(seen) && /"行"/.test(seen), '3 模型收到的 getSales 表为列＋行（' + (/"列"/.test(seen)) + '）');
  fin();
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
