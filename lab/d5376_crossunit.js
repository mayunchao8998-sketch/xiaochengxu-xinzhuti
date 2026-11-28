// -*- coding: utf-8 -*-
// 问376：分公司领导点名问别的单位 → 进模型前程序硬拦（U10 固定句、模型零调用、不调工具）；本单位、公司领导、简称不误伤。
// 跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5376_crossunit.js [--bug]
// --bug：把硬拦关掉，本演练必须变红（反证）
'use strict';
const H = require('./aieval/harness.js'); const CU = require('./../cloudfunctions/ai/crossunit.js');
if (process.argv.includes('--bug')) CU.match = () => null;
let f = 0, n = 0; const ok = (k, c, w) => { n++; if (!c) { f++; console.log('❌ ' + k + (w ? '  ' + w : '')); } };
async function ask(who, q) {
  let calls = 0;
  const inner = async p => { calls++; return { text: '模型答', messages: p.messages.concat([{ role: 'assistant', content: '模型答' }]) }; };
  const r = await H.runOnce({ who, q, history: [] }, inner); return { calls, text: r.text, toolOut: r.toolOut || [] };
}
(async () => {
  for (const q of ['天津分公司本月出库多少吨', '看下天津分公司上周发了多少', '华东分公司的出库明细给我看下']) {
    const r = await ask('o-bE', q);
    ok('电商领导问别单位被拦：' + q, r.text === CU.TEXT && r.calls === 0 && !r.toolOut.length, r.text + ' 模型调用' + r.calls);
  }
  let r = await ask('o-bE', '电商分公司本月出库多少吨'); ok('问本单位不拦', r.calls > 0 && r.text !== CU.TEXT);
  r = await ask('o-bE', '本月出库多少吨'); ok('不点名不拦', r.calls > 0 && r.text !== CU.TEXT);
  r = await ask('o-bE', '贸易方面本月出库多少吨'); ok('只有简称不拦（交给工具侧按单位裁）', r.calls > 0 && r.text !== CU.TEXT);
  r = await ask('o-bT', '天津分公司本月出库多少吨'); ok('公司领导问天津不拦', r.calls > 0 && r.text !== CU.TEXT);
  console.log(f ? '❌ d5376 ' + f + '/' + n + ' 失败' : '✅ d5376 全过 ' + n + '/' + n); process.exit(f ? 1 : 0);
})();
