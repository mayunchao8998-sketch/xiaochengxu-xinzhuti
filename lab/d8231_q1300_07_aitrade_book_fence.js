// -*- coding: utf-8 -*-
'use strict';
// 演练 d8231（问1300-07 aitrade 侧）：任务详情只给任务所挂单据那本账有权的人；前端当前账对不上也拒。
//   反证（直接跑＝先跑正例，再子进程各撤一处必须以 1 退出）：1 detail.js 撤掉账闸调用  2 不比前端当前账  3 集采人也放行别账  4 站内信列表不滤别账任务  5 角标计数不裁别账任务
//   端到端三条路（真跑 index.main 的 tradeDetail／tradeList）：别账任务号直开、通知／站内信点进（列表不出＋点进拒）、分享链接带别账 book 打开，各一正一反
const cp = require('child_process'), path = require('path'), assert = require('assert');
const LM = require('./lib_d313x');
const MUTS = {
  '1': ['cloudfunctions/aitrade/detail.js', "if (await require('./bookfence').denied(", "if (false && await require('./bookfence').denied("],
  '2': ['cloudfunctions/aitrade/bookfence.js', "(cur !== null && b !== cur)", "false"],
  '4': ['cloudfunctions/aitrade/inbox.js', "await require('./bookfence').denied(actor, k, ev, store.biz)) hide", "false && await require('./bookfence').denied(actor, k, ev, store.biz)) hide"],
  '5': ['cloudfunctions/aitrade/inbox.js', "if (!bk[k._id] && (!c ||", "if (true || (!c ||"],
  '3': ['cloudfunctions/aitrade/bookfence.js', "if (OU.isConsignUnit(u)) return k === u;", "if (OU.isConsignUnit(u)) return true;"]
};
const MUT = String(process.env.MUT || '');
if (MUT) LM.mutate(MUTS);
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  if (!MUT) {
    for (const m of Object.keys(MUTS)) {
      const r = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { MUT: m }), encoding: 'utf8', timeout: 120000 });
      ok(r.status === 1, '反证 MUT=' + m + ' 必须红：退出码 ' + r.status);
    }
  }
  const BF = require('../cloudfunctions/aitrade/bookfence.js'), OU = require('../cloudfunctions/aitrade/runtime/orgunits.js');
  const JC = OU.CONSIGN_UNITS[0], HQ = OU.CONSIGN_UNITS[1];
  const docs = { orders: { 'o-self': {}, 'o-jc': { stockOwner: JC }, 'o-hq': { stockOwner: HQ } }, plans: { 'p-jc': { stockOwner: JC } } };
  const biz = { findOne: async (c, q) => docs[c][q._id] || null };
  const T = id => ({ linkedBusinessRefs: [{ kind: id[0] === 'p' ? 'plan' : 'order', id }] });
  const A = (role, orgUnit, x) => Object.assign({ role, orgUnit }, x || {});
  const den = (a, id, ev) => BF.denied(a, T(id), ev || {}, biz);
  ok(await den(A('purchase', JC), 'o-self'), '集采采购看自营单任务：拒');
  ok(await den(A('purchase', JC), 'o-hq'), '集采采购看本部单任务：拒');
  ok(await den(A('purchase', JC), 'p-jc') === false, '集采采购看集采计划任务：放');
  ok(await den(A('purchase', HQ), 'o-jc'), '本部采购看集采单任务：拒');
  ok(await den(A('purchase', ''), 'o-jc'), '自营采购看集采单任务：拒');
  ok(await den(A('purchase', '贸易分公司'), 'o-hq') === false, '贸易分公司看本部单：放（贸易两账）');
  ok(await den(A('purchase', '贸易分公司'), 'o-jc'), '贸易分公司看集采单：拒');
  ok(await den(A('admin', ''), 'o-jc') === false, '运维看集采单：放');
  ok(await den(A('boss', OU.TOP_UNIT), 'o-hq') === false, '公司领导看本部单：放');
  ok(await den(A('boss', '', { bookAll: true }), 'o-jc') === false, 'bookAll 领导看集采单：放');
  ok(await den(A('boss', ''), 'o-jc'), '普通领导看集采单：拒');
  ok(await den(A('boss', OU.TOP_UNIT), 'o-hq', { book: JC }), '领导有权但前端当前账是集采、单据是本部：拒');
  ok(await den(A('boss', OU.TOP_UNIT), 'o-hq', { book: HQ }) === false, '前端当前账＝单据账：放');
  ok(await den(A('admin', ''), 'o-self', { book: JC }), '运维在集采账下点自营单：拒');
  ok(await BF.denied(A('purchase', JC), { linkedBusinessRefs: [] }, {}, biz) === false, '没挂单据的任务：放');
  ok(await BF.denied(A('purchase', JC), T('o-gone'), {}, biz) === false, '挂的单据已不存在：不锁死任务');

  // ===== 端到端：真跑 aitrade 云函数（lab/aitrade 夹具）=====
  const F = require('./aitrade/fixtures'), M = n => require(path.join(F.FN_DIR, n));
  F.fresh(); process.env.AI_TRADE_SIGN_KEY = 'lab-only-sign-key-0123456789abcdef';
  await M('store.js').upsertCase({ type: 'OLD_STOCK_SALE', priorityClass: 'important', scopeKey: 'role:boss', specKey: 'HRB400E|16|12', primaryBusinessRef: 'MS-1', ownerScope: 'company', material: { i: 1 }, policyVersion: 'fx', configRev: 1, sourceManifest: [],
    facts: { trigger: { availableMilli: 20000, oldestDays: 45, ageLabel: 'x', currentFenPerTon: 380000 }, missing: ['quote'] }, scenarios: [{ id: 'sell_now', quantityMilli: 20000, saleFen: 7600000, grossFen: 600000, contributionFen: 591000 }],
    needs: [{ taskKind: 'decide', role: 'boss' }] }, { cfg: F.S.ai_trade_config[0], users: F.S.users });
  const task = F.S.ai_trade_tasks.find(x => x.taskKind === 'decide');
  F.S.orders = (F.S.orders || []).concat([{ _id: 'O-JC', stockOwner: JC }, { _id: 'O-SELF', stockOwner: '' }]);
  const b3 = (await M('auth.js').resolveActor('oT-B3')).actor;   // 集采分公司领导
  const toB3 = () => { task.userId = 'U-B3'; task.role = 'boss'; task.recipientOrgUnit = JC; task.recipientScope = b3.scopeKey; };
  const toB0 = () => { task.userId = 'U-B0'; task.recipientOrgUnit = '公司领导'; task.recipientScope = 'role:boss'; };
  const open = async (oid, ev) => { F.as(oid); return F.call(Object.assign({ action: 'tradeDetail', taskId: task._id }, ev || {})); };
  const refs = id => { task.linkedBusinessRefs = [{ kind: 'order', id }]; };
  console.log('端到端一、别账任务号直开');
  toB3(); refs('O-JC'); ok((await open('oT-B3')).ok === true, '集采领导开挂集采单的任务：能开（正）');
  refs('O-SELF'); { const r = await open('oT-B3'); ok(r.ok === false && r.code === 'TASK_NOT_FOUND', '集采领导开挂自营单的任务：拒「没有这条任务」（反）'); }
  toB0(); refs('O-JC'); ok((await open('oT-B0')).ok === true, '公司领导开挂集采单的任务：能开（正，三本账都有权）');
  console.log('端到端二、通知／站内信点进');
  toB3(); refs('O-JC'); { const l = await (F.as('oT-B3'), F.call({ action: 'tradeList' })); ok(l.ok && JSON.stringify(l.data).indexOf(task._id) >= 0, '站内信列表：集采领导看得到挂集采单的任务（正）'); }
  refs('O-SELF'); { const l = await (F.as('oT-B3'), F.call({ action: 'tradeList' })); ok(l.ok && JSON.stringify(l.data).indexOf(task._id) < 0, '站内信列表：挂自营单的任务不出（反）');
    const r = await open('oT-B3'); ok(r.ok === false && r.code === 'TASK_NOT_FOUND', '通知直接点进挂自营单的任务：拒（反）'); }
  console.log('端到端二补、角标计数（counts）与列表同一闸');
  { const cnt = async () => { const l = await (F.as('oT-B3'), F.call({ action: 'tradeList' })); return l && l.data && l.data.counts; };
    toB3(); refs('O-JC'); const c1 = await cnt(); ok(c1 && c1.inbox === 1 && c1.unread === 1, '挂集采单的任务：角标计 1（正；' + JSON.stringify(c1) + '）');
    refs('O-SELF'); const c2 = await cnt(); ok(c2 && c2.inbox === 0 && c2.unread === 0, '挂自营单的任务：角标不计（反；' + JSON.stringify(c2) + '）'); }
  console.log('外发订阅消息正文：只有固定标题＋时间，不带单位名、单号');
  { const ns = require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/aitrade/notify.js'), 'utf8');
    ok(/data\[tp\.fields\.title\] = \{ value: d\.remind === true \? '有新的盈利提醒' : '有新的经营任务' \}; data\[tp\.fields\.time\] = \{ value: bjText\(now\) \};/.test(ns) && (ns.match(/data\[tp\.fields\./g) || []).length === 2, '订阅消息 data 只有两项：固定标题、时间，没有单据字段'); }
  console.log('端到端三、分享链接打开（链接带当前账 book）');
  toB0(); refs('O-JC'); ok((await open('oT-B0', { book: JC })).ok === true, '链接带 book＝集采、任务单据集采：能开（正）');
  { const r = await open('oT-B0', { book: '本部' }); ok(r.ok === false && r.code === 'TASK_NOT_FOUND', '链接带 book＝本部、任务单据在集采：拒（反，有权也不跨账显示）'); }
  { const r = await open('oT-S2'); ok(r.ok === false, '别人拿到链接（非任务本人）：拒'); }
  const dsrc = require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/aitrade/detail.js'), 'utf8');
  ok(/\n\s*if \(await require\('\.\/bookfence'\)\.denied\(actor, task, ev, store\.biz\)\) return rejected\('TASK_NOT_FOUND'/.test(dsrc), 'detail.js 在读版本前真调了账闸（拒时按「没有这条任务」，不透露单据在哪家）');
  console.log('\n' + (bad ? 'd8231 有失败：' + bad : 'd8231 全部通过'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
