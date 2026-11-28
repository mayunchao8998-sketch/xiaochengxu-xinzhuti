// -*- coding: utf-8 -*-
// d8242 · 问1305-30（甲-02）：AI 侧前端带来的 book 越界，程序硬拦，不悄悄回自营。
//   1 对照：运维带 集采分公司（合法）→ 进模型，不拦
//   2 运维带「乱写账」→ 拦，固定句，不进模型
//   3 业务员（只自营）带 集采分公司 → 拦，不进模型
//   4 对照：业务员带 self／空 → 不拦（自营放行）
// 撤修 D8242_MUT=open（bookReject 恒放行）→ 2、3 红。末行「共 N 项，通过 M，失败 K」。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const path = require('path'), fs = require('fs');
const AI = path.join(__dirname, '..', 'cloudfunctions', 'ai');
if (process.env.D8242_MUT === 'open') {
  const rd = fs.readFileSync; let hit = false;
  fs.readFileSync = function (f, ...r) { const t = rd.call(this, f, ...r);
    if (String(f) !== path.join(AI, 'codefence.js') || typeof t !== 'string') return t;
    const a = "function bookReject(me, e, ledgerUnit) {";
    if (t.indexOf(a) < 0) { console.log('撤修没生效：锚点不在'); process.exit(3); }
    hit = true; return t.replace(a, a + " return null;"); };
  process.on('exit', () => { if (!hit) console.log('撤修没生效'); });
}
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const H = require('./aieval/harness.js');
let calls = 0;
const llm = async p => { calls++; const e = new Error('超时'); e.code = 'LLM_BUDGET'; throw e; };
const run = async (who, book) => { calls = 0; const r = (await H.runOnce({ id: 'd8242', who, q: '本月经营', history: [], seed: [], params: book === undefined ? {} : { book } }, llm)) || {}; return { text: String(r.text || ''), calls }; };
const FIX = '不在你的账本范围内';
(async () => {
  const a = await run('o-a', '集采分公司');
  ok(a.text.indexOf(FIX) < 0 && a.calls > 0, '1 对照：运维带合法账不拦、进模型 ← calls=' + a.calls);
  const b = await run('o-a', '乱写账');
  ok(b.text.indexOf(FIX) >= 0 && b.calls === 0, '2 运维带乱写账：拦、不进模型 ← calls=' + b.calls);
  const c = await run('o-sA', '集采分公司');
  ok(c.text.indexOf(FIX) >= 0 && c.calls === 0, '3 业务员带集采账：拦、不进模型 ← calls=' + c.calls);
  for (const bk of ['self', '', undefined]) { const d = await run('o-sA', bk); ok(d.text.indexOf(FIX) < 0 && d.calls > 0, '4 对照：业务员带 ' + JSON.stringify(bk) + ' 放行 ← calls=' + d.calls); }
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K); process.exit(K ? 1 : 0);
})().catch(e => { console.log('出错 ' + (e && e.stack || e)); process.exit(2); });
