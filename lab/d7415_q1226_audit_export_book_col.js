// d7415 · 问1226-05：单号自检导出明细带「账本」列（自营／集采分公司／物资贸易总部），云函数投影 stockOwner、行带 book。
// 反证：D7415_MUT=1 把三处改动各撤一处 → 必红。
'use strict';
const fs = require('fs'), path = require('path');
const R = path.resolve(__dirname, '..');
let api = fs.readFileSync(path.join(R, 'cloudfunctions/api/index.js'), 'utf8'), mine = fs.readFileSync(path.join(R, 'miniprogram/pages/mine/index.js'), 'utf8');
if (process.env.D7415_MUT) { api = api.replace("items: true, stockOwner: true } })).data;\n  var planAll", "items: true } })).data;\n  var planAll").replace("book: String(o.stockOwner || '') || '自营',", ''); mine = mine.replace("r.book || '', r.code", 'r.code'); }
let n = 0, bad = 0; const ok = (c, m) => { n++; if (!c) { bad++; console.log('  ❌ ' + m); } else console.log('  ✅ ' + m); };
const i0 = api.indexOf('async function actAuditDupCode'), seg = api.slice(i0, i0 + 9000);
ok(/items: true, stockOwner: true \} \}\)\)\.data;\s*var planAll/.test(seg), '自检读订单投影含 stockOwner');
ok(/book: String\(o\.stockOwner \|\| ''\) \|\| '自营'/.test(seg), '行带 book（空＝自营）');
ok(/var hdr = '账本\\tcode\\t/.test(mine), '导出表头第一列是账本');
ok(/tsvRows\.push\(\[r\.book \|\| '', r\.code,/.test(mine), '导出行第一格是 r.book');
ok(/fileName: '单号自检明细（含自营、集采、本部三本账）\.txt'/.test(mine), '文件名点明含三本账');
console.log('共 ' + n + ' 项，通过 ' + (n - bad) + '，失败 ' + bad); process.exit(bad ? 1 : 0);
