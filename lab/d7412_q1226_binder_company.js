// -*- coding: utf-8 -*-
// 问1226：装订清单抬头照所导单位（集采、本部不再印山晋全称），反证各一。
const fs = require('fs'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/export/index.js'), 'utf8');
let bad = 0; const ok = (x, m) => { console.log((x ? '  ✅ ' : '  ❌ ') + m); if (!x) bad++; };
ok(/function sheetBinder\(calc, company\)/.test(src), 'sheetBinder 带 company 参数');
ok(/put\(0, 0, \(company \|\| SFC_COMPANY\) \+/.test(src), '装订清单标题取所导单位，空才用自营全称');
ok(/sheetBinder\(x\[0\], x\[1\]\)/.test(src), '运维分账本出：每页传该账本名');
ok(/sheetBinder\(calc, CSU\)/.test(src), '集采、本部四岗：传本单位名');
ok(!/put\(0, 0, SFC_COMPANY \+/.test(src), '反证：不得回到写死 SFC_COMPANY');
ok(!/sheetBinder\(calc\);/.test(src), '反证：不得回到不传单位');
console.log(bad ? '❌ d7412 ' + bad + ' 项不过' : '✅ d7412 全过'); process.exit(bad ? 1 : 0);
