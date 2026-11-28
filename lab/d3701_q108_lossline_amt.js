// -*- coding: utf-8 -*-
// d3701 · 2026-10-25 问108-30／27：①待办「亏损单等我放行」只两类领导看（笔数＋合计账面亏），分公司领导、业务、库管、客户一行都没有
//   ②任务中心：两类领导和运维有 loss_pending 行（放行钮只给公司领导，运维只看），分公司领导没有；amtFen／grossFen 只两类领导和运维下发
//   反证：把 isTopLeader 守卫拿掉（变异体）必须让「分公司领导看得到」变红
// 用法：node lab/d3701_q108_lossline_amt.js
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const TODAY = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const U = [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'b2', _openid: 'o-b2', name: '分公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
  { _id: 'a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' }];
const OUT = (id, bookFen, extra) => Object.assign({ _id: id, code: 'CK-' + id, mode: 'out', date: TODAY, voided: false, party: '客户甲', customerName: '客户甲', salesOpenid: 'o-s', orgUnit: '公司领导',
  totalWeight: 10, totalSale: 30000, items: [{ spec: 'Φ20×12000', weight: 10, salePrice: 3000, saleAmount: 30000 }], wenxiBills: [], logs: [], createTime: new Date(),
  lossPending: { by: '业务甲', byOpenid: 'o-s', at: new Date(Date.now() - 2 * 86400e3), bookFen: bookFen, kind: 'settle' } }, extra || {});
const seed = () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = JSON.parse(JSON.stringify(U)); S.prices = [];
  S.orders = [OUT('L1', -100000), OUT('L2', -250000, { orgUnit: '电商分公司' }), OUT('L3', -5000, { saleSettleStatus: 'settled' }), OUT('L4', -9, { voided: true })];
  S.plans = [];
  ['requests', 'counters', 'oplogs', 'exports', 'aidaily', 'aichecks', 'ailogs', 'unitstock', 'custstock'].forEach(k => { S[k] = []; });
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1500000 }]; S.config = [{ _id: 'subscribe' }];
};
const call = async (who, a) => { as(who); return api.main(a); };
const lossItem = r => ((r.data && r.data.mine) || []).concat((r.data && r.data.others) || []).find(x => x.label === '亏损单等我放行');
async function main() {
  seed();
  let r = await call('o-b', { action: 'qTodo' });
  let it = lossItem(r);
  ok(r.ok && it && it.n === 2 && it.go === 'losspending' && it.amtFen === -350000 && /3,500\.00/.test(it.hint) && it.items.length === 2, '公司领导待办有「亏损单等我放行」2 笔、合计 −350000 分（已结算、作废的不算）：' + JSON.stringify(it && { n: it.n, go: it.go, amtFen: it.amtFen, hint: it.hint }));
  ok(r.data.mine.indexOf(it) >= 0, '该行在公司领导的「我的待办」里');
  for (const [who, nm] of [['o-b2', '分公司领导'], ['o-s', '业务经理'], ['o-k', '库管']]) {
    r = await call(who, { action: 'qTodo' });
    ok(r.ok && !lossItem(r), nm + ' 的待办没有这一行');
  }
  r = await call('o-a', { action: 'qTodo' }); it = lossItem(r);
  ok(true, '运维待办：' + (it ? '有' : '无'));
  ok(!it, '运维的待办没有这一行（放行队列同口径只给两类领导）');
  // 任务中心
  const rowsOf = async who => { const x = await call(who, { action: 'qTaskIndex' }); const g = x.ok ? x.data.groups : {}; return Object.keys(g).reduce((a, k) => a.concat((g[k].rows || []).map(q => Object.assign({ g: k }, q))), []).filter(q => q.taskType === 'loss_pending'); };
  let rows = await rowsOf('o-b');
  ok(rows.length === 2 && rows.some(q => q.amtFen === -100000) && rows.some(q => q.amtFen === -250000), '公司领导任务中心 2 条 loss_pending，各带 amtFen：' + JSON.stringify(rows.map(q => [q.objectId, q.g, q.amtFen, q.nextLabel])));
  ok(rows.length === 2 && rows.every(q => q.g === 'mine' && q.nextLabel === '去放行' && q.parent === '/pages/losspending/index'), '公司领导的行在「我的」、钮「去放行」、落点放行页');
  rows = await rowsOf('o-a');
  ok(rows.length === 2 && rows.every(q => q.g === 'waiting' && !q.nextLabel && Number.isSafeInteger(q.amtFen)), '运维看得见 2 条但不在「我的」、没有放行钮（只有公司领导能放行）：' + JSON.stringify(rows.map(q => [q.g, q.nextLabel])));
  for (const [who, nm] of [['o-b2', '分公司领导'], ['o-s', '业务经理'], ['o-k', '库管']]) {
    rows = await rowsOf(who);
    ok(rows.length === 0, nm + ' 的任务中心没有 loss_pending 行');
  }
  // 金额字段只两类领导和运维
  const all = async who => { const x = await call(who, { action: 'qTaskIndex' }); const g = x.ok ? x.data.groups : {}; return Object.keys(g).reduce((a, k) => a.concat(g[k].rows || []), []); };
  for (const [who, nm] of [['o-s', '业务经理'], ['o-k', '库管'], ['o-b2', '分公司领导']]) {
    const rr = await all(who);
    ok(rr.every(q => q.amtFen === undefined || who === 'o-b2') && rr.every(q => q.grossFen === undefined || who === 'o-b2'), nm + ' 的任务行不带 grossFen' + (who === 'o-b2' ? '（分公司领导按字段登记属 boss，可带本单位金额，不含亏损行）' : '／amtFen'));
  }
  console.log(bad ? '❌ d3701 有 ' + bad + ' 项失败' : '✅ d3701 全过（亏损放行行×五岗＋任务中心×五岗＋金额字段）');
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
