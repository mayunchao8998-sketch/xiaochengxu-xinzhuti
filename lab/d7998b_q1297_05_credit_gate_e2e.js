'use strict';
// -*- coding: utf-8 -*-
// d7998b · 问1297-05（B6／B7）资金闸服务端端到端：集采、本部赊销计划 submitPlan → reviewPlan（单车、多车）→ 出单
//   断言：赊销计划不记 prepayShort、批准不被预付闸拦（blockPrepay 开）、出单 payStatus=unpaid；
//   反证：同一条链改成山晋（自营）先款后货——无预付仍被预付闸拦、预付够后出单 paid；山晋不许出现赊销放行。
//   反证改源码：撤批准闸的赊销豁免、撤 B7 多车出单的 payStatus 判断、让山晋也走赊销豁免（B6 那句 prepayShort=false 是防御句：集采、本部不进预付不足计算，没有独立反证，如实说明），各自必红（D7998B_MUT=n 子进程退出码 1）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7998b_q1297_05_credit_gate_e2e.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const cp = require('child_process');
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const fs = require('fs');
const CC = require('../cloudfunctions/api/custcredit.js');
const DEFAULT_FLAGS = CC.FLAGS;
const MUTS = [
  ['M1 撤批准闸的赊销豁免', "plan.payTerm === 'credit' ? '' : await planPrepayMsg(", "await planPrepayMsg(", 2],
  ['M2 撤 B7 多车出单的赊销判断', "payStatus: (planChannel === 'external' && plan.payTerm !== 'credit') ? 'paid' : 'unpaid',", "payStatus: planChannel === 'external' ? 'paid' : 'unpaid',"],
  ['M3 山晋放行赊销（先款后货也走豁免）', "plan.payTerm === 'credit' ? '' : await planPrepayMsg(", "true ? '' : await planPrepayMsg(", 2],
  ['M4 撤多车出单 payMode 跟 payTerm（问1297-15 同类点）', "        payMode: (plan.payMode === 'credit' || plan.payTerm === 'credit') ? 'credit' : 'prepay',", "        payMode: plan.payMode === 'credit' ? 'credit' : 'prepay',"],
  ['M5 撤单车出单 payMode 跟 payTerm（问1297-15 同类点）', "\n      payMode: (plan.payMode === 'credit' || plan.payTerm === 'credit') ? 'credit' : 'prepay',", "\n      payMode: plan.payMode === 'credit' ? 'credit' : 'prepay',"],
  ['M5 撤审批页赊销显示先货后款（payTerm）', "payText: (p.payMode === 'credit' || p.payTerm === 'credit') ? '先货后款' : '先款后货',", "payText: p.payMode === 'credit' ? '先货后款' : '先款后货',"]
];
const MI = process.env.D7998B_MUT === undefined ? -1 : Number(process.env.D7998B_MUT);
const rep = [];
if (MI >= 0) { const m = MUTS[MI]; rep.push({ from: m[1], to: m[2] }); }
const api = L.load('cloudfunctions/api/index.js', { replace: rep });
const call = async (who, ev) => { as(who); return api.main(ev); };
const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部', TRADE = '贸易分公司';
const CUST = 'FAKE_客户甲有限公司', KEY = CUST.toLowerCase();
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const planOf = id => S.plans.find(p => String(p._id) === String(id)) || {};
const ordersOf = id => S.orders.filter(o => String(o.planId || '') === String(id) && o.mode === 'out');
let seq = 0;
function truck(w, pcs) { return { truckNo: 'FAKE_车Z' + (++seq), driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: pcs, weight: w, quotePrice: 3300 }] }; }
async function sub(who, ntruck, extra) {
  const ts = []; for (let i = 0; i < ntruck; i++) ts.push(truck(2, 1));
  const ev = Object.assign({ action: 'submitPlan', salesManager: C.NAME_OF[who], customerName: CUST, projectName: 'FAKE_项目' + (++seq), address: '山西省运城市', trucks: ts }, extra || {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true }));
  return r;
}
function ledger(fen) { S.cust_credit_ledger.length = 0; if (fen) S.cust_credit_ledger.push({ _id: 'cc' + (++seq), companyKey: KEY, kind: 'deposit', amountFen: fen, date: '2026-10-20' }); }
const flags = on => { CC.FLAGS = Object.freeze(Object.assign({}, DEFAULT_FLAGS, { blockPrepay: on })); };

