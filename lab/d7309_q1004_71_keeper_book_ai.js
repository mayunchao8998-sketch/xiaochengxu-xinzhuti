'use strict';
// -*- coding: utf-8 -*-
// d7309 · 问1004-71：库管按注册单位的账本闸进 AI 取数（getSales／getOutbound／getStock 点名账本 unit）
//   矩阵（问1018，同 api keeperBookDenied）：共用库管 o-k0 三本都放（问1004-116 起与 api 一致）；贸易库管 o-kt 自营＋本部、不碰集采；集采库管 o-kj 只集采；本部库管 o-kh 只本部。
//   反证 MUT_GATE=1：撤掉 tools239.unitAllowed 里的库管账本闸 → 贸易库管问集采必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, KMAT, ok, SPEC } = D;
const MUT = process.env.MUT_GATE === '1';
(async () => {
  D.seedAll();
  if (MUT) { const m = require(K.L.ROOT + '/cloudfunctions/ai/bookgate.js'); m.keeperBookDenied = () => false; require(K.L.ROOT + '/cloudfunctions/ai/data.js').keeperMay = () => true; }   // 现行代码里 keeperMay 是第二道闸；两道一起撤才算「撤掉库管账本闸」
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const REF = '这个单位的账你看不了，只能看本单位的。';
  const tc = async (id, tool, args) => {
    const me = Object.assign({}, S.users.find(u => u._openid === id)), def = asst.TOOLS[tool];
    try { return await asst.answer(me, def.intent, args || {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; }
  };
  const KMSG = '这一项看不了，库管没有权限，只看吨数和批次。';
  const refused = r => !!r && r.refused === true && r.text === REF;
  // 共用库管 o-k0（没填单位）：问1004-116 起与 api 矩阵一致，三本都能，一并按 KMAT 断言
  for (const [id, books] of Object.entries(KMAT)) {
    for (const [nm, u] of [['集采', JC], ['本部', HQ]]) {
      const can = books.indexOf(u) >= 0;
      for (const t of ['getSales', 'getOutbound', 'getStock']) {
        const r = await tc(id, t, { unit: u });
        if (t === 'getSales') { ok(!!r && r.refused === true && r.text === KMSG, id + ' 问' + nm + '账 getSales：库管金额类入口硬拒，固定句（矩阵内外一律拒；问1004-56）（实 ' + JSON.stringify(r).slice(0, 60) + '）'); continue; }
        ok(can ? !refused(r) : refused(r), id + ' 问' + nm + '账 ' + t + (can ? '：矩阵内，放行' : '：矩阵外，固定句拒') + '（实 ' + JSON.stringify(r).slice(0, 60) + '）');
      }
    }
  }
  K.finish('d7309' + (MUT ? '（反证 MUT_GATE=1）' : ''));
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
