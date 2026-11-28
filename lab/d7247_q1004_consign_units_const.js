// -*- coding: utf-8 -*-
// d7247 · 问1004-35：业务文件不手写「集采分公司、物资贸易总部」两个一串的单位名，一律走 orgunits.CONSIGN_UNITS；各常量值与它一致
'use strict';
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
console.log('\n【d7247】CONSIGN_UNITS 单一来源');
const files = ['api/index.js', 'api/arcalc.js', 'export/arcalc.js', 'ai/whfilter.js', 'ai/solvehook239.js'];
const RE = /['"]集采分公司['"]\s*,\s*['"]物资贸易总部['"]/;
files.forEach(f => { const s = fs.readFileSync(path.join(root, 'cloudfunctions', f), 'utf8'); ok(!RE.test(s), f + ' 不手写两家单位名串'); });
const OU = require(path.join(root, 'cloudfunctions/api/orgunits.js'));
ok(OU.CONSIGN_UNITS.join() === '集采分公司,物资贸易总部', 'CONSIGN_UNITS 值未变');
ok(require(path.join(root, 'cloudfunctions/ai/whfilter.js')).CONSIGN.join() === OU.CONSIGN_UNITS.join(), 'whfilter.CONSIGN 同值');
console.log(bad ? '\nd7247 未通过：' + bad + ' 项失败' : '\nd7247 全部通过');
process.exit(bad ? 1 : 0);
