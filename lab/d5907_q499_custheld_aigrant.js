// -*- coding: utf-8 -*-
// d5907 · 问499 复查7、复查9
//   7：qCustHeld（仓库占用，客户存货合计吨）——客户存货台账是山晋自营的账，本部、集采的库管／物采／领导只得本单位（无则 0），自营的库管照给。
//   9：AI 侧 ownerscope.granted 不合并经理授予的 unitStockReadUnits——自营业务经理（名单内）被授予集采读权限，问 AI 集采库存、本部库存都拒。
// 反证：D5907_MUT=1 撤掉 qCustHeld 的本部判断；2 撤掉 granted 的排除。末行「结果：…」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5907_MUT || 0);
const IDX = path.join(ROOT, 'cloudfunctions/api/index.js'), OSF = path.join(ROOT, 'cloudfunctions/ai/ownerscope.js');
const BAK = { [IDX]: fs.readFileSync(IDX, 'utf8'), [OSF]: fs.readFileSync(OSF, 'utf8') };
process.on('exit', () => { if (MUT) Object.keys(BAK).forEach(f => fs.writeFileSync(f, BAK[f])); });
function swap(f, a, b) { const s = BAK[f]; if (s.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(2); } fs.writeFileSync(f, s.replace(a, b)); }
if (MUT === 1) swap(IDX, 'const csHeld = !!consignUnitOf(me);', "const csHeld = consignUnitOf(me) === require('./orgunits.js').CS_UNIT;");
if (MUT === 2) swap(OSF, "const src = [].concat(me && me.orgUnit, (me && me.unitStockSubmitUnits) || []);", "const src = [].concat(me && me.orgUnit, (me && me.unitStockReadUnits) || [], (me && me.unitStockSubmitUnits) || []);");
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BB = '物资贸易总部';
(async () => {
  console.log('\n【d5907】问499 复查7（qCustHeld）／复查9（AI 授权不带读库存）' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // ---- 复查7
  const C = require('./v15chain');
  const { call, seed } = C;
  seed(s => {
    s.customer_stock_ledger = [{ _id: 'cl1', customerOpenid: 'FAKE_guest', direction: 'in', spec: 'Φ25', pieces: 3, weight: 5 }];
    s.switches = [{ _id: 'newGate', open: true }];
    [['BBk', 'keeper', BB], ['BBp', 'purchase', BB], ['BBb', 'boss', BB], ['JCk', 'keeper', JC], ['JCp', 'purchase', JC], ['JCb', 'boss', JC]].forEach((d, i) => {
      const oid = 'FAKE_' + d[0];
      s.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] });
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (60 + i);
    });
  });
  let skew = 0; const now0 = Date.now;
  const held = async who => { skew += 21000; Date.now = () => now0() + skew; try { const r = await call(who, { action: 'qCustHeld' }); return r; } finally { Date.now = now0; } };
  const r0 = await held('FAKE_keeper');
  ok(r0.ok && r0.data.weight === 5, '自营库管：照给 5 吨：' + (r0.ok ? r0.data.weight : r0.msg));
  for (const who of ['BBk', 'BBp', 'BBb', 'JCk', 'JCp', 'JCb']) {
    const r = await held('FAKE_' + who);
    ok(r.ok && r.data.weight === 0 && r.data.bySpec.length === 0, who + '：只得本单位（无则 0），不读自营客户存货：' + (r.ok ? r.data.weight : r.msg));
  }
  // ---- 复查9
  const F = require('./q452_ai_fixture');
  const { H, J, reset, meOf, books, fresh, as, S } = F;
  reset();
  const REFUSE = '这个单位的账你看不了，只能看本单位的。';
  const ai = fresh('cloudfunctions/ai/index.js');
  const a = require.cache[path.join(ROOT, 'cloudfunctions/ai/assistant.js')].exports;
  const run = async (id, intent, unit, granted) => {
    const me = Object.assign({}, meOf(id), granted || {}); as(me._openid);
    const env = Object.assign({}, ai._t.envLazy(me), { topStaff: async () => true });   // 名单内（杨晓锋档）
    try { return await a.answer(me, intent, { unit }, '2026-11-02', env); } catch (e) { return { text: 'THROW ' + e.message, table: [] }; }
  };
  // 2026-11-15 问1081-45（二类）：按问1025／问1026（AI 侧 60576045a，审核裁 11-13「贸易人本部权限同自营」）重钉——自营（贸易分公司）业务经理、物采问本部库存放行、只取本部账；
  //   问集采库存仍一律拒（有无经理授权都拒、不泄记号）；授权（集采、本部读权）不扩大放行面：授权后问本部也只取本部账、不带集采账。
  const HQN = '物资贸易总部账';
  for (const [u, tok] of [[J, '集采'], [H, '本部']]) {
    const base = await run('sb', 'stock', u);
    const g = await run('sb', 'stock', u, { unitStockReadUnits: [J, H] });
    const g2 = await run('pb', 'stock', u, { unitStockReadUnits: [J, H] });
    if (u === J) {
      ok(base.refused === true && base.text === REFUSE, '名单内自营业务经理，没有授权：问' + tok + '库存 → 拒');
      ok(g.refused === true && g.text === REFUSE && books(g).length === 0, '被经理授予集采、本部读库存权限：问' + tok + '库存 → 仍拒，不泄别家记号（实：' + String(g.text).slice(0, 24) + '）');
      ok(g2.refused === true && g2.text === REFUSE, '同样授权的自营物采：问' + tok + '库存 → 仍拒');
    } else {
      const only = x => !x.refused && String(x.text).indexOf(HQN) >= 0 && String(x.text).indexOf('集采') < 0 && books(x).filter(n => n !== '本部').length === 0;
      ok(only(base), '名单内自营业务经理：问' + tok + '库存 → 放行且只取本部账（问1025）');
      ok(only(g), '被授予集采、本部读权限的自营业务经理：问' + tok + '库存 → 只取本部账，不带集采');
      ok(only(g2), '同样授权的自营物采：问' + tok + '库存 → 只取本部账，不带集采');
    }
  }
  const own = await run('sj', 'stock', J);
  ok(!own.refused && books(own).length === 1 && books(own)[0] === '集采', '对照：集采业务经理问本单位库存 → 照给集采账（实：' + books(own).join('、') + '）');
  const OS = require('../cloudfunctions/ai/ownerscope.js');
  ok(OS.allowed({ role: 'sales', orgUnit: '贸易分公司', unitStockReadUnits: [J] }, J) === false, 'ownerscope.allowed：读库存授权不算');
  ok(OS.allowed({ role: 'sales', orgUnit: '贸易分公司', unitStockSubmitUnits: [J] }, J) === false, '问1232-07 重钉（问1305-133）：ownerscope.allowed 先过按人账表，贸易业务经理的提计划授权也越不过集采账');
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
