// -*- coding: utf-8 -*-
// d6066 · 问666 ③：G17 评测证据（evid）带上行情预取 getDaily 的 digest（「昨日销售 102 吨」），数核得上
//   根因：getDaily 结果没有 text 字段，evid 只取 o.result.text，预取内容进不了 toolOut；改走 preroute.textOf
//   反证：D6066_MUT=noevid（evid 改回只取 text）必红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
const MUT = process.env.D6066_MUT || '';
let hit = false;
if (MUT) {
  if (MUT !== 'noevid') { console.log('未知撤修 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r); if (path.resolve(String(f)) !== path.resolve(AI, 'index.js') || typeof t !== 'string') return t; const a = "text: require('./preroute.js').textOf(o.result)"; if (t.indexOf(a) < 0) return t; hit = true; return t.replace(a, 'text: o.result.text'); };
}
process.chdir(__dirname);
const H = require('./aieval/harness.js');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
(async () => {
  const r3 = await H.runOnce({ id: 'x', who: 'o-bT', q: '太原市场行情怎么样', history: [], seed: [] }, async p => ({ text: '好的。', messages: p.messages.concat([{ role: 'assistant', content: '好的。' }]), usage: { total_tokens: 1 } }));
  ok(/昨日销售|近五日|行情平稳|毛利/.test(JSON.stringify(r3.toolOut || '')), '③ 行情预取的 getDaily 内容进评测证据 toolOut（实得 ' + JSON.stringify(r3.toolOut || '').slice(0, 80) + '）');
  if (MUT && !hit) { console.log('撤修没生效'); process.exit(3); }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('异常', e && e.stack); process.exit(2); });
