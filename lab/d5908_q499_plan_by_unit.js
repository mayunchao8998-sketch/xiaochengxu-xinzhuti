// -*- coding: utf-8 -*-
// d5908 · 问499 第 10 条（问532／534）：计划按单位送——三家领导互相收不到、看不到、批不了对方的计划
//   三家：集采分公司、贸易分公司（自营）、物资贸易总部。公司领导单位和运维全看全批；杨晓锋档（用户档 planUnits 两家）只收、只看、只批贸易和本部；没填单位的领导一张都没有。
//   口：qPlans、qPlanDoc、reviewPlan（批）、qTodo（待办角标）、qSearch、listRequests、planSigners（订阅消息和站内通知收件人）、AI scopedPlans、AI 风险口、aitrade 提醒（order_scan.scan／consignPending）。
// 反证：D5908_MUT=1 撤 api inPlanUnit；2 撤 actsOf／tableGate／reviewPlan 三道计划闸；3 撤 planSigners 过滤；4 撤 AI inPlanUnit；5 撤 aitrade consignPending 范围。末行「结果：…」。
'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const MUT = Number(process.env.D5908_MUT || 0);
const F = { idx: path.join(ROOT, 'cloudfunctions/api/index.js'), ai: path.join(ROOT, 'cloudfunctions/ai/data.js'), os: path.join(ROOT, 'cloudfunctions/aitrade/order_scan.js') };
const BAK = {}; Object.keys(F).forEach(k => { BAK[F[k]] = fs.readFileSync(F[k], 'utf8'); });
process.on('exit', () => { if (MUT) Object.keys(BAK).forEach(f => fs.writeFileSync(f, BAK[f])); });
function swap(f, a, b) { const s = BAK[f]; if (s.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } fs.writeFileSync(f, s.replace(a, b)); }
if (MUT === 1) swap(F.idx, 'return PS.planSeeOk(me, planUnit(p), p);', 'return true;');
if (MUT === 2) { let t = BAK[F.idx]; ["if (kind === 'plan' && me.role === 'boss' && !inPlanUnit(me, doc)) return [];", "if (rule.kind === 'plan' && me.role === 'boss' && !inPlanUnit(me, doc)) return fail(NOPE_MSG);", "if (rule.kind === 'plan' ? !inPlanUnit(me, doc) : (unitScope(me) && !inUnit(me, doc))) return fail(NOPE_MSG);", "if (!internal && !viaExt && !inPlanUnit(me, plan)) return fail(NOPE_MSG);"].concat(["|| (me.role === 'boss' && inPlanSee(me, p));"])   /* 问746 起 canSeePlan 的领导口改走 inPlanSee（bookAll 看集采全部），锚点跟着换 */.forEach(a => { if (t.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(2); } t = t.replace(a, a.indexOf('|| (me.role') === 0 ? "|| (me.role === 'boss');" : ''); }); fs.writeFileSync(F.idx, t); }
if (MUT === 3) swap(F.idx, 'PS.planSeeOk(u, un, plan)', 'true');
if (MUT === 4) swap(F.ai, "return require('./planscope.js').planSeeOk(me, planUnit(p), p);", 'return true;');
if (MUT === 5) swap(F.os, 'if (psu !== null && psu.indexOf(u) < 0) return;', '');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司', TOP = '公司领导';
const WHO = [['JCb', 'boss', JC, {}], ['TRb', 'boss', TR, {}], ['BBb', 'boss', BB, {}], ['YXb', 'boss', TR, { planUnits: [TR, BB], bookAll: true }], ['NOb', 'boss', '', {}], ['TOPb', 'boss', TOP, {}], ['ADM', 'admin', '', {}]];
// 应得：谁看得到哪几张（PJ 集采、PB 本部、PS 贸易自营）
// 问746：「看」与「批」分口径——杨晓锋（bookAll）看全部，批仍只贸易＋本部；WANT＝批／待批口径，SEEW＝看口径（qPlanDoc、qSearch）
const WANT = { JCb: ['PJ'], TRb: ['PS'], BBb: ['PB'], YXb: ['PB', 'PS'], NOb: [], TOPb: ['PB', 'PJ', 'PS'], ADM: ['PB', 'PJ', 'PS'] };
// 2026-11-15 问1081-45（二类）：①「看」口径按问1025／问1026（b8ac85948）——贸易分公司领导 TRb 另看本部计划 PB（TB.hqOk），仍看不到集采 PJ，批口径 WANT 不变；
//   ②通知收件人：共用夹具 v15chain 已于问1081-39（e90c7cfa2）把 bossU／bossX 改为集采／本部单位领导，他们本就该收本单位计划（PJ→bossU、PB→bossX），不收别家的。
const SEEW = Object.assign({}, WANT, { YXb: ['PB', 'PJ', 'PS'], TRb: ['PB', 'PS'] });
(async () => {
  console.log('\n【d5908】问499-10 计划按单位送' + (MUT ? '（反证 M' + MUT + '）' : ''));
  const C = require('./v15chain');
  const { call, seed, S } = C;
  const mkSeed = () => seed(s => {
    WHO.forEach((d, i) => { const oid = 'FAKE_' + d[0];
      s.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i), role: d[1], status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: d[2] }, d[3]));
      C.ROLE_OF[oid] = d[1]; C.NAME_OF[oid] = 'FAKE_人' + (70 + i); });
    const mk = (id, o) => Object.assign({ _id: id, schemeCode: 'JH-' + id, status: 'pending', customerName: 'FAKE_客户', createTime: new Date(), rows: [{ spec: 'Φ25', grade: 'HRB400E', pieces: 10, weight: 20, quotePrice: 3300 }], totalWeight: 20, rev: 1, byRole: 'sales', _openid: 'FAKE_sales' }, o);
    s.plans.push(mk('PJ', { stockOwner: JC, orgUnit: JC }), mk('PB', { stockOwner: BB, orgUnit: BB }), mk('PS', { orgUnit: TR }));
    s.requests.push({ _id: 'RQ_J', kind: 'plan', status: 'pending', orgUnit: JC, targetId: 'PJ', applicant: 'FAKE_sales', signers: [], createTime: new Date() },
      { _id: 'RQ_B', kind: 'plan', status: 'pending', orgUnit: BB, targetId: 'PB', applicant: 'FAKE_sales', signers: [], createTime: new Date() },
      { _id: 'RQ_S', kind: 'plan', status: 'pending', orgUnit: TR, targetId: 'PS', applicant: 'FAKE_sales', signers: [], createTime: new Date() });
  });
  mkSeed();
  const idsOf = r => { const ls = (r && r.data && (r.data.list || r.data.plans || r.data)) || []; return Array.isArray(ls) ? ls.map(p => String(p._id)).sort() : null; };
  const same = (a, b) => JSON.stringify(a.slice().sort()) === JSON.stringify(b.slice().sort());
  // ① qPlans
  for (const w of Object.keys(WANT)) {
    const r = await call('FAKE_' + w, { action: 'qPlans', status: 'pending' });
    ok(r.ok && same(idsOf(r), WANT[w]), 'qPlans　' + w + ' 只收到 [' + WANT[w].join(',') + ']（实 ' + (r.ok ? (idsOf(r) || []).join(',') : r.msg) + '）');
  }
  // ② qPlanDoc
  for (const w of Object.keys(WANT)) for (const id of ['PJ', 'PB', 'PS']) {
    const r = await call('FAKE_' + w, { action: 'qPlanDoc', id: id });
    const want = SEEW[w].indexOf(id) >= 0;
    ok(!!r.ok === want, 'qPlanDoc　' + w + (want ? ' 看得到 ' : ' 看不到 ') + id + '（实 ' + (r.ok ? '读到' : '拒') + '）');
  }
  // ③ qTodo 待办里的计划件数（只数待批）
  const todoN = r => { const t = JSON.stringify(r && r.data || {}); return t; };
  for (const w of ['JCb', 'TRb', 'BBb', 'YXb', 'NOb']) {
    const r = await call('FAKE_' + w, { action: 'qTodo' });
    const s = JSON.stringify((r && r.data) || {});
    const hit = id => s.indexOf('JH-' + id) >= 0 || s.indexOf('"' + id + '"') >= 0;
    const got = ['PJ', 'PB', 'PS'].filter(hit).sort();
    ok(r.ok && same(got, WANT[w]), 'qTodo　' + w + ' 待办里的计划只有 [' + WANT[w].join(',') + ']（实 ' + got.join(',') + '）');
  }
  // ④ qSearch（按客户名搜）
  for (const w of Object.keys(WANT)) {
    const r = await call('FAKE_' + w, { action: 'qSearch', kind: 'cust', q: 'FAKE_客户' });
    const hs = ((r && r.data && r.data.rows) || []).filter(h => h && h.bizType === 'plan').map(h => String(h.bizId)).sort();
    const got = ['PJ', 'PB', 'PS'].filter(id => hs.some(x => x === id || x === 'JH-' + id));
    ok(r.ok && same(got, SEEW[w]), 'qSearch　' + w + ' 搜到的计划只有 [' + SEEW[w].join(',') + ']（实 ' + got.join(',') + '）');
  }
  // ⑤ listRequests（计划类申请）
  const RWANT = { JCb: ['RQ_J'], TRb: ['RQ_S'], BBb: ['RQ_B'], YXb: ['RQ_B', 'RQ_S'], NOb: [], TOPb: ['RQ_B', 'RQ_J', 'RQ_S'], ADM: ['RQ_B', 'RQ_J', 'RQ_S'] };
  for (const w of Object.keys(RWANT)) {
    const r = await call('FAKE_' + w, { action: 'listRequests', status: 'pending' });
    const ls = (r && r.data && (r.data.list || r.data.items || r.data)) || [];
    const got = (Array.isArray(ls) ? ls : []).map(q => String(q._id)).filter(x => /^RQ_/.test(x)).sort();
    ok(r.ok && same(got, RWANT[w]), 'listRequests　' + w + ' 只收到 [' + RWANT[w].join(',') + ']（实 ' + got.join(',') + '）');
  }
  // ⑥ 收件人（订阅消息、站内通知同一函数 planSigners／reqPlanSee）
  const T = require('../cloudfunctions/api/index.js')._t;
  const oidOf = w => 'FAKE_' + w;
  const NWANT = { PJ: ['JCb', 'TOPb', 'boss', 'bossU'], PB: ['BBb', 'YXb', 'TOPb', 'boss', 'bossX'], PS: ['TRb', 'YXb', 'TOPb', 'boss'] }   // boss＝夹具里的公司领导;
  for (const id of ['PJ', 'PB', 'PS']) {
    const plan = S.plans.find(p => p._id === id);
    const sg = (await T.planSigners('', plan)).map(x => x.openid).sort();
    const want = NWANT[id].map(oidOf).sort();   // 夹具 FAKE_boss 属公司领导单位，本就全收
    ok(same(sg, want), '通知收件人　' + id + ' 只发给 [' + NWANT[id].join(',') + ']（实 ' + sg.map(x => x.replace('FAKE_', '')).join(',') + '）');
  }
  // ⑦ 批（reviewPlan）：不该批的全拒、库不变；该批的各批各的一张
  const crypto = require('crypto');
  for (const w of ['JCb', 'TRb', 'BBb', 'NOb', 'YXb']) for (const id of ['PJ', 'PB', 'PS']) {
    if (WANT[w].indexOf(id) >= 0) continue;
    const before = C.snap();
    const r = await call('FAKE_' + w, { action: 'reviewPlan', id: id, pass: false, note: 'FAKE_驳回', reqId: 'r' + crypto.randomBytes(16).toString('hex') });
    ok(r.ok === false && C.snap() === before, 'reviewPlan　' + w + ' 批 ' + id + ' → 拒且库不变（实 ' + (r.ok ? '放行' : (r.msg || '').slice(0, 20)) + '）');
  }
  // ⑧ 杨晓锋档：planUnits 没有集采，批集采计划被拒；而他本人 orgUnit 是贸易分公司，bookAll 与此无关
  { const r = await call('FAKE_YXb', { action: 'qPlanDoc', id: 'PJ' }); ok(r.ok === true, '杨晓锋档（bookAll）看集采计划 → 读到（问746，看与批分口径）'); }
  // ⑨ AI 问计划
  const OUT = require('../cloudfunctions/ai/data.js');
  const aiIds = async w => { const me = Object.assign({}, S.users.find(u => u._openid === 'FAKE_' + w)); try { return (await OUT.scopedPlans(me)).map(p => String(p._id)).sort(); } catch (e) { return ['THROW ' + e.message]; } };
  const AWANT = { TRb: ['PS'], YXb: ['PS'], NOb: [], TOPb: ['PS'] };   // AI 自营口径不含两家寄存计划（问200 三本账），寄存的走 ledgerUnit 单位口
  for (const w of Object.keys(AWANT)) { const g = await aiIds(w); ok(same(g, AWANT[w]), 'AI scopedPlans　' + w + ' 自营计划只有 [' + AWANT[w].join(',') + ']（实 ' + g.join(',') + '）'); }
  { const me = Object.assign({}, S.users.find(u => u._openid === 'FAKE_TRb'), { _lv: JC });
    const g = await OUT.scopedPlans(me); ok(g.length === 0, 'AI 点名问集采：贸易分公司领导（无权）一张都没有（实 ' + g.length + '）'); }
  { const me = Object.assign({}, S.users.find(u => u._openid === 'FAKE_TOPb'), { _lv: JC });
    const g = await OUT.scopedPlans(me); ok(g.length === 1 && String(g[0]._id) === 'PJ', 'AI 点名问集采：公司领导照拿集采计划（对照）'); }
  // ⑩ aitrade 提醒
  const OSC = require('../cloudfunctions/aitrade/order_scan.js');
  const cons = w => { const me = Object.assign({}, S.users.find(u => u._openid === 'FAKE_' + w)); return OSC.consignPending(S.plans.map(p => Object.assign({}, p)), me).map(r => r.unit).sort(); };
  const CWANT = { JCb: [JC], TRb: [], BBb: [BB], YXb: [BB], NOb: [], TOPb: [BB, JC].sort() };
  for (const w of Object.keys(CWANT)) { const g = cons(w); ok(same(g, CWANT[w]), 'aitrade 寄存待审提醒　' + w + ' 只含 [' + CWANT[w].join(',') + ']（实 ' + g.join(',') + '）'); }
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
