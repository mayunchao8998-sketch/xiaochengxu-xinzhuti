'use strict';
// -*- coding: utf-8 -*-
// d7184 · 问1004 戊1（本部）：现红＝坐实「本部物采自己就能把发货表导进本部的库」，与判据「本部入库只给运维」不符（待审核裁口径后再定修不修）
//   正对照：运维导入本部成功；集采物采导入集采成功（集采入库归物采，不在此判）。
//   反证：D7184_MUT=1 在 shipImport 进门处补「本部货主只运维可导」→ 全绿
const path = require('path'), Module = require('module');
process.env.UNITSTOCK_LEGACY_NEW = process.env.UNITSTOCK_LEGACY_NEW || '1';
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
Module._initPaths();
process.env.TCB_ENV = 'labenv';
require('./clock_after_launch');
const C = require('./v15chain');
const { S, as, seed } = C;
const L = require('./load');
const MUT = Number(process.env.D7184_MUT || 0);
const JC = '集采分公司', HQ = '物资贸易总部', SPEC = 'Φ16×12000';
let total = 0, bad = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const settle = L.load('cloudfunctions/settle/index.js', {});
const main0 = settle.main;
const quiet = async f => { const lg = console.log; console.log = () => {}; try { return await f(); } catch (e) { return { ok: false, msg: '异常：' + (e && e.message) }; } finally { console.log = lg; } };
const st = (who, ev) => quiet(async () => { as(who); if (MUT === 1 && ev.action === 'shipImport' && ev.stockOwner === HQ && C.ROLE_OF[who] !== 'admin') return { ok: false, msg: '本部入库只给运维（反证桩）' }; return main0(ev); });
const srow = (tk, w) => ({ ticketNo: tk, date: '2026-09-05', grade: 'HRB400E', spec: SPEC, pieces: w / 2, weight: w, truck: 'FAKE_车' + tk, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
const inW = ow => (S.orders || []).filter(o => o.mode === 'in' && o.stockOwner === ow).reduce((n, o) => n + Number(o.totalWeight || (o.items || []).reduce((a, i) => a + Number(i.weight || 0), 0)), 0);
(async () => {
  console.log('\n【d7184】本部入库谁能做' + (MUT ? '（反证 M' + MUT + '）' : ''));
  seed(function (X) { X.orders = [];
    [['o-ph', 'purchase', HQ], ['o-pj', 'purchase', JC]].forEach(([id, role, unit]) => { X.users.push({ _id: 'U' + id, _openid: id, name: '人' + id, role: role, status: 'active', phoneVerified: true, phone: C.fakePhone(), company: C.IC, orgUnit: unit }); C.ROLE_OF[id] = role; C.NAME_OF[id] = '人' + id; }); });
  let r = await st('o-ph', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: HQ, rows: [srow('FH-H-1', 30)], reqId: 'rq-d7184-000000000001' });
  ok(r && r.ok === true && inW(HQ) === 30, '问1004-44 裁定：本部物采导入本部发货表成功、进本部账（按登记单位）　' + ((r && r.msg) || ''));
  r = await st('FAKE_admin', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: HQ, rows: [srow('FH-H-2', 20)], reqId: 'rq-d7184-000000000002' });
  ok(r && r.ok === true, '正对照：运维导入本部成功　' + ((r && r.msg) || ''));
  r = await st('o-ph', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [srow('FH-X-1', 5)], reqId: 'rq-d7184-000000000004' });
  ok(!(r && r.ok) && inW(JC) === 0, '守卫：本部物采只能进本部账，导入集采账被拒、不落库');
  r = await st('o-pj', { action: 'shipImport', warehouse: '闻喜承岳库', stockOwner: JC, rows: [srow('FH-J-1', 10)], reqId: 'rq-d7184-000000000003' });
  ok(r && r.ok === true && inW(JC) === 10, '正对照：集采物采导入集采成功');
  console.log(bad ? '\nd7184 未通过：' + bad + ' 项失败，' + (total - bad) + ' 项通过' : '\nd7184 全部通过：' + total + ' 项');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error('演练异常', e && e.stack || e); process.exit(2); });
