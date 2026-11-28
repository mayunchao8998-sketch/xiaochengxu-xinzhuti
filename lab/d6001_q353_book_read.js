'use strict';
// -*- coding: utf-8 -*-
// d6001 · 问353／问508 公司领导、运维看集采寄存库与集采入库单（进价）；业务经理、别单位领导照旧被拒
//   ① qOwnerStock 点名集采：公司领导、运维、三卡名单人（bookAll）看得到；集采领导只本单位；贸易分公司领导（无 bookAll）、本部领导/业务经理、集采业务经理（别家单位时）拒
//   ② qOrders 点名集采（stockOwner／book）：公司领导、运维、bookAll 拿得到集采入库单（含进价）；同账号点名本部拿本部那本，不混账
//   ③ 反证：D6001_MUT=序号 撤修复必须红
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d6001_q353_book_read.js
const path = require('path'), Module = require('module'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
// 问1004-52 起库管也补单位（过账本闸），M1 只撤三卡人那一支
// 问1025 对齐：云端 qOwnerStock 那行后来加了库管分支，变异锚点随改，M1 仍＝去掉三卡资格那一半、库管分支保留
const MUTS = [
  ['M1 qOwnerStock 不给三卡人补集采、本部', 'index', [["if (bookCanOf(me) || me.role === 'keeper') BOOK_UNITS.forEach(", "if (me.role === 'keeper') BOOK_UNITS.forEach("]]],
  ['M2 qOwnerStock 补单位不看三卡资格（所有人都补）', 'index', [["if (bookCanOf(me) || me.role === 'keeper') BOOK_UNITS.forEach(", "if (true) BOOK_UNITS.forEach("]]]
];
const MI = process.env.D6001_MUT === undefined ? -1 : Number(process.env.D6001_MUT);
const repl = f => (MI >= 0 && MUTS[MI][1] === f) ? MUTS[MI][2].map(x => ({ from: x[0], to: x[1] })) : [];
const ok2 = (c, m) => (MI >= 0 ? (c ? true : (ok(false, m), false)) : ok(c, m));
const api = L.load('cloudfunctions/api/index.js', { replace: repl('index') });
const call = async (w, e) => { as(w); return api.main(Object.assign({ _fv: 2 }, e)); };
const JC = '集采分公司', BB = '物资贸易总部', SPEC = 'Φ16×12000';
const msg = r => (r && (r.msg || (r.ok ? 'ok' : ''))) || '';
const ROLES = [['Top', 'boss', '公司领导', {}], ['Yb', 'boss', '贸易分公司', { bookAll: true }], ['Tb', 'boss', '贸易分公司', {}], ['Jb', 'boss', JC, {}], ['Bb', 'boss', BB, {}],
  ['Js', 'sales', JC, {}], ['Bs', 'sales', BB, {}], ['Jk', 'keeper', JC, {}]];
const owners = async (w, extra) => { const r = await call(w, Object.assign({ action: 'qOwnerStock' }, extra || {})); return r; };
const inOf = (r, unit) => (Array.isArray(r.data) ? r.data : ((r.data && r.data.list) || [])).filter(x => x.mode === 'in' && x.stockOwner === unit);

(async () => {
  if (MI < 0) console.log('\n【d6001】问353／问508 公司领导、运维看集采寄存库与入库单；别的岗位照旧');
  seed(function (X) {
    let i = 0;
    for (const [oid, role, unit, ex] of ROLES) {
      X.users.push(Object.assign({ _id: 'U_' + oid, _openid: oid, name: 'FAKE_人' + (50 + i++), role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }, ex));
      C.ROLE_OF[oid] = role; C.NAME_OF[oid] = X.users[X.users.length - 1].name;
    }
    X.orders = [{ _id: 'in1', code: 'RK-JC', mode: 'in', date: '2026-10-13', stockOwner: JC, orgUnit: JC, items: [{ spec: SPEC, weight: 90, costPrice: 3000, costAmount: 270000, settled: true }] },
      { _id: 'in2', code: 'RK-BB', mode: 'in', date: '2026-10-13', stockOwner: BB, orgUnit: BB, items: [{ spec: SPEC, weight: 50, costPrice: 3100 }] }];
  });
  // ① 寄存库
  for (const w of ['Top', 'Yb', 'FAKE_admin']) {
    let r = await owners(w, { owner: JC });
    ok2(r.ok === true && ((r.data && r.data.specs) || []).some(s => s.spec === SPEC && s.inW === 90), '① ' + w + ' 看集采寄存库：看得到 90 吨　' + msg(r));
    r = await owners(w, { owner: BB });
    ok2(r.ok === true && ((r.data && r.data.specs) || []).some(s => s.spec === SPEC && s.inW === 50), '① ' + w + ' 点名本部：拿到本部那本（50 吨），不混账　' + msg(r));
    r = await owners(w);
    const names = ((r.data && r.data.owners) || []).map(x => x.name);
    ok2(r.ok === true && names.indexOf(JC) >= 0 && names.indexOf(BB) >= 0, '① ' + w + ' 货源名单含集采与本部　' + names.join('、'));
  }
  let r = await owners('Jb', { owner: JC });
  ok2(r.ok === true && ((r.data && r.data.specs) || []).some(s => s.inW === 90), '① 集采领导看本单位库：照旧');
  for (const w of ['Tb', 'Jb', 'Bb', 'Js', 'Bs', 'Jk']) {
    const tgt = (w === 'Jb' || w === 'Js' || w === 'Jk') ? BB : JC;
    r = await owners(w, { owner: tgt });
    ok2(r.ok === false, '① ' + w + '（' + C.ROLE_OF[w] + '）点名 ' + tgt + '：拒　' + msg(r));
  }
  // ② 入库单（进价）
  for (const [w, unit, cost] of [['Top', JC, 3000], ['Yb', JC, 3000], ['FAKE_admin', JC, 3000], ['Top', BB, 3100], ['FAKE_admin', BB, 3100]]) {
    for (const ex of [{ stockOwner: unit }, { book: unit }]) {
      r = await call(w, Object.assign({ action: 'qOrders' }, ex));
      const rows = inOf(r, unit);
      ok2(r.ok === true && rows.length === 1 && rows[0].items[0].costPrice === cost, '② ' + w + ' 点名 ' + Object.keys(ex)[0] + '=' + unit + '：拿到该单位入库单（进价 ' + cost + '）且只有这一本　' + msg(r));
      ok2(r.ok === true && (Array.isArray(r.data) ? r.data : (r.data.list || [])).every(x => x.stockOwner === unit), '② ' + w + ' 点名 ' + unit + '：没有混进别的账');
    }
  }
  for (const w of ['Tb', 'Bb', 'Bs', 'Jb']) {
    r = await call(w, { action: 'qOrders', stockOwner: w === 'Jb' ? BB : JC });
    ok2(r.ok === false, '② ' + w + ' 点名别单位的入库单：拒　' + msg(r));
    r = await call(w, { action: 'qOrders', book: w === 'Jb' ? BB : JC });
    ok2(!(r.ok === true && inOf(r, w === 'Jb' ? BB : JC).length), '② ' + w + ' 用 book 切别单位的账：拿不到别单位入库单');
  }
  if (MI >= 0 || process.env.D6001_ONLY) C.finish(MI >= 0 ? 'd6001〔反证 ' + MUTS[MI][0] + '〕' : 'd6001');
  for (let i = 0; i < MUTS.length; i++) {
    const x = cp.spawnSync(process.execPath, [__filename], { env: Object.assign({}, process.env, { D6001_MUT: String(i) }), encoding: 'utf8', timeout: 120000 });
    const why = String(x.stdout || '').split('\n').filter(s => /❌/.test(s))[0] || String(x.stderr || '').split('\n').filter(Boolean)[0] || '';
    ok(x.status !== 0 && /❌/.test(String(x.stdout || '')), '反证 ' + MUTS[i][0] + '：变红（退出码 ' + x.status + '）' + (why ? '　' + why.trim().slice(0, 80) : ''));
  }
  C.finish('d6001');
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