(async () => {
  console.log('\n【d7998b】问1297-05 赊销资金闸端到端' + (MI >= 0 ? '　〔反证 ' + MUTS[MI][0] + '〕' : ''));
  seed(function (X) {
    X.cust_credit_ledger = []; X.cust_books = X.cust_books || []; X.cust_pays = X.cust_pays || [];
    X.orders = [];
    let i = 0;
    for (const u of [{ key: 'BB', unit: BB }, { key: 'JC', unit: JC }, { key: 'TR', unit: TRADE }]) for (const [suf, role] of [['s', 'sales'], ['b', 'boss']]) {
      const oid = 'FAKE_' + u.key + suf;
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (60 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: u.unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    for (const u of [{ key: 'BB', unit: BB }, { key: 'JC', unit: JC }]) {
      const ck = require('../cloudfunctions/api/arcalc.js').ckNorm(CUST);
      X.cust_books.push({ _id: 'CB_D7998B_' + u.key, ownerUnit: u.unit, customerKey: ck, customerName: CUST, mgrOpenid: 'FAKE_' + u.key + 's', limitFen: 100000000 });
    }
    // 货源：集采、本部、自营各一张入库单，保证批准时库存够
    for (const [k, owner] of [['S', ''], ['J', JC], ['B', BB]]) X.orders.push({ _id: 'IN-' + k, code: 'RK-' + k, mode: 'in', date: '2026-09-01', voided: false, verified: true, settleStatus: 'settled', stockOwner: owner, truck: 'FAKE_入库车' + k, party: 'FAKE_钢厂',
      items: [{ spec: SPEC, grade: 'HRB400E', weight: 200, pieces: 100, settled: true, costPrice: 3000, costAmount: 600000 }], totalWeight: 200, totalCost: 600000 });
  });
  flags(true); ledger(0);   // 预付闸开，没有任何预付：先款后货必被拦，赊销不该被拦
  const TERMS = { days: 90, startBy: 'invoice', rateUnit: 'year', rate: 8 };
  for (const u of [{ key: 'JC', unit: JC, nm: '集采' }, { key: 'BB', unit: BB, nm: '本部' }]) {
    for (const n of [1, 2]) {
      const N = u.nm + (n === 1 ? '单车' : '多车');
      let r = await sub('FAKE_' + u.key + 's', n, { stockOwner: u.unit, payTerm: 'credit', creditTerms: TERMS });
      ok(r.ok === true, N + ' 赊销提交成功　' + msg(r));
      const pid = r.data && r.data.id, p = planOf(pid);
      ok(p.payTerm === 'credit' && p.prepayShort === false, N + ' 计划 payTerm=credit、不记 prepayShort（实际 ' + p.payTerm + '／' + p.prepayShort + '）');
      r = await call('FAKE_' + u.key + 'b', { action: 'reviewPlan', id: pid, pass: true });
      ok(r.ok === true && !/预付/.test(msg(r)), N + ' 批准不被预付闸拦（无任何预付）　' + msg(r));
      const os = ordersOf(pid);
      ok(os.length === n && os.every(o => o.payStatus === 'unpaid'), N + ' 出单 ' + n + ' 张、payStatus 全是 unpaid（实际 ' + JSON.stringify(os.map(o => o.payStatus)) + '）');
      ok(os.every(o => o.payMode === 'credit'), N + ' 出单回款方式全是 credit（先货后款，实际 ' + JSON.stringify(os.map(o => o.payMode)) + '）');
    }
    // 同一家先款后货（预付 0）：仍被预付闸拦，不放行
    const rc = await sub('FAKE_' + u.key + 's', 1, { stockOwner: u.unit, payTerm: 'cash' });
    if (rc.ok) {
      const rv = await call('FAKE_' + u.key + 'b', { action: 'reviewPlan', id: rc.data.id, pass: true });
      ok(!rv.ok && /预付不足/.test(msg(rv)), u.nm + ' 反证 先款后货无预付：批准被拦　' + msg(rv));
    } else ok(/预付|款/.test(msg(rc)), u.nm + ' 反证 先款后货无预付：提交即被拦　' + msg(rc));
  }
  // 山晋（贸易分公司，自营）：先款后货——被拦；预付够后出单 paid；赊销不放行
  for (const n of [1, 2]) {
    const N = '山晋' + (n === 1 ? '单车' : '多车');
    ledger(0);
    let r = await sub('FAKE_TRs', n, {});
    ok(r.ok === true, N + ' 先款后货提交（不拦）　' + msg(r));
    const pid = r.data.id;
    let rv = await call('FAKE_TRb', { action: 'reviewPlan', id: pid, pass: true });
    ok(!rv.ok && /预付不足/.test(msg(rv)) && ordersOf(pid).length === 0, N + ' 无预付：批准被预付闸拦、没出单　' + msg(rv));
    ledger(100000000);
    rv = await call('FAKE_TRb', { action: 'reviewPlan', id: pid, pass: true });
    ok(rv.ok === true, N + ' 预付够：批准通过　' + msg(rv));
    const os = ordersOf(pid);
    ok(os.length === n && os.every(o => o.payStatus === 'paid'), N + ' 出单 payStatus 全是 paid（先款后货，实际 ' + JSON.stringify(os.map(o => o.payStatus)) + '）');
    ok(os.every(o => o.payMode === 'prepay'), N + ' 先款后货出单回款方式全是 prepay（反证，实际 ' + JSON.stringify(os.map(o => o.payMode)) + '）');
  }
  ledger(0);
  // 问1297-15 同类点：老式整单（rows、无 trucks）走单车出单那一支，赊销也记 credit／unpaid
  for (const u of [{ key: 'JC', unit: JC, nm: '集采' }, { key: 'BB', unit: BB, nm: '本部' }]) {
    const N = u.nm + '整单(rows)';
    const r = await sub('FAKE_' + u.key + 's', 0, { stockOwner: u.unit, payTerm: 'credit', creditTerms: TERMS, trucks: undefined, rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 1, weight: 2, quotePrice: 3300 }] });
    ok(r.ok === true, N + ' 赊销提交成功　' + msg(r));
    if (!r.ok) continue;
    { const pd = await call('FAKE_' + u.key + 'b', { action: 'qPlanDoc', id: r.data.id }), rvw = ((pd.data || {}).plan || {}).review || {};
      ok(rvw.credit === true && rvw.payText === '先货后款', N + ' 审批页回款方式＝先货后款（payTerm=credit，实际 ' + rvw.payText + '）'); }
    const rv = await call('FAKE_' + u.key + 'b', { action: 'reviewPlan', id: r.data.id, pass: true });
    ok(rv.ok === true, N + ' 批准通过　' + msg(rv));
    const os = ordersOf(r.data.id);
    ok(os.length === 1 && os[0].payStatus === 'unpaid' && os[0].payMode === 'credit', N + ' 出单 unpaid＋credit（实际 ' + JSON.stringify(os.map(o => [o.payStatus, o.payMode])) + '）');
  }
  // policyscan：赊销单（payMode 或 payTerm 任一记 credit）不命中「先款后货未回款」
  { const PS = require('../cloudfunctions/api/policyscan.js'), mk = o => Object.assign({ _id: 'O1', mode: 'out', date: '2026-10-20', payStatus: 'unpaid', items: [{ weight: 1, salePrice: 3000 }] }, o);
    const hit = o => PS.scan([mk(o)], {}).rows.filter(x => x.rule === 'prepay').length;
    ok(hit({ payMode: 'prepay' }) === 1, 'policyscan 先款后货未回款：命中');
    ok(hit({ payMode: 'credit' }) === 0 && hit({ payMode: 'prepay', payTerm: 'credit' }) === 0, 'policyscan 赊销（payMode／payTerm 任一 credit）：不命中');
    const ps = fs.readFileSync(require('path').join(__dirname, '..', 'cloudfunctions/api/policyscan.js'), 'utf8'), bad = ps.replace(" && o.payTerm !== 'credit'", '');
    const m = { exports: {} }; new Function('module', 'exports', 'require', bad)(m, m.exports, require);
    ok(bad !== ps && m.exports.scan([mk({ payMode: "prepay", payTerm: "credit" })], {}).rows.filter(x => x.rule === 'prepay').length === 1, 'policyscan 反证：撤 payTerm 判断则赊销误命中（须红）'); }
  const rs = await sub('FAKE_TRs', 1, { payTerm: 'credit', creditTerms: TERMS });
  if (rs.ok) { const p = planOf(rs.data.id); ok(p.payTerm !== 'credit', '山晋 提交带 payTerm=credit：不存成赊销（实际 ' + p.payTerm + '）');
    const rv = await call('FAKE_TRb', { action: 'reviewPlan', id: rs.data.id, pass: true });
    ok(!rv.ok && /预付不足/.test(msg(rv)), '山晋 反证 硬塞赊销、无预付：仍被预付闸拦　' + msg(rv)); }
  else ok(true, '山晋 提交赊销直接被拒　' + msg(rs));
  flags(false); CC.FLAGS = DEFAULT_FLAGS;
  C.finish('d7998b');
})().catch(e => { console.error(e); process.exit(2); });
