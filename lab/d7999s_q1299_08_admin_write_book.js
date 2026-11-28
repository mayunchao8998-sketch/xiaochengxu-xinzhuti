// -*- coding: utf-8 -*-
// d7999s · 问1299-08：运维点名某本账做结算回填、发票核销，落在那本账，不再静默落自营；前端把当前账随写动作带上。反证：改回只 parse 放行必须变红。
const fs = require('fs');
const R = p => fs.readFileSync(__dirname + '/../' + p, 'utf8');
const ST = R('cloudfunctions/settle/index.js'), SF = R('miniprogram/utils/submitFlow.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const check = (st, sf) => [
  ['08a 运维点名集采／本部，各写动作都按那本账算', /else if \(_tu && _tu\.role === 'admin' && CONSIGN_UNITS_X\.indexOf\(String\(event\.book \|\| ''\)\) >= 0\) _csScope = String\(event\.book\);/.test(st) && !/_act === 'parse' && _tu && _tu\.role === 'admin'/.test(st)],
  ['08b 范围动作清单含回填、核销、撤销、发货表', /\['parse', 'apply', 'invoiceParse', 'invoiceApply', 'invoiceUnapply', 'invoiceOverdue', 'shipParse'\]/.test(st)],
  ['08c 前端写动作带当前账', /require\('\.\/curbook\.js'\)\.get\(\); if \(cb && cb !== 'self'\) data\.book = cb;/.test(sf)],
];
console.log('\n【d7999s 问1299-08 运维代办落所选账】');
check(ST, SF).forEach(x => ok(x[1], x[0]));
const muts = [
  ['退回只 parse 放行', () => [ST.replace("else if (_tu && _tu.role === 'admin' && CONSIGN_UNITS_X", "else if (_act === 'parse' && _tu && _tu.role === 'admin' && CONSIGN_UNITS_X"), SF]],
  ['写动作清单去掉核销', () => [ST.replace("'invoiceParse', 'invoiceApply', 'invoiceUnapply'", "'invoiceParse', 'invoiceUnapply'"), SF]],
  ['前端不带当前账', () => [ST, SF.replace("data.book = cb;", '')]],
];
muts.forEach(m => { const t = m[1](); const same = t[0] === ST && t[1] === SF; const n = same ? -1 : check(t[0], t[1]).filter(x => !x[1]).length; ok(n >= 1, '反证 ' + m[0] + '：变红 ' + n + ' 条'); });
console.log(bad ? '\n✗ d7999s 有失败 ' + bad : '\n✓ d7999s 全部通过');
process.exit(bad ? 1 : 0);
