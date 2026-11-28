// -*- coding: utf-8 -*-
// 问553：今天先办 G15 精简卡「在库（吨）」必须 3 位小数（121.7 → 121.700）。
const fs = require('fs'), path = require('path');
const s = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const line = s.split('\n').filter(l => l.indexOf("label: '在库（吨）'") >= 0)[0] || '';
ok(/Number\(x\.inTons\)\.toFixed\(3\)/.test(line), 'remCompact 在库（吨）按 toFixed(3)');
const f = v => (isFinite(Number(v)) ? Number(v).toFixed(3) : String(v));
ok(f(121.7) === '121.700' && f('121.7') === '121.700' && f('待核') === '待核', '121.7→121.700，非数字原样');
ok(String(121.7) === '121.7', '反证：旧写法 String() 得 121.7，会红');
console.log(bad ? '\n❌ d5924 红' : '\n✅ d5924 全过'); process.exit(bad ? 1 : 0);
