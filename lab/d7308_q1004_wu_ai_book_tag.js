'use strict';
// -*- coding: utf-8 -*-
// d7308 · 问1004-60 AI 半边：getStock 工具回包标「实际给的哪本账」（data.bookShown：集采分公司／物资贸易总部／self＝自营）和 data.bookCan（跨账资格）。
//   只验工具输出，不调模型。反证：撤掉 assistant.js 里 bkTag（git 反向补丁）→ 必红。
const D = require('./d7300_q1004_wu_common');
const { K, S, JC, HQ, TR, FAM, NAME, SALES, BOSS, ACC, SPEC, ok, note } = D;
(async () => {
  const LOG = console.log;
  const env = K.load([]);
  D.seedAll();
  const ai = K.L.load('cloudfunctions/ai/index.js', { replace: [{ from: 'function envLazy(me) {', to: 'module.exports.__envLazy = envLazy;\nfunction envLazy(me) {' }] });
  const asst = require(K.L.ROOT + '/cloudfunctions/ai/assistant.js');
  const tc = async (id, args) => {
    const me = Object.assign({}, S.users.find(u => u._openid === id));
    try { return await asst.answer(me, asst.TOOLS.getStock.intent, args || {}, '2026-09-20', ai.__envLazy(me)); } catch (e) { return { thrown: String(e && e.message || e) }; }
  };
  const d = r => (r && r.data) || {};
  const want = new Proxy({}, { get: (_, b) => (b === '' || b === TR) ? 'self' : b });
  for (const b of FAM) {
    const r = await tc(BOSS[b], {}); console.log = LOG;
    ok(d(r).bookShown === want[b], NAME[b] + '领导问库存：bookShown＝' + want[b] + '（实得 ' + d(r).bookShown + '）');
    ok(d(r).bookCan === false, NAME[b] + '领导：bookCan＝false（实得 ' + d(r).bookCan + '）');
    const s = await tc(SALES[b], { spec: SPEC }); console.log = LOG;
    ok(d(s).bookShown === want[b], NAME[b] + '业务经理问库存：bookShown＝' + want[b] + '（实得 ' + d(s).bookShown + '）');
  }
  for (const id of [ACC.topBoss, ACC.yang]) {
    const r = await tc(id, {}); console.log = LOG;
    ok(d(r).bookCan === true && !!d(r).bookShown, id + ' 跨账领导：bookCan＝true、bookShown 非空（实得 ' + d(r).bookShown + '）');
  }
  note('没验到：AI 模型自由回答里是否口头说出账本名（本演练只验工具回包字段）；其他读类工具（getHolding、getStockValue 等）的账本标记');
  K.finish('d7308');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
