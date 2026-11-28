'use strict';
// -*- coding: utf-8 -*-
// d6000 · 问597／问678③ 集采分公司领导记本单位客户打款（cloudfunctions/api/custbook.js addCustPay ＋ index.js canPay）
//   ① 集采领导：能给本单位客户记打款（不传单位、传本单位都行）；传别家单位、记别单位的客户一律拒，cust_pays 不写
//   ①b 问753（问524／526／449 本部同集采）：本部领导同样能给本部客户记打款，传别家单位、记别单位的客户一律拒（原「本部领导仍拒」作废，改为本部本单位放开＋别家拒）
//   ② 其余照旧：集采、本部领导设额度仍拒；贸易分公司领导、业务经理、库管、采购仍拒；公司领导、运维两本账都能记
//   ③ qCustBook／qCustBooks 回包 canPay：集采领导 true（canEdit 仍 false），业务经理 false
//   反证：D6000_MUT=序号 撤掉某条修复整条重跑，必须红；无参数运行时逐个子进程跑一遍
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6000_q597_jicai_pay.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');

const MUTS = [
  ['M1 集采领导记打款的口子没开', 'index', [["m.role === 'boss' && OU.isConsignUnit(String(m.orgUnit || '')); }", "false; }"]]],
  ['M2 canPay 不限岗位（集采、本部业务经理等也能记）', 'index', [["m.role === 'boss' && OU.isConsignUnit(String(m.orgUnit || '')); }", "OU.isConsignUnit(String(m.orgUnit || '')); }"]]],
  ['M3 传别家单位不拒', 'custbook', [["if (u && u !== own) return FAIL('只能给本单位客户记打款');", ""]]],
  ['M4 记打款不认本单位客户档', 'custbook', [["if (!(await inArchive(sc.unit, raw))) return FAIL('本单位没有这个客户');\n    const payDate", "const payDate"]]],
  ['M5 canPay 回包恒真', 'custbook', [["const payOk = function (me, sc) { return", "const payOk = function (me, sc) { return true ||"]]]
];
const MI = process.env.D6000_MUT === undefined ? -1 : Number(process.env.D6000_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
const ABS = path.join(L.ROOT, 'cloudfunctions/api/custbook.js');
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl('custbook') });
{ const mm = new Module(ABS, null); mm.filename = ABS; mm.exports = cbMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', { replace: repl('index') });
const CK = require('../cloudfunctions/api/arcalc.js').ckNorm;
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2 }, ev)); };
const JC = '集采分公司', BB = '物资贸易总部';
const CA = 'FAKE_集采甲客户', CB = 'FAKE_本部乙客户';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
let seq = 0;
const rid = () => 'rq-d6000-' + String(++seq).padStart(8, '0');
const pay = (who, unit, cust) => call(who, Object.assign({ action: 'addCustPay', customerName: cust, amountFen: 10000, reqId: rid(), payDate: '2026-11-07' }, unit === undefined ? {} : { ownerUnit: unit }));

