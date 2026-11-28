// -*- coding: utf-8 -*-
// 问1153：贸易分公司物采、库管、业务经理看板出「自营／本部」两段；集采不给；服务端只放本部
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
const js = fs.readFileSync(path.join(R, 'miniprogram/pages/stock/index.js'), 'utf8');
const BU = require(path.join(R, 'miniprogram/utils/bookunits.js'));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✓ ' : '  ✗ ') + m); if (!c) bad++; };
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
['purchase', 'keeper', 'sales'].forEach(r => ok(eq(BU.booksFor({ role: r, orgUnit: '贸易分公司' }), ['self', BU.HQ]), r + '：贸易分公司只有 自营＋本部，不含集采'));
ok(!BU.booksFor({ role: 'purchase', orgUnit: '贸易分公司' }).includes(BU.CS), '反证：不含集采');
ok(eq(BU.booksFor({ role: 'purchase', orgUnit: BU.CS }), ['self']) && eq(BU.booksFor({ role: 'sales', orgUnit: BU.HQ }), ['self']), '反证：集采、本部员工仍只一本，不出切换条');
ok(eq(BU.booksFor({ role: 'sales', orgUnit: '公司领导' }), ['self']), '反证：公司领导单位的业务经理不出切换条');
ok(/const _kb = \(r === 'keeper' \|\| r === 'purchase' \|\| r === 'sales'\) && _books\.length > 1/.test(js), '前端：物采、库管、业务经理按 booksFor 多于一本出切换条');
ok(!/const _kb = r === 'boss'/.test(js) && /\(_full \|\| _kb\) \? _books\.map/.test(js), '反证：_kb 不含 boss／客户，切换条沿用 bookTabs');
ok(/_uMe = _px \? \{ role: _px\.role, orgUnit: _px\.unit \}/.test(js), '代办：按被代办人的单位判（问416）');
// 服务端：三份镜像逐字同一份，tradeTwo 只放本部
const M = ['api', 'settle', 'export'].map(d => fs.readFileSync(path.join(R, 'cloudfunctions', d, 'twobooks.js'), 'utf8'));
ok(M[0] === M[1] && M[1] === M[2], 'twobooks.js 三份镜像逐字一致');
const TB = require(path.join(R, 'cloudfunctions/api/twobooks.js'));
['purchase', 'keeper', 'sales'].forEach(r => { const m = { role: r, orgUnit: '贸易分公司' }; ok(TB.tradeTwo(m) && TB.bookOk(m, '') && TB.bookOk(m, TB.HQ_UNIT) && !TB.bookOk(m, '集采分公司'), r + '：服务端放自营、本部，集采拒'); });
ok(!TB.tradeTwo({ role: 'sales', orgUnit: '集采分公司' }), '反证：集采分公司业务经理不是贸易两账');
const api = fs.readFileSync(path.join(R, 'cloudfunctions/api/index.js'), 'utf8');
ok(/TB\.tradeTwo\(me\) && b === TB\.HQ_UNIT/.test(api) && /if \(TB\.tradeTwo\(me0?\)\) return \['self', TB\.HQ_UNIT\]/.test(api), 'api：bookMe 只放本部、bookKeysOf 只给 自营＋本部');
console.log(bad ? '❌ d7986 有 ' + bad + ' 处不对' : 'd7986 全过 ' + 11 + ' 项'); process.exit(bad ? 1 : 0);
