// -*- coding: utf-8 -*-
// d7175 · 问1004-47 已修（原红）：「qUnitStockFixes 不认 unit、两家更正混列一页」（问1004 乙9；空单位老领导读寄存货实测被拒，已并进 d7172 绿）
//   运维、公司领导、杨晓锋档 qUnitStockFixes 点名集采：应只出集采的更正。现状：unitstock.js:208 没有按 e.unit 过滤（同文件 209 行 qUnitStockDiffs 有），两家混列。
//   修法：unitstock.js qUnitStockFixes 先验 e.unit 归属、再按 e.unit 过滤。
//   撤修反证：D7175_MUT=1 去掉 e.unit 过滤 → 必须转红
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7175_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/unitstock.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) { const a = "&&(e.unit===undefined||f.unit===e.unit)&&(me.role!=='keeper'||own(me,f.proposedBy))"; if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "&&(me.role!=='keeper'||own(me,f.proposedBy))")); }
const Q = require('./q452_fixture');
const { L, S, H, J, NAME, SPEC, TOK, reset, ok, finish, call } = Q;
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const api = L.load('cloudfunctions/api/index.js', {});
const US = require('../cloudfunctions/api/unitstock.js');
const COLS = ['unit_stock_bal', 'unit_stock_ledger', 'unit_stock_jobs', 'unit_stock_fixes', 'unit_stock_diffs'];
function seed() {
  reset();
  S.users.push(U('yx', 'boss', { orgUnit: '贸易分公司', bookAll: true }), U('bt', 'boss', { orgUnit: '公司领导' }), U('eb', 'boss', { orgUnit: '' }));
  COLS.forEach(c => { S[c] = []; });
  [J, H].forEach((u, i) => {
    const sk = 'SK' + i, sp = SPEC[u];
    S.unit_stock_bal.push({ _id: US.balId(u, sk), unit: u, specKey: sk, spec: sp, bookPieces: 100, book: 100, reservedPieces: 0, reserved: 0, inTransitPieces: 0, inTransit: 0, frozenPieces: 0, frozen: 0, ver: 1, heldBy: [] });
    S.unit_stock_ledger.push({ _id: 'ul' + i, unit: u, direction: 'in', spec: sp, pieces: 100, weight: 100 });
    S.unit_stock_jobs.push({ _id: 'uj' + i, code: 'DW-CK-' + TOK[u], unit: u, spec: sp, status: 'pending', kind: 'out', direction: 'out', items: [{ spec: sp, weight: 1, pieces: 1 }] });
    S.unit_stock_diffs.push({ _id: 'ud' + i, unit: u, spec: sp, status: 'open', diff: 1 });
    S.unit_stock_fixes.push({ _id: 'uf' + i, unit: u, spec: sp, status: 'pending' });
  });
}
const seen = r => { const s = JSON.stringify(r === undefined ? null : r); return [J, H].filter(u => s.indexOf(SPEC[u]) >= 0 || s.indexOf('DW-CK-' + TOK[u]) >= 0 || s.indexOf('"unit":"' + u + '"') >= 0); };
(async () => {
  console.log('\n【d7175】qUnitStockFixes 按单位分开' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const lg = console.log; const mute = () => { console.log = () => {}; console.error = () => {}; }; const unmute = () => { console.log = lg; };
  for (const [who, nm] of [['o-a', '运维'], ['o-bt', '公司领导'], ['o-yx', '杨晓锋档']]) {
    seed(); mute(); const r = await call(api, who, { action: 'qUnitStockFixes', unit: J }); unmute();
    const got = seen(r);
    ok(r && r.ok === true && got.length === 1 && got[0] === J, nm + ' qUnitStockFixes 点名集采只出集采的更正' + '　现状：出了 ' + (got.map(f => NAME[f]).join('、') || '空'));
  }
  finish('d7175');
})();
