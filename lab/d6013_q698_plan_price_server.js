'use strict';
process.env.V15_UNIT = process.env.V15_UNIT || '贸易分公司';   // 问1081-45：本演练的业务经理提自营账计划，本单位归非寄存分公司（集采业务经理提计划货源只能选本单位寄存）
// -*- coding: utf-8 -*-
// d6013 · 问698-2（11-07）：带付款方式的单位（集采、本部）的寄存计划，服务端每行必须有单价
//   ① 提交：集采、本部单价 0 → 拒「有 N 行没填单价，没单价不能出单」，不落计划；填了价 → 过
//   ② 自营（山晋国贸）仍走原闸（提货单不能没有销售单价）；外部寄存货主（非带付款方式单位）单价仍可不填
//   ③ 退回重提：改成 0 价 → 拒；有价 → 过
//   ④ 批准：库里已有的老计划（行价为 0）批准 → 拒，计划仍是待审，不建单
//   ⑤ 客户改单（updateMyPlan）、业务经理确认（confirmPlan）、改待审计划（editPlan）同一把闸：源码里都走 planPriceMsg
//   反证：D6013_MUT=序号 撤掉某处修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6013_q698_plan_price_server.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const fs = require('fs');

const MUTS = [
  ['P0 带付款方式的单位寄存货也免价', [["if (!OU.unitPayTerm(owner) || OU.unitNoMoney(owner)) return '';", "if (owner) return '';"]]],
  ['P1 提交不查价', [["const npAll = planPriceMsg(stockOwner, planRowsToItems(n.rows), planMode);", "const npAll = '';"]]],
  ['P2 重提不查价', [["  const np = planPriceMsg(plan.stockOwner, planRowsToItems(n.rows), 'out');   // 寄存货单价可不填（2026-10-15）\n  if (np) return fail(np);\n  if (plan.mode !== 'direct') {\n", "  const np = '';\n  if (np) return fail(np);\n  if (plan.mode !== 'direct') {\n"]]],
  ['P3 批准不查价（多车）', [["const np = planPriceMsg(plan.stockOwner, buildItems(tr.rows), planMode);", "const np = '';"]]],
  ['P5 批准不查价（单车）', [["const noPricePlan = planPriceMsg(plan.stockOwner, items, planMode);", "const noPricePlan = '';"]]],
  ['P4 话术不一致', [["'有 ' + n + ' 行没填单价，没单价不能出单'", "'没填单价'"]]]
];
const MI = process.env.D6013_MUT === undefined ? -1 : Number(process.env.D6013_MUT);
const repl = MI >= 0 ? MUTS[MI][1].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
const api = L.load('cloudfunctions/api/index.js', { replace: repl });
const settle = L.load('cloudfunctions/settle/index.js', {});
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const st = async (who, ev) => { as(who); return settle.main(ev); };

const SPEC = 'Φ16×12000', JC = '集采分公司', BB = '物资贸易总部', CA = 'FAKE_甲建司';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const T1 = { days: 30, startBy: 'ship', rateUnit: 'day', rate: 0.5 };
let seq = 0;
const rid = () => 'rq-d6013-' + String(++seq).padStart(8, '0');
async function sub(who, cust, w, owner, price, x) {
  const ev = Object.assign({ action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF[who], customerName: cust, projectName: 'FAKE_项目' + seq, address: '山西省运城市', stockOwner: owner,
    trucks: [{ truckNo: 'FAKE_车Q' + seq, driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: Math.max(1, Math.round(w / 2)), weight: w, quotePrice: price }] }] }, x || {});
  let r = await call(who, ev);
  if (r && r.nearDup && r.ok === false) r = await call(who, Object.assign({}, ev, { dupOk: true, reqId: rid() }));
  return r;
}
const planOf = id => S.plans.find(p => String(p._id) === String(id));

