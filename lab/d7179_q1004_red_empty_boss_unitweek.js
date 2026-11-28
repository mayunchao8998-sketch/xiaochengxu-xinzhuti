// -*- coding: utf-8 -*-
// d7179 · 现红＝坐实缺陷「没填单位的老领导 qUnitWeek 拿到自营在库吨数」（问1004 丙1；裁定④空单位老领导不算公司领导、不跨账；问499 修补五「没填单位的领导不给自营吨数」）
//   现状：actQUnitWeek 只判 unitScope(me) 为真，没填单位的领导 unitScope 是空范围占位（真值），照样封一份周报，rem 里是自营各规格在库吨；
//         qStock／qLedger／qBoot 都有 emptyUnitBoss 这道闸，这里漏了。
//   反证：D7179_MUT=1 给 actQUnitWeek 补上 emptyUnitBoss 闸，应转绿
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D7179_MUT || 0);
const FA = path.join(ROOT, 'cloudfunctions/api/index.js'); const BAK = fs.readFileSync(FA, 'utf8');
process.on('exit', () => { if (MUT) fs.writeFileSync(FA, BAK); });
if (MUT === 1) { const a = "  if (!(me.role === 'boss' && unit) || csNoMoney(me)) return fail(NOPE_MSG);   // 2026-10-30 问199 戊7";
  if (BAK.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); }
  fs.writeFileSync(FA, BAK.replace(a, "  if (emptyUnitBoss(me)) return fail(NOPE_MSG);\n" + a)); }
const Q = require('./q452_fixture');
const { L, S, FAM, NAME, SPEC, TOK, reset, ok, finish, call } = Q;
const api = L.load('cloudfunctions/api/index.js', {});
(async () => {
  console.log('\n【d7179】现红＝坐实缺陷：没填单位的老领导 qUnitWeek 拿到自营在库吨' + (MUT ? '（反证 M' + MUT + '）' : ''));
  reset(); S.users.push({ _id: 'u-eb', _openid: 'o-eb', name: '人eb', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '' });
  const lg = console.log; console.log = () => {};
  const r = await call(api, 'o-eb', { action: 'qUnitWeek' }); console.log = lg;
  const s = JSON.stringify(r && r.data === undefined ? null : r && r.data);
  const seen = FAM.filter(o => s.indexOf(TOK[o]) >= 0 || s.indexOf(SPEC[o]) >= 0).map(o => NAME[o]);
  const i = s.indexOf(SPEC['']);
  ok(seen.length === 0, '没填单位的老领导 qUnitWeek 回包不带任何一本账的规格、单号' + (seen.length ? '　现状带：' + seen.join('、') + '　…' + s.slice(Math.max(0, i - 10), i + 70) : ''));
  // 正对照：贸易分公司领导照常拿得到本单位周报
  const r2 = await (async () => { console.log = () => {}; try { return await call(api, 'o-bb', { action: 'qUnitWeek' }); } finally { console.log = lg; } })();
  ok(r2 && r2.ok === true, '正对照：贸易分公司领导 qUnitWeek 照常给（' + JSON.stringify(r2).slice(0, 50) + '）');
  finish('d7179');
})();
