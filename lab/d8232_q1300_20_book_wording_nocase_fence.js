// -*- coding: utf-8 -*-
'use strict';
// 演练 d8232（问1300-20）：①集采、本部账下 metrics 口径串不出「山晋国贸」「本公司」自营口径，山晋账照旧；漏斗、晨会稿不出自营口径
//   ②aitrade 角标计数：没有 caseId 的任务挂别账单据，也要过账闸（不因没有案例就整体跳过）
//   反证（不带 MUT 先跑正例，再子进程各撤一处必须以 1 退出）：1 metrics 口径不按账改写  2 角标计数遇无案例就整体跳过
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const cp = require('child_process'), path = require('path');
const LM = require('./lib_d313x');
const MUTS = {
  '1': ['cloudfunctions/ai/metrics.js', "return bk ? c.replace(", "return false ? c.replace("],
  '2': ['cloudfunctions/aitrade/inbox.js', "if (scanned < 0 && !cids.length && !rows.some(", "if (scanned < 0 && !cids.length) return; if (false && !rows.some("]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  if (!MUT) for (const m of Object.keys(MUTS)) { const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 120000 }); ok(r.status === 1, '反证 MUT=' + m + ' 必须红：退出码 ' + r.status); }
  require('./load');
  const A = require('../cloudfunctions/ai/assistant.js');
  const P = (id, st, w) => ({ _id: id, schemeCode: 'JH-' + id, status: st, totalWeight: w, planDate: '2026-10-10' });
  const env = { orders: async () => [], ordersAll: async () => [], plans: async () => [P('p1', 'approved', 10)], prices: async () => [] };
  const BAD = /山晋|本公司|自营/;
  for (const [nm, u] of [['集采', '集采分公司'], ['本部', '物资贸易总部']]) {
    const me = { role: 'boss', orgUnit: u };
    for (const id of ['stock_tons', 'credit_limit', 'mt_sale_occ']) {
      const r = await A.answer(me, 'queryMetric', { metric: id, detail: 'full' }, '2026-10-19', env);
      ok(!BAD.test(String(r && r.text)) && !BAD.test(String(r && r.caliber || '')), nm + ' ' + id + ' 口径不出自营说法：' + String(r && r.text).slice(0, 60));
    }
    const f = await A.answer(me, 'funnel', { from: '2026-10-01', to: '2026-10-19' }, '2026-10-19', env);
    ok(f && !BAD.test(String(f.text)), nm + ' 漏斗不出自营说法');
  }
  { const r = await A.answer({ role: 'boss', orgUnit: '公司领导' }, 'queryMetric', { metric: 'mt_sale_occ', detail: 'full' }, '2026-10-19', env);
    ok(/山晋国贸这本账/.test(String(r && r.text)), '山晋账（公司领导）月末试结口径照旧带「山晋国贸」：' + String(r && r.text).slice(-40)); }
  if (!MUT || MUT === '2') {
    const F = require('./aitrade/fixtures'), M = n => require(path.join(F.FN_DIR, n));
    const OU = require('../cloudfunctions/aitrade/runtime/orgunits.js'), JC = OU.CONSIGN_UNITS[0];
    F.fresh(); process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef';
    await M('store.js').upsertCase({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
      facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: 'x', currentFenPerTon: 380000 }, missing: ['quote'] }, scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }], needs: [{ taskKind: 'decide', role: 'boss' }] }, { cfg: F.S.ai_trade_config[0], users: F.S.users });
    const task = F.S.ai_trade_tasks.find(x => x.taskKind === 'decide');
    F.S.orders = (F.S.orders || []).concat([{ _id: 'O-SELF', stockOwner: '' }]);
    const b3 = (await M('auth.js').resolveActor('oT-B3')).actor;
    task.userId = 'U-B3'; task.role = 'boss'; task.recipientOrgUnit = JC; task.recipientScope = b3.scopeKey;
    task.linkedBusinessRefs = [{ kind: 'order', id: 'O-SELF' }]; delete task.caseId;   // 没有 caseId 的任务
    const l = await (F.as('oT-B3'), F.call({ action: 'tradeList' }));
    const c = l && l.data && l.data.counts;
    ok(l.ok && JSON.stringify(l.data.items || []).indexOf(task._id) < 0, '无 caseId 任务挂自营单：集采领导列表不出');
    ok(c && c.inbox === 0 && c.unread === 0, '无 caseId 任务挂自营单：角标不计（' + JSON.stringify(c) + '）');
  }
  console.log(bad ? 'd8232 有失败：' + bad : 'd8232 全部通过'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
