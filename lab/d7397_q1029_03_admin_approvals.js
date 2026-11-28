// -*- coding: utf-8 -*-
// d7397 · 问1029-03：AI 取数 scopedPlans（getApprovals 的计划来源，ai/index.js env.plans）——运维照问353 看全部单位，
//   集采／本部货主计划不滤；非运维三本账隔离（问200）照旧：贸易领导看不到集采、本部货主计划，集采领导看不到自营、本部。
//   反证：用 load replace 把修复撤回（运维也滤两单位） → 运维取不到集采待批，本探针必须红。
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const Q = require('./q452_fixture');
const { L, S, reset, ok, finish } = Q;
const FIX = "((allUnits === true && me.role === 'admin') || !require('./orgunits.js').isConsignUnit(p && p.stockOwner))";
const OLD = "!require('./orgunits.js').isConsignUnit(p && p.stockOwner)";
const me = id => S.users.find(u => u._openid === id);
const codes = rows => (rows || []).map(p => p.schemeCode);
(async () => {
  console.log('\n【d7397】问1029-03 运维 AI 待批看得到集采／本部计划');
  reset();
  const D = L.load('cloudfunctions/ai/data.js', {});
  const a = codes(await D.scopedPlans(me('o-a'), false, true));
  ['PLZZS', 'PLZZJ', 'PLZZH'].forEach(c => ok(a.indexOf(c) >= 0, '运维 scopedPlans 含 ' + c));
  // 自营汇总口径（占用、待办合计）：运维默认 scopedPlans 仍只算自营，集采／本部不并入（审核裁）
  const a0 = codes(await D.scopedPlans(me('o-a')));
  ok(a0.indexOf('PLZZJ') < 0 && a0.indexOf('PLZZH') < 0, '运维默认 scopedPlans（自营汇总）不含集采／本部计划');
  const bb = codes(await D.scopedPlans(me('o-bb')));
  ok(bb.indexOf('PLZZS') >= 0, '贸易领导含自营 PLZZS');
  ok(bb.indexOf('PLZZJ') < 0 && bb.indexOf('PLZZH') < 0, '贸易领导不含集采／本部货主计划（隔离不松）');
  const bj = codes(await D.scopedPlans(me('o-bj')));
  ok(bj.indexOf('PLZZS') < 0 && bj.indexOf('PLZZH') < 0, '集采领导不含自营／本部计划');
  const sb = codes(await D.scopedPlans(me('o-sb')));
  ok(sb.indexOf('PLZZJ') < 0 && sb.indexOf('PLZZH') < 0, '贸易业务经理不含集采／本部计划');
  const kb = codes(await D.scopedPlans(me('o-kb')));
  ok(kb.indexOf('PLZZJ') < 0 && kb.indexOf('PLZZH') < 0, '贸易库管不含集采／本部计划');
  // getApprovals：运维「待审批计划」含集采／本部，「待导出提货单」等自营合计不混入
  { reset();
    const T = L.load('cloudfunctions/ai/tools2.js', {}); const DD = L.load('cloudfunctions/ai/data.js', {}); const adm = me('o-a');
    const env = { plans: () => DD.scopedPlans(adm), plansAll: () => DD.scopedPlans(adm, false, true), orders: async () => [] };
    const r = await T.ANSWER.approvals(adm, {}, '2026-11-13', env); const row = k => (r.data.items.find(x => x.k === k) || { codes: [] }).codes;
    const pj = row('待审批计划·集采分公司（寄存账）'), ph = row('待审批计划·物资贸易总部（寄存账）'), pz = row('待审批计划·自营账'), pend = pz.concat(pj, ph), exp = row('待导出提货单');
    console.log('  待审批计划', pend.join(','), '| 待导出', exp.join(','));
    ok(pj.indexOf('PLZZJ') >= 0 && ph.indexOf('PLZZH') >= 0 && pz.indexOf('PLZZJ') < 0 && pz.indexOf('PLZZH') < 0 && pj.indexOf('PLZZH') < 0 && ph.indexOf('PLZZJ') < 0, '运维待审批计划按三本账分行：集采只在集采行、本部只在本部行、自营行不含两者');
    ok(exp.indexOf('PLZZJ') < 0 && exp.indexOf('PLZZH') < 0, '运维待导出提货单（自营合计）不含集采／本部'); }
  // 问1029-18：补「已批未导出」夹具——三本账各一张 approved、未导出，把运维「待导出提货单」不含集采／本部坐实（上面 pending 夹具下该行本来就空，判据偏弱）
  { reset();
    S.plans.forEach(p => { p.status = 'approved'; p.exported = false; });
    const T = L.load('cloudfunctions/ai/tools2.js', {}); const DD = L.load('cloudfunctions/ai/data.js', {}); const adm = me('o-a');
    const env = { plans: () => DD.scopedPlans(adm), plansAll: () => DD.scopedPlans(adm, false, true), orders: async () => [] };
    const r = await T.ANSWER.approvals(adm, {}, '2026-11-13', env); const exp = (r.data.items.find(x => x.k === '待导出提货单') || { codes: [] }).codes;
    console.log('  已批未导出夹具：待导出', exp.join(','));
    ok(exp.indexOf('PLZZS') >= 0, '夹具有效：运维待导出含自营已批未导出 PLZZS');
    ok(exp.indexOf('PLZZJ') < 0 && exp.indexOf('PLZZH') < 0, '已批未导出夹具下：运维待导出提货单不含集采／本部（自营合计只算自营）');
    // 反证：待导出改读全单位计划 → 集采／本部混进来，本判据必须红
    reset(); S.plans.forEach(p => { p.status = 'approved'; p.exported = false; });
    const TM = L.load('cloudfunctions/ai/tools2.js', { replace: [{ from: "add('待导出提货单', pls.filter(", to: "add('待导出提货单', (await env.plansAll()).filter(" }] });
    const DM = L.load('cloudfunctions/ai/data.js', {});
    const envM = { plans: () => DM.scopedPlans(adm), plansAll: () => DM.scopedPlans(adm, false, true), orders: async () => [] };
    const rm = await TM.ANSWER.approvals(adm, {}, '2026-11-13', envM); const em = (rm.data.items.find(x => x.k === '待导出提货单') || { codes: [] }).codes;
    ok(em.indexOf('PLZZJ') >= 0 || em.indexOf('PLZZH') >= 0, '反证：待导出改读全单位计划后集采／本部混入（实 ' + em.join(',') + '）→ 本判据会红'); }
  // 反证：修复撤回
  reset();
  const R = L.load('cloudfunctions/ai/data.js', { replace: [{ from: FIX, to: OLD }] });
  const ra = codes(await R.scopedPlans(me('o-a'), false, true));
  ok(ra.indexOf('PLZZJ') < 0, '反证：撤掉修复后运维取不到集采待批（探针能红）');
  finish('d7397');
})();