(async () => {
  if (MI < 0) console.log('\n【d6000】问597／问678③ 集采领导记本单位客户打款：只认本单位，其余岗位照旧');
  seed(function (X) {
    let i = 0;
    for (const [oid, role, unit] of [['FAKE_Js', 'sales', JC], ['FAKE_Jk', 'keeper', JC], ['FAKE_Jp', 'purchase', JC], ['FAKE_Jb', 'boss', JC], ['FAKE_Bb', 'boss', BB], ['FAKE_Bs', 'sales', BB], ['FAKE_Tb', 'boss', '贸易分公司']]) {
      X.users.push({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (70 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit });
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    // 客户档：甲客户只在集采有往来，乙客户只在本部有往来
    X.plans = (X.plans || []).concat([[JC, CA], [BB, CB]].map(([u, c]) => ({ _id: 'PH6000' + u, schemeCode: 'JH-H6000-' + u, stockOwner: u, status: 'closed', customerName: c, salesOpenid: u === JC ? 'FAKE_Js' : 'FAKE_Bs', _openid: u === JC ? 'FAKE_Js' : 'FAKE_Bs', rows: [], totalWeight: 0, logs: [], createdAt: new Date('2026-10-01') })));
  });
  const n = () => (S.cust_pays || []).length;
  let r, n0 = n();
  r = await pay('FAKE_Jb', JC, CA);
  ok2(r.ok === true && n() === n0 + 1 && S.cust_pays[S.cust_pays.length - 1].ownerUnit === JC, '① 集采领导给集采客户记打款：收，落在集采账　' + msg(r));
  r = await pay('FAKE_Jb', undefined, CA);
  ok2(r.ok === true && n() === n0 + 2, '① 集采领导不传单位：按本人单位记　' + msg(r));
  n0 = n();
  r = await pay('FAKE_Jb', BB, CB);
  ok2(r.ok === false && n() === n0, '① 集采领导传本部单位记本部客户：拒、不写　' + msg(r));
  r = await pay('FAKE_Jb', BB, CA);
  ok2(r.ok === false && n() === n0, '① 集采领导传本部单位记集采客户：拒、不写　' + msg(r));
  r = await pay('FAKE_Jb', undefined, CB);
  ok2(r.ok === false && /本单位没有这个客户/.test(msg(r)) && n() === n0, '① 集采领导记别单位的客户（不传单位）：拒、不写　' + msg(r));
  r = await pay('FAKE_Jb', JC, CB);
  ok2(r.ok === false && n() === n0, '① 集采领导传本单位但客户是本部的：拒、不写　' + msg(r));
  // ①b 本部领导：同集采，只记本部本单位客户
  r = await pay('FAKE_Bb', BB, CB);
  ok2(r.ok === true && n() === n0 + 1 && S.cust_pays[S.cust_pays.length - 1].ownerUnit === BB, '①b 本部领导给本部客户记打款：收，落在本部账　' + msg(r));
  r = await pay('FAKE_Bb', undefined, CB);
  ok2(r.ok === true && n() === n0 + 2, '①b 本部领导不传单位：按本人单位记　' + msg(r));
  n0 = n();
  r = await pay('FAKE_Bb', JC, CA);
  ok2(r.ok === false && n() === n0, '①b 本部领导传集采单位记集采客户：拒、不写　' + msg(r));
  r = await pay('FAKE_Bb', JC, CB);
  ok2(r.ok === false && n() === n0, '①b 本部领导传集采单位记本部客户：拒、不写　' + msg(r));
  r = await pay('FAKE_Bb', undefined, CA);
  ok2(r.ok === false && /本单位没有这个客户/.test(msg(r)) && n() === n0, '①b 本部领导记别单位的客户（不传单位）：拒、不写　' + msg(r));
  r = await pay('FAKE_Bb', BB, CA);
  ok2(r.ok === false && n() === n0, '①b 本部领导传本单位但客户是集采的：拒、不写　' + msg(r));
  r = await call('FAKE_Bb', { action: 'setCustLimit', ownerUnit: BB, customerName: CB, limitFen: 100 });
  ok2(r.ok === false && !(S.cust_books || []).length, '①b 本部领导设额度：仍拒（只开记打款）　' + msg(r));
  r = await call('FAKE_Jb', { action: 'setCustLimit', ownerUnit: JC, customerName: CA, limitFen: 100 });
  ok2(r.ok === false && !(S.cust_books || []).length, '② 集采领导设额度：仍拒（本批只开记打款）　' + msg(r));
  for (const who of ['FAKE_Tb', 'FAKE_Js', 'FAKE_Jk', 'FAKE_Jp', 'FAKE_Bs', 'FAKE_sales', 'FAKE_keeper', 'FAKE_guest']) {
    if (!C.ROLE_OF[who]) continue;
    for (const [u, c] of [[JC, CA], [BB, CB]]) {
      r = await pay(who, u, c);
      ok2(r.ok === false && n() === n0, '② ' + who + '（' + C.ROLE_OF[who] + '）记 ' + u + ' 打款：拒、不写　' + msg(r));
    }
  }
  r = await pay('FAKE_boss', JC, CA);
  ok2(r.ok === true && n() === n0 + 1, '② 公司领导记集采打款：照旧收　' + msg(r));
  r = await pay('FAKE_boss', BB, CB);
  ok2(r.ok === true && n() === n0 + 2, '② 公司领导记本部打款：照旧收　' + msg(r));
  r = await pay('FAKE_admin', JC, CA);
  ok2(r.ok === true && n() === n0 + 3, '② 运维记集采打款：照旧收　' + msg(r));
  r = await call('FAKE_Jb', { action: 'qCustBook', ownerUnit: BB, customerKey: CK(CA) });
  ok2(r.ok === true && r.data.canPay === true && r.data.canEdit === false && r.data.ownerUnit === JC, '③ 集采领导看客户账本：canPay 真、canEdit 假、锁本单位');
  r = await call('FAKE_Jb', { action: 'qCustBooks' });
  ok2(r.ok === true && r.data.canPay === true && r.data.canEdit === false, '③ 集采领导看名单：canPay 真、canEdit 假');
  r = await call('FAKE_Bb', { action: 'qCustBook', ownerUnit: JC, customerKey: CK(CB) });
  ok2(r.ok === true && r.data.canPay === true && r.data.canEdit === false && r.data.ownerUnit === BB, '③ 本部领导看客户账本（传集采单位也锁本部）：canPay 真、canEdit 假、锁本单位');
  r = await call('FAKE_Bb', { action: 'qCustBooks' });
  ok2(r.ok === true && r.data.canPay === true && r.data.canEdit === false, '③ 本部领导看名单：canPay 真、canEdit 假');
  r = await call('FAKE_Bs', { action: 'qCustBooks' });
  ok2(r.ok === true && r.data.canPay === false, '③ 本部业务经理看名单：canPay 假（反证）');
  r = await call('FAKE_Js', { action: 'qCustBooks' });
  ok2(r.ok === true && r.data.canPay === false, '③ 集采业务经理看名单：canPay 假');
  r = await call('FAKE_admin', { action: 'qCustBooks', ownerUnit: JC });
  ok2(r.ok === true && r.data.canPay === true && r.data.canEdit === true, '③ 运维：canPay 真、canEdit 真');

  if (MI >= 0 || process.env.D6000_ONLY) C.finish(MI >= 0 ? 'd6000〔反证 ' + MUTS[MI][0] + '〕' : 'd6000');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6000_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d6000');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
