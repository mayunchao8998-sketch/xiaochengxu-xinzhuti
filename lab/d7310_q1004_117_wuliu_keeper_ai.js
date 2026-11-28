'use strict';
// -*- coding: utf-8 -*-
// d7310 · 问1004-117 → 问1085 改正：已撤单位（仓储物流分公司）的库管在 AI 取数入口的账本闸
//   问1085（用户 11-14 令）：分公司只认集采分公司、贸易分公司、物资贸易总部；仓储物流、电商、智慧物联、海南山晋已撤，不再有「共用库管三本都能」。已撤单位的库管只剩自营，点集采、本部一律固定句拒。
//   （问1004-117 旧期望「仓储物流库管与 api 一致放行三本」已作废，判据改成相反方向，更严。）
//   本演练：直接调 keeperBookDenied 三本账 ＋ 经 assistant.answer 的 getSales／getOutbound／getStock 固定句拒；对照：集采库管问本部必拒、自营仍放行。
//   反证 MUT_GATE=1：keeperBookDenied 改成对该库管全拒 → 自营断言必红；MUT_GATE=2：改成全放 → 拒断言必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, ok } = D;
const MUT = process.env.MUT_GATE === '1' || process.env.MUT_GATE === '2';
(async () => {
  D.seedAll();
  const base = S.users.find(u => u._openid === 'o-kt');
  S.users.push(Object.assign({}, base, { _openid: 'o-kw', orgUnit: '仓储物流分公司', name: '仓储物流库管' }));
  const bg = require(K.L.ROOT + '/cloudfunctions/ai/bookgate.js');
  if (process.env.MUT_GATE === '1') bg.keeperBookDenied = () => true;   // 反证：全拒 → 自营放行断言必红
  if (process.env.MUT_GATE === '2') bg.keeperBookDenied = () => false;   // 反证：全放（旧「共用库管」口径）→ 拒断言必红
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const REF = '这个单位的账你看不了，只能看本单位的。';
  const tc = async (id, tool, args) => {
    const me = Object.assign({}, S.users.find(u => u._openid === id)), def = asst.TOOLS[tool];
    try { return await asst.answer(me, def.intent, args || {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; }
  };
  const refused = r => !!r && r.refused === true && r.text === REF;
  const me = S.users.find(u => u._openid === 'o-kw');
  ok(bg.keeperBookDenied(me, '') === false, '已撤单位库管 keeperBookDenied 问自营账：不拒');
  for (const [nm, u] of [['集采', JC], ['本部', HQ]]) ok(bg.keeperBookDenied(me, u) === true, '已撤单位库管 keeperBookDenied 问' + nm + '账：拒（问1085）');
  for (const [nm, u] of [['集采', JC], ['本部', HQ]]) for (const t of ['getSales', 'getOutbound', 'getStock']) {
    const r = await tc('o-kw', t, { unit: u });
    ok(t === 'getSales' ? (!!r && r.refused === true) : refused(r), '已撤单位库管 问' + nm + '账 ' + t + '：固定句拒（问1085；getSales 是钱类，库管本就先被「没有权限」拦，同样算拒）');
  }
  ok(!refused(await tc('o-kw', 'getStock', {})), '已撤单位库管 不带单位问自营库存：放行');
  ok(refused(await tc('o-kj', 'getStock', { unit: HQ })), '对照：集采库管问本部账 getStock 仍固定句拒');
  K.finish('d7310' + (MUT ? '（反证 MUT_GATE=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
