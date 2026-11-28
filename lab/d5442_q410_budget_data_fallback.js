// -*- coding: utf-8 -*-
// 问410：模型整理超时但工具已查到数时，用工具的话作答，不报「AI 连不上」；有拒绝结果的不走这条
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/ai/index.js'), 'utf8');
let bad = 0; const ck = (n, ok) => { console.log((ok ? '  ✅ ' : '  ❌ ') + n); if (!ok) bad++; };
const i = src.indexOf("ctx.routed = 'data:budget-fallback'");
const blk = i < 0 ? '' : src.slice(src.lastIndexOf('// 问410', i), i + 400);
ck('有预算用尽后的数据兜底', i > 0);
ck('只在 LLM_BUDGET 才走', /err\.code === 'LLM_BUDGET'/.test(blk));
ck('有拒绝结果不走（越权不外泄）', /!outs\.some\(o => o\.denied\)/.test(blk));
ck('只取无错、有文字、带数的工具结果', /!o\.result\.error/.test(blk) && /\\d/.test(blk));
ck('兜底排在 AIDOWN 之前', i < src.indexOf("throw e2;   // ③"));
console.log(bad ? 'd5442 ❌' : 'd5442：全绿'); process.exit(bad ? 1 : 0);
