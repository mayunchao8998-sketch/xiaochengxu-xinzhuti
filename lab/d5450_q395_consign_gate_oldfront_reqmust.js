// -*- coding: utf-8 -*-
// d5450 · 问395 F393 B1／H3：寄存货货源闸对旧前端回「请更新」、submitPlan 进 REQ_MUST
//   B1 集采／本部的人撞「货源只能选本单位寄存」三处（submitPlan／手工入库／手工出库）：新前端（_fv 2）照原话，旧前端（没有货主选择器，是死路）回「请更新小程序后再试」
//      贸易分公司的人不受这道闸；旧前端带对本单位货主则不被这道闸拦（反证闸只对不带货主的旧前端）
//   H3 submitPlan 在 REQ_MUST：新前端不带 reqId 回「缺编号」且不落计划；带了照常；旧前端口径不变（开关关着照办、开着回请更新）
//   反证：--bug 撤修（newFront 恒真、submitPlan 不入 REQ_MUST）→ 必须有断言变红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5450_q395_consign_gate_oldfront_reqmust.js [--bug]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const BUG = process.argv.indexOf('--bug') >= 0;
const API = 'cloudfunctions/api/index.js';
const JC = '集采分公司', TR = '贸易分公司', SP = 'Φ20×12000';
const UPD = '请更新小程序后再试', OWNMSG = '货源只能选本单位寄存', OUTMSG = '货源只能选本单位寄存，出库请走提计划', NOREQ = '这次提交缺编号，请重新提交';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
let seq = 0; const rid = () => 'rq-d5450-' + String(++seq).padStart(8, '0');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const inO = (id, w, owner) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-10-01', voided: false, items: [{ spec: SP, weight: w, pieces: 0 }], totalWeight: w }, owner ? { stockOwner: owner, orgUnit: owner } : {});
function reset(gateOpen) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('sj', 'sales', { orgUnit: JC }), U('pj', 'purchase', { orgUnit: JC }), U('st', 'sales', { orgUnit: TR }), U('pt', 'purchase', { orgUnit: TR }), U('a', 'admin', { orgUnit: '公司领导' })];
  S.orders = [inO('in-jc', 50, JC), inO('in-tr', 50)];
  S.plans = []; S.prices = [{ date: '2026-10-30', spread: 103, createTime: '2026-10-30T01:00:00Z', items: [{ diameter: 20, category: '螺纹钢', mill: 3300 }] }]; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
  S.switches = [{ _id: 'newGate', open: !!gateOpen }];
  // 2026-11-07 问716：问597 后集采业务经理只能给名下客户提单、过客户账本闸；夹具补客户档（负责业务经理）与足额打款，断言不动
  S.cust_books = [{ _id: 'cb_d5450', ownerUnit: JC, customerKey: '演练客户', customerName: '演练客户', limitFen: 1e9, mgrOpenid: 'o-sj' }];
  S.cust_pays = [{ _id: 'cp_d5450', ownerUnit: JC, customerKey: '演练客户', customerName: '演练客户', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd5450' }];
}
const plan = (owner, extra) => Object.assign({ action: 'submitPlan', payTerm: 'cash', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self',
  truckNo: '晋A2' + String(1000 + (++seq)), rows: [{ cat: '螺纹钢', spec: SP, weight: 5 + (seq % 40) / 8, quotePrice: 3300 }] }, owner === undefined ? {} : { stockOwner: owner }, extra || {});
const ord = (mode, owner, extra) => Object.assign({ mode, manualIn: mode === 'in', truck: '晋A' + (10000 + (++seq)), party: '山西建龙实业', warehouse: '闻喜承岳库', date: '2026-10-31', source: 'field',
  items: [{ spec: SP, pieces: 1, weight: 2.519 }] }, owner === undefined ? {} : { stockOwner: owner }, extra || {});
(async () => {
  console.log('\n【d5450】寄存货货源闸旧前端提示、submitPlan 必带编号' + (BUG ? '（--bug 撤修）' : ''));
  const rep = BUG ? [
    { from: "function newFront(e) { return !!e && Number(e._fv) >= 2; }", to: "function newFront(e) { return true; }" },
    { from: "REQ_MUST.push('submitPlan');", to: "" }
  ] : [];
  const api = load(API, { replace: rep });
  const call = (who, ev) => { as(who); return api.main(ev); };
  const OLD = { _fv: undefined, intentId: undefined };   // 旧前端：不带 _fv、不带业务意图
  let r;
  // ── B1 提计划 ──
  reset(false);
  r = await call('o-sj', plan('', { reqId: rid() }));
  ok(r.ok === false && r.msg === OWNMSG, 'B1-1 新前端：集采业务经理提计划不带货主→原话「' + OWNMSG + '」　' + (r.msg || ''));
  r = await call('o-sj', plan('', Object.assign({ reqId: undefined }, OLD)));
  ok(r.ok === false && r.msg === UPD, 'B1-2 旧前端（开关关着）：同样提法→「' + UPD + '」　' + (r.msg || ''));
  r = await call('o-sj', plan(JC, Object.assign({ reqId: undefined }, OLD)));
  ok(r.ok === true, 'B1-3 旧前端若带对本单位货主：不被这道闸拦（闸只对不带货主的旧前端回请更新）　' + (r.msg || ''));
  r = await call('o-sj', plan(JC, { reqId: rid() }));
  ok(r.ok === true, 'B1-4 新前端带对本单位货主：成功（闸不误伤）　' + (r.msg || ''));
  r = await call('o-st', plan('', { reqId: rid() }));
  ok(r.ok === true, 'B1-5 贸易分公司业务经理（空货主＝自营）不受这道闸：成功　' + (r.msg || ''));
  // ── B1 手工入库 ──
  reset(false);
  r = await call('o-pj', { action: 'addOrder', reqId: rid(), order: ord('in', '') });
  ok(r.ok === false && r.msg === OWNMSG, 'B1-6 新前端：集采物采手工入库货主留空→原话　' + (r.msg || ''));
  r = await call('o-pj', Object.assign({ action: 'addOrder', reqId: undefined, order: ord('in', '') }, OLD));
  ok(r.ok === false && r.msg === UPD, 'B1-7 旧前端（开关关着，入库登记照办的口径）：货主留空→「' + UPD + '」　' + (r.msg || ''));
  r = await call('o-pj', { action: 'addOrder', reqId: rid(), order: ord('in', JC) });
  ok(r.ok === true, 'B1-8 新前端带对货主：成功　' + (r.msg || ''));
  r = await call('o-pt', { action: 'addOrder', reqId: rid(), order: ord('in', TR) });
  ok(r.ok === true, 'B1-9 贸易分公司物采录贸易分公司货主：成功（不受闸）　' + (r.msg || ''));
  // ── B1 手工出库 ──
  reset(false);
  r = await call('o-sj', { action: 'addOrder', reqId: rid(), order: ord('out', '', { manualIn: undefined }) });
  ok(r.ok === false && r.msg === OUTMSG, 'B1-10 新前端：集采业务经理手工出库→原话「出库请走提计划」　' + (r.msg || ''));
  r = await call('o-sj', Object.assign({ action: 'addOrder', reqId: undefined, order: ord('out', '', { manualIn: undefined }) }, OLD));
  ok(r.ok === false && /请更新|维护/.test(r.msg || ''), 'B1-11 旧前端手工出库：被拒且不是「货源只能选本单位寄存」死路话　' + (r.msg || ''));
  // ── H3 submitPlan 进 REQ_MUST ──
  // 行为上 withIntent（api 2543）本来就要新前端带 reqId，REQ_MUST 是再加一道闸前移；成员关系用运行时的 --bug 替换结果核（不是读磁盘源码，撤修时必红）
  const srcRun = fs.readFileSync(path.join(__dirname, '..', API), 'utf8').replace(rep[1] ? rep[1].from : '\u0000', rep[1] ? rep[1].to : '');
  ok(/\nREQ_MUST\.push\('submitPlan'\)/.test(srcRun), 'H3-0 api 源码里 submitPlan 已加进 REQ_MUST');
  reset(false);
  let n0 = S.plans.length;
  r = await call('o-st', plan('', { reqId: undefined }));
  ok(r.ok === false && r.msg === NOREQ && S.plans.length === n0, 'H3-1 新前端不带 reqId 提计划→「缺编号」、计划不落库　' + (r.msg || ''));
  r = await call('o-st', plan('', { reqId: rid() }));
  ok(r.ok === true && S.plans.length === n0 + 1, 'H3-2 新前端带 reqId：成功、落一张　' + (r.msg || ''));
  // 前移证据：权限闸（tableGate）之前就拦——无权的岗位（物采）不带编号提计划，回「缺编号」而不是权限话，不借提交试探权限／单据
  r = await call('o-pt', plan('', { reqId: undefined }));
  ok(r.ok === false && r.msg === NOREQ, 'H3-2b 新前端无编号、岗位也无权：先回「缺编号」（闸前移，不透出权限／库存信息）　' + (r.msg || ''));
  r = await call('o-st', plan('', Object.assign({ reqId: undefined }, OLD, { rows: [{ cat: '螺纹钢', spec: SP, weight: 7, quotePrice: 3300 }] })));
  ok(r.ok === true, 'H3-3 旧前端（开关关着）：口径不变，照办　' + (r.msg || ''));
  reset(true);
  r = await call('o-st', plan('', Object.assign({ reqId: undefined }, OLD)));
  ok(r.ok === false && r.msg === UPD, 'H3-4 旧前端（开关开着）：回「' + UPD + '」　' + (r.msg || ''));
  r = await call('o-st', plan('', { reqId: undefined }));
  ok(r.ok === false && r.msg === NOREQ, 'H3-5 开关开着、新前端不带 reqId：仍「缺编号」　' + (r.msg || ''));
  console.log(bad ? '\n❌ d5450 有 ' + bad + ' 项红' : '\n✅ d5450 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('d5450 异常', e); process.exit(2); });