(async () => {
  if (MI < 0) console.log('\n【d6013】带付款方式单位的计划服务端每行必须有价');
  seed(function (X) {
    X.orders = [];
    let i = 0;
    for (const [oid, role, unit] of [['FAKE_Js', 'sales', JC], ['FAKE_Jp', 'purchase', JC], ['FAKE_Jb', 'boss', JC], ['FAKE_Bs', 'sales', BB], ['FAKE_Bp', 'purchase', BB]]) {
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (80 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    X.cust_books = (X.cust_books || []).concat([[JC, CA], [BB, CA]].map(([u, n]) => ({ _id: 'cb_d6013_' + u + n, ownerUnit: u, customerKey: n, customerName: n, limitFen: 1e9, mgrOpenid: u === JC ? 'FAKE_Js' : 'FAKE_Bs' })));
    X.cust_pays = (X.cust_pays || []).concat([[JC, CA], [BB, CA]].map(([u, n]) => ({ _id: 'cp_d6013_' + u + n, ownerUnit: u, customerKey: n, customerName: n, amountFen: 1e9, payDate: '2026-11-01', reqId: 'd6013' + u + n })));
  });
  const row = (tk, w) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: SPEC, pieces: Math.round(w / 2), weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
  let r = await st('FAKE_Jp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [row('FH-D6013-J', 60)] });
  ok2(r.ok === true, '入库 集采 60 吨　' + msg(r));
  r = await st('FAKE_Bp', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: BB, rows: [row('FH-D6013-B', 60)] });
  ok2(r.ok === true, '入库 本部 60 吨　' + msg(r));
  r = await st('FAKE_purchase', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: '', rows: [row('FH-D6013-S', 30)] });
  ok2(r.ok === true, '入库 自营 30 吨　' + msg(r));

  // ① 提交
  for (const [who, owner, name] of [['FAKE_Js', JC, '集采'], ['FAKE_Bs', BB, '本部']]) {
    const n0 = S.plans.length;
    r = await sub(who, CA, 5, owner, 0, { payTerm: 'credit', creditTerms: T1 });
    ok2(r.ok === false && /有 1 行没填单价，没单价不能出单/.test(msg(r)) && S.plans.length === n0, '① ' + name + '单价 0：拒、话术同前端、不落计划　' + msg(r));
    r = await sub(who, CA, 5, owner, 3300, { payTerm: 'credit', creditTerms: T1 });
    ok2(r.ok === true && !!planOf(r.data && r.data.id), '① ' + name + '单价 3300：过　' + msg(r));
  }
  // ② 自营仍走原闸
  r = await sub('FAKE_sales', 'FAKE_丁建司', 3, '', 0);
  ok2(r.ok === false && /不能没有销售单价/.test(msg(r)), '② 自营单价 0：仍拒（原话术）　' + msg(r));

  // ③ 退回重提
  r = await sub('FAKE_Js', CA, 5, JC, 3300, { payTerm: 'credit', creditTerms: T1 });
  const idR = r.data && r.data.id;
  ok2(r.ok === true && !!planOf(idR), '③ 先提一张有价的集采计划　' + msg(r));
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: idR, pass: false, note: '演练退回' });
  ok2(r.ok === true && planOf(idR).status === 'rejected', '③ 领导退回　' + msg(r));
  const trk = pr => [{ truckNo: 'FAKE_车R', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 3, weight: 5, quotePrice: pr }] }];
  r = await call('FAKE_Js', { action: 'resubmitPlan', planId: idR, trucks: trk(0), salesManager: C.NAME_OF['FAKE_Js'], customerName: CA, projectName: 'FAKE_项目R', address: '山西省运城市', reqId: rid() });
  ok2(r.ok === false && /有 1 行没填单价/.test(msg(r)) && planOf(idR).status === 'rejected', '③ 重提改成 0 价：拒、仍是被退回　' + msg(r));
  r = await call('FAKE_Js', { action: 'resubmitPlan', planId: idR, trucks: trk(3300), salesManager: C.NAME_OF['FAKE_Js'], customerName: CA, projectName: 'FAKE_项目R', address: '山西省运城市', reqId: rid() });
  ok2(r.ok === true && planOf(idR).status === 'pending', '③ 重提有价：过、回到待审　' + msg(r));

  // ④ 批准：老计划行价为 0（夹具里改，模拟上线前遗留）
  r = await sub('FAKE_Js', CA, 5, JC, 3300, { payTerm: 'credit', creditTerms: T1 });
  const idA = r.data && r.data.id, pA = planOf(idA);
  ok2(r.ok === true && !!pA, '④ 再提一张有价的集采计划　' + msg(r));
  (pA.trucks || []).forEach(t => (t.rows || []).forEach(x => { x.quotePrice = 0; })); (pA.rows || []).forEach(x => { x.quotePrice = 0; });
  const no0 = S.orders.length;
  r = await call('FAKE_Jb', { action: 'reviewPlan', id: idA, pass: true });
  ok2(r.ok === false && /没填单价/.test(msg(r)) && planOf(idA).status === 'pending' && S.orders.length === no0, '④ 老计划 0 价批准：拒、仍待审、不建单　' + msg(r));

  // ④ 单车老计划同理
  r = await call('FAKE_Js', { action: 'submitPlan', reqId: rid(), salesManager: C.NAME_OF['FAKE_Js'], customerName: CA, projectName: 'FAKE_项目S', address: '山西省运城市', stockOwner: JC, payTerm: 'credit', creditTerms: T1, dupOk: true,
    truckNo: 'FAKE_车S', driver: 'FAKE_司机', driverPhone: C.fakePhone(), driverIdNo: 'FAKE_证件', rows: [{ cat: '螺纹钢', spec: SPEC, pieces: 3, weight: 5, quotePrice: 3300 }] });
  const idS = r.data && r.data.id, pS = planOf(idS);
  ok2(r.ok === true && !!pS && !(pS.trucks && pS.trucks.length > 1), '④ 提一张单车有价集采计划　' + msg(r));
  if (pS) {
    (pS.trucks || []).forEach(t => (t.rows || []).forEach(x => { x.quotePrice = 0; })); (pS.rows || []).forEach(x => { x.quotePrice = 0; });
    r = await call('FAKE_Jb', { action: 'reviewPlan', id: idS, pass: true });
    ok2(r.ok === false && /有 1 行没填单价/.test(msg(r)) && planOf(idS).status === 'pending', '④ 单车老计划 0 价批准：拒、仍待审　' + msg(r));
  }
  // ⑤ 其余几条路同一把闸（源码都走 planPriceMsg，不再用 stockOwner 直接豁免）
  const code = fs.readFileSync(path.join(L.ROOT, 'cloudfunctions/api/index.js'), 'utf8');
  const bad = (code.match(/(plan\.stockOwner|[^.\w]stockOwner) \? \'\' : missingSalePrice\(/g) || []);
  ok2(bad.length === 0, '⑤ 计划路径上不再有「有货主就免价」的直接豁免（余 ' + bad.length + ' 处）');
  ok2((code.match(/planPriceMsg\(/g) || []).length >= 8, '⑤ planPriceMsg 在提交、重提、批准、改单、确认等处都用上');

  if (MI >= 0 || process.env.D6013_ONLY) C.finish(MI >= 0 ? 'd6013〔反证 ' + MUTS[MI][0] + '〕' : 'd6013');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6013_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0, '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d6013');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
