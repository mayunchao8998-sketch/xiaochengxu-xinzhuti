// -*- coding: utf-8 -*-
'use strict';
// 演练 d8233（问1298-03／问1300-07 遗留）：
//   ①ai/data.js 额度按账读：config(book)＝各账自己的 CONFIG 文档，没配的寄存账额度 0、不拿自营额度冒充；自营仍读 CONFIG
//   ②aitrade 角标计数：别账任务超过 200 条时，集采领导的角标也不带出别账的数（分页核到上限，没核到的当不可见）
//   反证（不带 MUT 先跑正例，再子进程各撤一处必须以 1 退出）：1 config 不按账读  3 角标只核最近一页（寄存账没配额度不得套自营额度的反证在 d5994 ③）
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const cp = require('child_process'), path = require('path');
const LM = require('./lib_d313x');
const MUTS = {
  '1': ['cloudfunctions/ai/data.js', "const id = fundDocId(book);", "const id = 'CONFIG';"],
  '3': ['cloudfunctions/aitrade/inbox.js', "for (let sk = 0; sk < TRIM_MAX; sk += 100) {", "for (let sk = 0; sk < 100; sk += 100) {"]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  if (!MUT) for (const m of Object.keys(MUTS)) { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 120000 }); ok(r.status === 1, '反证 ' + m + ' 必须红：退出码 ' + r.status); }
  require('./load');
  const S = require('./load').S || global.__S;
  const R = path.join(__dirname, '..');
  const data = require(path.join(R, 'cloudfunctions/ai/data.js'));
  const OU = require(path.join(R, 'cloudfunctions/aitrade/runtime/orgunits.js')), JC = OU.CONSIGN_UNITS[0], BU = OU.CONSIGN_UNITS[1];
  const F = require('./aitrade/fixtures'), M = n => require(path.join(F.FN_DIR, n));
  // ① 额度按账读
  F.fresh();
  F.S.millstock = [{ _id: 'CONFIG', fundLimit: 4800000 }, { _id: 'CONFIG#' + JC, fundLimit: 2000000 }];
  const c0 = await data.config(''), c1 = await data.config(JC), c2 = await data.config(BU);
  ok(c0.fundLimit === 4800000, '自营读 CONFIG：' + c0.fundLimit);
  ok(c1.fundLimit === 2000000, '集采读 CONFIG#集采：' + c1.fundLimit);
  ok(c2.fundLimit === undefined && data.fundLimitOf(c2, BU) === 0, '本部没配：额度 0，不拿自营冒充：' + data.fundLimitOf(c2, BU));
  ok(data.fundLimitOf(c0, '') === 4800000, '自营额度照旧');
  // ② 角标计数：250 条挂自营单的任务，集采领导角标不计
  process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef';
  await M('store.js').upsertCase({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
      facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: 'x', currentFenPerTon: 380000 }, missing: ['quote'] }, scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }], needs: [{ taskKind: 'decide', role: 'boss' }] }, { cfg: F.S.ai_trade_config[0], users: F.S.users });
  const base = F.S.ai_trade_tasks.find(x => x.taskKind === 'decide');
  const b3 = (await M('auth.js').resolveActor('oT-B3')).actor;
  F.S.orders = (F.S.orders || []).concat([{ _id: 'O-SELF', stockOwner: '' }]);
  F.S.ai_trade_tasks = [];
  for (let i = 0; i < 250; i++) {
    const k = Object.assign({}, base, { _id: 'T-' + i, userId: 'U-B3', role: 'boss', recipientOrgUnit: JC, recipientScope: b3.scopeKey, linkedBusinessRefs: [{ kind: 'order', id: 'O-SELF' }], updatedAt: 1000 + i });
    delete k.caseId; F.S.ai_trade_tasks.push(k);
  }
  F.as('oT-B3');
  const l = await F.call({ action: 'tradeList' });
  const c = l && l.data && l.data.counts;
  ok(l.ok && c && c.inbox === 0 && c.unread === 0, '250 条别账任务：角标不计（' + JSON.stringify(c) + '）');
  console.log(bad ? 'd8233 有失败：' + bad : 'd8233 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
