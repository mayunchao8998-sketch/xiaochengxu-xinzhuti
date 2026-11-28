'use strict';
// -*- coding: utf-8 -*-
// d7312 · 问1004-106（B07 分诊：选错工具层）：工具目录（toolsel.CATALOG）里 getBizSummary 不许自称管「毛利」，
//   要把问毛利、利润的指向 getMargin（跟 assistant.js 里 getBizSummary 的工具说明「问毛利、赚亏、利润一律用 getMargin」一致）。
//   反证：把目录行改回「…进出销毛利总览」→ 红。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const SEL = require(path.join(root, 'cloudfunctions/ai/toolsel.js'));
const asrc = fs.readFileSync(path.join(root, 'cloudfunctions/ai/assistant.js'), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) bad++; console.log((c ? '  ✓ ' : '  ❌ ') + m); };
const line = String(SEL.CATALOG.getBizSummary || '');
ok(!/毛利|利润/.test(line.replace(/问毛利、利润用 getMargin/, '')), '目录里 getBizSummary 不自称管毛利／利润（实得 ' + line + '）');
ok(/getMargin/.test(line), '目录里 getBizSummary 把毛利、利润指向 getMargin');
ok(/问毛利、赚亏、利润一律用 getMargin/.test(asrc), '工具说明里仍是「问毛利、赚亏、利润一律用 getMargin」（目录与说明同口径）');
ok(!!SEL.CATALOG.getMargin && /毛利/.test(SEL.CATALOG.getMargin), '目录里 getMargin 管毛利');
console.log(bad ? '\nd7312 未通过：' + bad + ' 项失败，' + (n - bad) + ' 项通过' : '\nd7312 全部通过：' + n + ' 项');
process.exit(bad ? 1 : 0);
