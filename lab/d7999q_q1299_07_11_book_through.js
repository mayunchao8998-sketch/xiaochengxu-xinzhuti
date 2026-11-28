// -*- coding: utf-8 -*-
// d7999q · 问1299-07／11：库存导出的成本、库龄列按本账；提醒取数（liveInquiries／companyInput／liveSpecs）把当前账一路传到 stockLayers；回退必须变红。
const fs = require('fs');
const R = p => fs.readFileSync(__dirname + '/../cloudfunctions/' + p, 'utf8');
const EXP = R('export/index.js'), RS = R('api/remind_stock.js'), API = R('api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const check = (e, r, a) => [
  ['07a 库存导出池按本账（CSU）取单', /const bkx = CSU \|\| '';/.test(e) && /String\(o\.stockOwner \|\| ''\) === bkx/.test(e)],
  ['07b 库存导出出层带账', /PRICE\.stockLayers\(own, await loadPrices\(\), undefined, bkx\)/.test(e)],
  ['07c 不再只取无货主单', !/filter\(function \(o\) \{ return o && !o\.stockOwner; \}\);\s*\n\s*bookPool/.test(e)],
  ['11a liveInquiries 带账', /function liveInquiries\(orders, plans, prices, asOf, todayNo, book\)/.test(r)],
  ['11b companyInput 带账并传给 liveSpecs', /liveSpecs\(orders, prices, asOf, book\)/.test(r)],
  ['11c api 调 companyInput 传本账', /RS\.companyInput\(orders, undefined, prices, today, todayNo, bookOfMe\(me\)\)/.test(a)],
];
console.log('\n【d7999q 问1299-07／11 导出与提醒取数按账】');
check(EXP, RS, API).forEach(x => ok(x[1], x[0]));
const muts = [
  ['导出池退回无货主', () => [EXP.replace("String(o.stockOwner || '') === bkx", '!o.stockOwner'), RS, API]],
  ['导出出层去账', () => [EXP.replace('undefined, bkx)', 'undefined)'), RS, API]],
  ['liveSpecs 去账', () => [EXP, RS.split('liveSpecs(orders, prices, asOf, book)').join('liveSpecs(orders, prices, asOf)'), API]],
  ['companyInput 调用去账', () => [EXP, RS, API.replace(', todayNo, bookOfMe(me))', ', todayNo)')]],
];
muts.forEach(m => { const t = m[1](); const n = (t[0] === EXP && t[1] === RS && t[2] === API) ? -1 : check(t[0], t[1], t[2]).filter(x => !x[1]).length; ok(n >= 1, '反证 ' + m[0] + '：变红 ' + n + ' 条'); });
console.log(bad ? '\n✗ d7999q 有失败 ' + bad : '\n✓ d7999q 全部通过');
process.exit(bad ? 1 : 0);
