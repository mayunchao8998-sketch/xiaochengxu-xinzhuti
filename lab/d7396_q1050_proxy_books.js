// -*- coding: utf-8 -*-
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d7396 问1050：运维代办（proxy）某员工时，看板 bookTabs 只出被代办人那几本账；不代办的运维仍是三本。
// 把 pages/stock/index.js 里从 `const _uMe` 到 bookTabs 那行的源码原样抽出来在沙箱里跑（不是只比文字），
// 反证：把取账岗位改回运维本人（{ role: r, … }）→ 代办库管时仍出三本，本演练必须红。只许加严。
const fs = require('fs'), path = require('path'), vm = require('vm');
const MP = path.join(__dirname, '..', 'miniprogram');
const js = fs.readFileSync(path.join(MP, 'pages/stock/index.js'), 'utf8');
const BU = require(path.join(MP, 'utils/bookunits.js'));
const OU = require(path.join(MP, 'utils/orgunits.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function cut(src) {
  const a = src.indexOf('const _uMe = '), e = src.indexOf('bookTabs:', a), z = src.indexOf('\n', e);
  return a > 0 && e > a ? src.slice(a, z) : '';
}
function run(src, r, me, px) {
  const set = {}; let allow = null;
  const sb = { r, _me: me, _px: px, _OU: OU, _BU: BU, CURBOOK: { setAllow: x => { allow = x; } }, set, self: { setData: o => Object.assign(set, o) } };
  vm.createContext(sb);
  vm.runInContext(cut(src).replace(/this\.setData/g, 'self.setData') + ';this.__ok=1', Object.assign(sb, {}), {});
  return { tabs: (set.bookTabs || []).map(t => t.k), allow };
}
const KEEP = { role: 'keeper', unit: '贸易分公司' }, ADMIN = { role: 'admin', orgUnit: '' };
function judge(src, tag) {
  const c = cut(src); if (!c) return { skip: true };
  const a = run(src, 'admin', ADMIN, KEEP), b = run(src, 'admin', ADMIN, null), s = run(src, 'admin', ADMIN, { role: 'keeper', unit: BU.CS });
  return { a, b, s };
}
const j = judge(js);
ok(!j.skip, '抽到 stock/index.js 里 _uMe→bookTabs 的源码段');
ok(eq(j.a.tabs, ['self', BU.HQ]) && eq(j.a.allow, ['self', BU.HQ]), '运维代办贸易分公司库管：bookTabs 只自营＋本部、不含集采（' + JSON.stringify(j.a.tabs) + '）');
ok(eq(j.b.tabs, ['self', BU.CS, BU.HQ]), '不代办的运维：三本（自营、集采、本部）');
ok(eq(j.s.tabs, ['self']), '运维代办集采员工：只一本');
// 反证：改回运维本人岗位 → 本判据必须红
const mut = js.replace(/_BU\.booksFor\(_uMe \? \{ role: _uMe\.role \|\| r, orgUnit: _uMe\.orgUnit \} : null\)/, "_BU.booksFor({ role: r, orgUnit: _uMe && _uMe.orgUnit })");
ok(mut !== js, '反证：造出「取运维本人岗位」的变体');
const jm = judge(mut);
ok(!eq(jm.a.tabs, ['self', BU.HQ]), '反证：变体下代办库管仍出三本（' + JSON.stringify(jm.a.tabs) + '）→ 本判据会红');
console.log(bad ? '❌ d7396 有 ' + bad + ' 处不对' : '✅ d7396 全过：运维代办按被代办人取账');
process.exit(bad ? 1 : 0);
