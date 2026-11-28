// -*- coding: utf-8 -*-
// d6100 · 问746：杨晓锋（用户档 bookAll）「看」集采的所有东西，但「批」不到集采、集采计划不进他的待批和推送
//   用户 11-07 原话「杨晓峰可以看集采的所有东西」「但他不用批集采的，集采的计划也不会到他那里去」。
//   看＝qPlanDoc、qSearch、已批／已驳回档 qPlans、已处理的申请 listRequests、AI 读计划；批＝待批档 qPlans、qTodo、listRequests 待批、planSigners 收件人、reviewPlan、reviewRequest、动作。
//   不加 planUnits 集采、不按姓名特判：夹具另放一个同样带 bookAll 的「别人」，行为必须与杨晓锋档一致。
//   反证（D6100_MUT，用 load 的 replace 撤修，替换必须真让检查失效）：
//     1 看的范围改回 planUnits（planViewOk／planViewUnitsOf 换回 planSeeOk／planUnitsOf）→ 看类断言红；
//     2 集采进待批／推送（planSigners、待批档、待办换成看口径）→ 待批、推送断言红；
//     3 他能批集采（inPlanUnit、reqPlanSee 换成看口径）→ reviewPlan、reviewRequest 断言红。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6100_q746_see_vs_sign.js
'use strict';
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const MUT = Number(process.env.D6100_MUT || 0);
const L = require('./load');
const IDX = 'cloudfunctions/api/index.js';
const REPS = {
  1: [{ from: 'function inPlanSee(me, p) { return PS.planViewOk(', to: 'function inPlanSee(me, p) { return PS.planSeeOk(' },
      { from: 'PS.planViewUnitsOf(me)', to: 'PS.planUnitsOf(me)' },
      { from: 'return PS.planViewOk(me, String(q.orgUnit', to: 'return PS.planSeeOk(me, String(q.orgUnit' }],
  2: [{ from: 'PS.planSeeOk(u, un, plan)', to: 'PS.planViewOk(u, un, plan)' },
      { from: "(st === 'pending' ? PS.planUnitsOf(me) : PS.planViewUnitsOf(me))", to: 'PS.planViewUnitsOf(me)' },
      { from: "(st === 'pending' ? inPlanUnit(me, p) : inPlanSee(me, p))", to: 'inPlanSee(me, p)' },
      { from: "if (me.role === 'boss') plans = plans.filter(function (p) { return inPlanUnit(me, p); });", to: "if (me.role === 'boss') plans = plans.filter(function (p) { return inPlanSee(me, p); });" },
      { from: "(q.status === 'pending' ? reqPlanSee(me, q) : reqPlanView(me, q))", to: 'reqPlanView(me, q)' }],
  3: [{ from: 'function inPlanUnit(me, p) { return PS.planSeeOk(', to: 'function inPlanUnit(me, p) { return PS.planViewOk(' },
      { from: 'return PS.planSeeOk(me, String(q.orgUnit', to: 'return PS.planViewOk(me, String(q.orgUnit' },
      // 申请类在读单前还有 permtable 的 unit 范围一道（按 orgUnit 判，杨晓锋档本就过不了）；反证时放开它，单测 reqPlanSee 这一道
      { from: 'if (PT.scopeOk(scope, me, rule.kind, planForUnitScope(rule.kind, doc, me))) return null;', to: 'if (rule.kind !== \'plan\' || true) return null;' }]
};
{ const o = L.load; L.load = (rel, opts) => (MUT && rel === IDX) ? o(rel, { replace: REPS[MUT] }) : o(rel, opts); }
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司';
// YXb＝杨晓锋档（贸易分公司领导，用户档 planUnits 贸易＋本部，bookAll）；Y2b＝同档的另一个人（证明不按姓名）；TRb＝无 bookAll 的贸易分公司领导（对照，仍看不到集采）
const WHO = [['YXb', 'boss', TR, { planUnits: [TR, BB], bookAll: true }], ['Y2b', 'boss', TR, { planUnits: [TR, BB], bookAll: true }], ['TRb', 'boss', TR, {}], ['JCb', 'boss', JC, {}], ['ADM', 'admin', '', {}]];
(async () => {
  console.log('\n【d6100】问746 杨晓锋看集采、不批集采' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const C = require('./v15chain');
  const { call, seed, S } = C;
  seed(s => {
    WHO.forEach((d, i) => { const oid = 'FAKE_' + d[0];
      s.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (90 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] }, d[3]));
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (90 + i); });
    const mk = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ25', grade: 'HRB400E', pieces: 10, weight: 20, quotePrice: 3300 }], totalWeight: 20, rev: 1, byRole: 'sales', _openid: 'FAKE_sales' }, o);
    s.plans.push(mk('PJ', { stockOwner: JC, orgUnit: JC }), mk('PJA', { stockOwner: JC, orgUnit: JC, status: 'approved' }), mk('PS', { orgUnit: TR }));
    s.requests.push({ _id: 'RQ_J', kind: 'plan', status: 'pending', orgUnit: JC, targetId: 'PJ', planId: 'PJ', applicant: 'FAKE_sales', signers: [], createTime: new Date() },
      { _id: 'RQ_JD', kind: 'plan', status: 'approved', orgUnit: JC, targetId: 'PJ', planId: 'PJ', applicant: 'FAKE_sales', signers: [], createTime: new Date() });
  });
  const ids = r => { const ls = (r && r.data && (r.data.list || r.data.plans || r.data.items || r.data)) || []; return Array.isArray(ls) ? ls.map(p => String(p._id)).sort() : null; };
  const BK = ['YXb', 'Y2b'];
  for (const w of BK) {
    // 看
    let r = await call('FAKE_' + w, { action: 'qPlanDoc', id: 'PJ' });
    ok(r.ok === true, '看　' + w + ' qPlanDoc 读到集采计划（实 ' + (r.ok ? '读到' : '拒') + '）');
    r = await call('FAKE_' + w, { action: 'qPlans', status: 'approved' });
    ok(r.ok && (ids(r) || []).indexOf('PJA') >= 0, '看　' + w + ' 已批档 qPlans 含集采计划（实 ' + (ids(r) || []).join(',') + '）');
    r = await call('FAKE_' + w, { action: 'qSearch', kind: 'cust', q: 'FAKE_客户' });
    const hs = ((r && r.data && r.data.rows) || []).filter(h => h && h.bizType === 'plan').map(h => String(h.bizId));
    ok(r.ok && hs.some(x => x === 'PJ' || x === 'JH-PJ'), '看　' + w + ' qSearch 搜得到集采计划（实 ' + hs.join(',') + '）');
    r = await call('FAKE_' + w, { action: 'listRequests', status: 'approved' });
    ok(r.ok && ((ids(r) || []).indexOf('RQ_JD') >= 0), '看　' + w + ' 已处理的集采计划申请看得到（实 ' + (ids(r) || []).join(',') + '）');
    // 批：待批队列、待办、推送、动作
    r = await call('FAKE_' + w, { action: 'qPlans', status: 'pending' });
    ok(r.ok && (ids(r) || []).indexOf('PJ') < 0 && (ids(r) || []).indexOf('PS') >= 0, '批　' + w + ' 待批档 qPlans 没有集采、有贸易（实 ' + (ids(r) || []).join(',') + '）');
    r = await call('FAKE_' + w, { action: 'qTodo' });
    { const t = JSON.stringify((r && r.data) || {}); ok(r.ok && t.indexOf('JH-PJ') < 0 && t.indexOf('"PJ"') < 0, '批　' + w + ' qTodo 待办里没有集采计划'); }
    r = await call('FAKE_' + w, { action: 'listRequests', status: 'pending' });
    ok(r.ok && (ids(r) || []).indexOf('RQ_J') < 0, '批　' + w + ' 待批申请里没有集采计划申请（实 ' + (ids(r) || []).join(',') + '）');
    const crypto = require('crypto');
    let before = C.snap();
    r = await call('FAKE_' + w, { action: 'reviewPlan', id: 'PJ', pass: false, note: 'FAKE_驳回', reqId: 'r' + crypto.randomBytes(16).toString('hex') });
    ok(r.ok === false && C.snap() === before, '批　' + w + ' reviewPlan 批集采 → 拒且库不变（实 ' + (r.ok ? '放行' : (r.msg || '').slice(0, 20)) + '）');
    before = C.snap();
    r = await call('FAKE_' + w, { action: 'reviewRequest', id: 'RQ_J', pass: false, note: 'FAKE_驳回', reqId: 'r' + crypto.randomBytes(16).toString('hex') });
    ok(r.ok === false && C.snap() === before, '批　' + w + ' reviewRequest 批集采计划申请 → 拒且库不变（实 ' + (r.ok ? '放行' : (r.msg || '').slice(0, 20)) + '）');
  }
  // 推送收件人：集采计划不发给他们，贸易计划照发（用 api 内部 planSigners）
  const T = C.api._t;
  { const sg = (await T.planSigners('', S.plans.find(p => p._id === 'PJ'))).map(x => x.openid);
    ok(BK.every(w => sg.indexOf('FAKE_' + w) < 0) && sg.indexOf('FAKE_JCb') >= 0, '推送　集采计划的收件人不含 bookAll 档、含集采领导（实 ' + sg.join(',') + '）');
    const sp = (await T.planSigners('', S.plans.find(p => p._id === 'PS'))).map(x => x.openid);
    ok(BK.every(w => sp.indexOf('FAKE_' + w) >= 0), '推送　贸易计划照发给 bookAll 档（对照）'); }
  // 对照：无 bookAll 的贸易分公司领导仍看不到集采；planscope 里没有姓名特判、planUnits 没加集采
  { const r = await call('FAKE_TRb', { action: 'qPlanDoc', id: 'PJ' }); ok(r.ok === false, '对照　无 bookAll 的贸易分公司领导看集采计划 → 拒'); }
  { const t = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/planscope.js'), 'utf8'); ok(!/杨晓/.test(t.replace(/\/\/.*$/mg, '')), 'planscope 代码里没有姓名特判'); }
  { const PS = require('../cloudfunctions/api/planscope.js'); const me = S.users.find(u => u._openid === 'FAKE_YXb');
    ok(PS.planUnitsOf(me).indexOf(JC) < 0, '批的范围 planUnitsOf 不含集采（planUnits 没加集采）'); }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
