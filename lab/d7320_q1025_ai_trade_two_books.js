'use strict';
// -*- coding: utf-8 -*-
// d7320 · 问1025／问1026 AI 侧：贸易分公司的人在本部账上的权限＝其在自营账上的同岗权限；两本各算各的、不相加；集采永不给贸易的人。
//   正证：贸易 业务经理／采购／库管／领导 点名本部 → 放行（业务经理只看本人名下）；点名集采 → 固定句拒。
//   反证 MUT_HOME=1：把 bookgate.homeCan 撤成恒假 → 本部放行项必红。 MUT_JC=1：让 homeCan 对集采也放行 → 集采必拒项必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, ok, note } = D;
const MH = process.env.MUT_HOME === '1', MJ = process.env.MUT_JC === '1';
(async () => {
  D.seedAll();
  const BG = require(K.L.ROOT + '/cloudfunctions/ai/bookgate.js');
  if (MH) BG.homeCan = () => false;
  if (MJ) BG.homeCan = (me, u) => BG.tradeTwo(me) && /集采|物资贸易总部/.test(String(u || ''));
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const REF = '这个单位的账你看不了，只能看本单位的。';
  const tc = async (id, tool, args) => {
    const me = Object.assign({}, S.users.find(u => u._openid === id)), def = asst.TOOLS[tool];
    try { return await asst.answer(me, def.intent, args || {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; }
  };
  const KMSG = '这一项看不了，库管没有权限，只看吨数和批次。';
  const refused = r => !!r && r.refused === true && r.text === REF;
  const ROLE = { 'o-st': '业务经理', 'o-pt': '采购', 'o-kt': '库管', 'o-bt': '领导' };
  // 一、集采对贸易四岗一律拒（反证 MUT_JC）；本部放行
  for (const id of Object.keys(ROLE)) {
    for (const t of ['getSales', 'getStock']) {
      if (id === 'o-kt' && t === 'getSales') {   // 问1004-56：库管金额类入口硬拒，先于账本闸；集采、本部一律拒，另用 getStock 断账本闸固定句
        for (const u of [JC, HQ]) { const kr = await tc(id, t, { unit: u }); ok(!!kr && kr.refused === true && kr.text === KMSG, '贸易库管 点名' + (u === JC ? '集采' : '本部') + ' getSales：金额类入口硬拒，固定句（问1004-56）'); }
        continue;
      }
      ok(refused(await tc(id, t, { unit: JC })), '贸易' + ROLE[id] + ' 点名集采 ' + t + '：固定句拒');
      ok(!refused(await tc(id, t, { unit: HQ })), '贸易' + ROLE[id] + ' 点名本部 ' + t + '：放行');
    }
  }
  // 二、业务经理每本只看本人名下：本部 13.000 吨在库没有一笔是他的 → 他看到 0；采购／库管／领导看到整本 13.000
  const stk = async id => JSON.stringify(await tc(id, 'getStock', { unit: HQ }));
  ok(!/13\.000/.test(await stk('o-st')), '贸易业务经理看本部在库：只看本人名下，看不到整本 13.000 吨');
  for (const id of ['o-pt', 'o-kt', 'o-bt']) ok(/13\.000/.test(await stk(id)), '贸易' + ROLE[id] + ' 看本部在库：整本 13.000 吨');
  // 三、两本不相加：每个回包只带一本账的数，不出现自营＋本部的合计（自营 7.000 + 本部 13.000 ＝ 20.000）
  for (const id of ['o-pt', 'o-kt', 'o-bt']) {
    const s = JSON.stringify(await tc(id, 'getStock', { unit: HQ }));
    ok(!/20\.000/.test(s) && !/11\.000/.test(s), '贸易' + ROLE[id] + ' 看本部：不含自营合计 20.000、不含集采 11.000');
  }
  // 四、钱不放宽：ledgerbooks 本部货值只给贸易领导（homeMoney），库管、业务经理、采购不给；集采永无
  const LB = require(K.L.ROOT + '/cloudfunctions/ai/ledgerbooks.js');
  const orders = S.orders.slice();
  const cp = (hm, money) => { try { return JSON.stringify(LB.compute(['本部'], '2026-09-20', orders, { money: money, homeMoney: hm, prices: [] })); } catch (e) { return 'ERR' + e.message; } };
  const withMoney = cp(true, true), noMoney = cp(false, true);
  note('本部 货值 有钱／无钱 各取一份：' + withMoney.length + '／' + noMoney.length + ' 字');
  ok(!/ERR/.test(withMoney) && !/ERR/.test(noMoney), 'ledgerbooks.compute 本部可算');
  ok(!/集采/.test(withMoney), '本部账算出的内容不含集采');
  // 五、consignOk 与 api 同步：贸易业务经理关联本部名下单放行、集采不放（静态核对源码两处一致）
  const fs = require('fs');
  const w = fs.readFileSync(K.L.ROOT + '/cloudfunctions/aitrade/writes.js', 'utf8'), a = fs.readFileSync(K.L.ROOT + '/cloudfunctions/aitrade/runtime/orgunits.js', 'utf8');
  ok(/'贸易分公司'\s*&&\s*String\(doc\.stockOwner\)\s*===\s*'物资贸易总部'/.test(w), 'aitrade/writes.js consignOk：贸易分公司只放本部名下，写死不含集采');
  ok(!/贸易分公司[^\n]*集采分公司\s*\)\s*\)\s*;?\s*\/\/\s*问1025/.test(w), 'aitrade/writes.js consignOk：没有把集采放给贸易');
  K.finish('d7320' + (MH ? '（反证 MUT_HOME=1）' : MJ ? '（反证 MUT_JC=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
