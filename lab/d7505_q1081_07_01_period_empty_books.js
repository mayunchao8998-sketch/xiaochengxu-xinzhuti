// -*- coding: utf-8 -*-
'use strict';
// d7505 · 问1081-07-01 审批首页「本周没有出入库」（periodEmpty）对集采、本部两本账：本账本周有单、有计划就不报「没有」
//   现象（修前）：集采、本部领导的本账单据、计划货主就是本单位，activity 只数自营（丢 stockOwner 非空）→ 本账有单也报「本周还没有出入库」。
//   这里走真 qApproveSug（本地桩）：本账有出库单／有计划 → empty:false；本账只有别账的单、作废单、上周的单 → empty:true；贸易分公司领导（自营）行为不变。
//   反证：撤修（d7505m 去掉取本账去货主标记）→ 本演练必须变红。
const path = require('path'), Module = require('module');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
Module._initPaths();
const { load, S, as } = require('./load');
const NOW = Date.UTC(2026, 9, 25, 4, 0, 0); Date.now = () => NOW;   // 周日中午（北京），本周一＝10-19
const JC = '集采分公司', BB = '物资贸易总部', TR = '贸易分公司';
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  不过 ' + m); } };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const ord = (id, date, own, unit, x) => Object.assign({ _id: id, code: id, mode: 'out', date, stockOwner: own, orgUnit: unit, items: [{ spec: '螺纹钢Φ25×12000', weight: 10 }] }, x || {});
const plan = (id, own, unit, ct, x) => Object.assign({ _id: id, code: id, status: 'pending', stockOwner: own, orgUnit: unit, createTime: ct, totalWeight: 5 }, x || {});
const IN_WEEK = '2026-10-22', LAST_WEEK = '2026-10-14', CT_IN = new Date('2026-10-22T09:00:00+08:00'), CT_OLD = new Date('2026-10-14T09:00:00+08:00');
async function run(unit, orders, plans) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('b', 'boss', { orgUnit: unit })]; S.orders = orders; S.plans = plans || []; S.requests = []; ['counters', 'oplogs'].forEach(c => { S[c] = []; });
  as('o-b'); const api = load('cloudfunctions/api/index.js');
  const r = await api.main({ action: 'qApproveSug' });
  return r && r.ok && r.data ? r.data.periodEmpty : null;
}
const emp = pe => pe && pe.empty === true, act = pe => pe && pe.empty === false;
(async () => {
  for (const [u, o] of [[JC, BB], [BB, JC]]) {
    ok(act(await run(u, [ord('A1', IN_WEEK, u, u)])), u + '：本周本账有出库单 → 不报「没有出入库」');
    ok(act(await run(u, [], [plan('P1', u, u, CT_IN)])), u + '：本周本账有计划 → 不报「没有出入库」');
    ok(emp(await run(u, [ord('A2', IN_WEEK, o, o), ord('A3', IN_WEEK, '', TR)])), u + '：本周只有别账、自营的单 → 仍报「没有」（别账的动静不算本账）');
    ok(emp(await run(u, [ord('A4', IN_WEEK, u, u, { voided: true })])), u + '：本周本账只有作废单 → 仍报「没有」');
    ok(emp(await run(u, [ord('A5', LAST_WEEK, u, u)], [plan('P2', u, u, CT_OLD)])), u + '：本账的单和计划都在上周 → 仍报「没有」');
    ok(emp(await run(u, [], [plan('P3', u, u, CT_IN, { voided: true })])), u + '：本周本账只有作废计划 → 仍报「没有」');
    ok(emp(await run(u, [ord('A6', IN_WEEK, o, u)])), u + '：别账货主的单（本单位代录）→ 不算本账，仍报「没有」');
  }
  ok(act(await run(TR, [ord('A7', IN_WEEK, '', TR)])), '贸易分公司领导：本周自营有出库单 → 不报「没有」（自营行为不变）');
  ok(emp(await run(TR, [ord('A8', IN_WEEK, JC, JC)])), '贸易分公司领导：本周只有集采账的单 → 仍报「没有」（寄存账不算自营）');
  ok(emp(await run(TR, [])), '贸易分公司领导：本周什么都没有 → 报「没有」');
  console.log('d7505 ' + (fail ? '未通过：' + fail + ' 项不过，' + pass + ' 项通过' : '全部通过：' + pass + ' 项')); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
