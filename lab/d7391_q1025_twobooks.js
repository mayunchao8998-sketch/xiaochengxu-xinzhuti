// -*- coding: utf-8 -*-
'use strict';
// d7391 问1025 贸易两账（云函数侧 api）：贸易分公司全岗＝自营＋本部两本账分开不合计；集采一律不给；业务经理仍 sales；空单位领导、集采、本部的人不变。
//   反证 MUT=1：把 twobooks.hqOk 撤成恒假，本部一本必须红（证明断言咬得住）。
const R = require('./d7365_q101_rec');
const { L, S, as, J, H, seed, ok, finish } = R;
const MUT = process.env.MUT === '1';
const TB = require('../cloudfunctions/api/twobooks.js');
if (MUT) { TB.tradeTwo = function () { return false; }; TB.hqOk = function () { return false; }; TB.bookOk = function () { return false; }; }   // 反证：把判据撤掉
const api = L.load(R.API);
(async () => {
  console.log('\n【d7391】问1025 贸易两账' + (MUT ? '（反证 M1）' : ''));
  const keysOf = async (oid) => { seed(); as(oid); let r; try { r = await api.main({ action: 'qBoot', books: 1 }); } catch (e) { r = { thrown: String(e.message) }; } const d = r && r.data !== undefined ? r.data : r; return d && Array.isArray(d.books) ? d.books.map(b => b.book).join('|') : '(无:' + JSON.stringify(d).slice(0, 60) + ')'; };
  const hq = TB.HQ_UNIT;
  const want = 'self|' + hq;
  if (!MUT) ok(TB.tradeTwo({ role: 'boss', orgUnit: '贸易分公司' }) && TB.tradeTwo({ role: 'sales', orgUnit: '贸易分公司' }), '贸易领导、业务经理都是两账人');
  if (!MUT) ok(!TB.tradeTwo({ role: 'boss', orgUnit: '' }) && !TB.tradeTwo({ role: 'boss', orgUnit: J }) && !TB.tradeTwo({ role: 'guest', orgUnit: '贸易分公司' }), '空单位领导、集采、客户不是两账人');
  if (!MUT) ok(TB.hqOk({ role: 'purchase', orgUnit: '贸易分公司' }, hq) && !TB.hqOk({ role: 'purchase', orgUnit: '贸易分公司' }, J) && !TB.hqOk({ role: 'purchase', orgUnit: '贸易分公司' }, ''), '贸易物采：本部可、集采不可、自营不在本部判据内');
  if (!MUT) ok(TB.bookOk({ role: 'sales', orgUnit: '贸易分公司' }, '') && TB.bookOk({ role: 'sales', orgUnit: '贸易分公司' }, hq) && !TB.bookOk({ role: 'sales', orgUnit: '贸易分公司' }, J), '业务经理：自营、本部两账，集采不可');
  for (const [oid, nm] of [['o-bb', '贸易领导'], ['o-sb', '贸易业务经理']]) {
    const k = await keysOf(oid);
    ok(k === want, nm + ' qBoot 只有自营＋本部两账、没有集采（实 ' + k + '）');
  }
  { const k = await keysOf('o-e0'); ok(!/物资贸易总部|集采/.test(k), '空单位领导没有两账（实 ' + k + '）'); }
  { const k = await keysOf('o-bj'); ok(!/self\|/.test(k) || !/贸易/.test(k), '集采领导账不变（实 ' + k + '）'); }
  { const k = await keysOf('o-gl'); ok(/集采/.test(k) && k.indexOf(hq) >= 0, '公司领导三账照旧（实 ' + k + '）'); }
  finish('d7391');
})();
