// d171 · 待办 4.3 对账差额 → 异常待办（2026-09-23）：对出来的差额落成异常、派库管、处理完写原因销号；一张单都不改（事后只能记）。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const settle = load('cloudfunctions/settle/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true }
  ];
  S.orders = [
    { _id: 'o1', code: 'SJTH-1', mode: 'out', date: '2026-09-18', truck: '晋LC4355', voided: false, items: [{ spec: 'Φ28×12000', weight: 28.004, pieces: 10 }], logs: [] },
    { _id: 'o2', code: 'SJTH-2', mode: 'out', date: '2026-09-19', truck: '晋LA0446', voided: false, items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9 }], logs: [] }
  ];
  S.recon_exceptions = []; S.oplogs = []; S.plans = []; S.requests = [];
  const before = JSON.stringify(S.orders);
  console.log('\n【d171】对账差额 → 异常待办');
  // 台账：o1 吨数对不上（28.104），o2 台账没有，多一车台账有系统没有
  const ledger = [
    { date: '2026-09-18', truck: '晋LC4355', spec: 'Φ28×12000', weight: 28.104, pieces: 10 },
    { date: '2026-09-20', truck: '晋M05377', spec: 'Φ16×9000', weight: 5.0, pieces: 2 }
  ];
  const res = settle.__reconCompare(ledger, S.orders, 'out');
  const n = await settle.__saveReconExceptions([['out', res]], 'o-k');
  const rx = S.recon_exceptions;
  ok(n === 3 && rx.length === 3, '落了 3 条：吨数对不上、台账有系统没有、系统有台账没有（' + rx.map(x => x.kind).join('、') + '）');
  const dd = rx.find(x => x.kind === 'detailDiff');
  ok(dd && dd.ledgerW === 28.104 && dd.systemW === 28.004 && dd.orderIds[0] === 'o1' && dd.owner === 'keeper' && dd.status === 'open', '吨数对不上那条：台账 28.104 / 系统 28.004、能点回 o1、派库管');
  ok(JSON.stringify(S.orders) === before, '★ 一张单都没改（事后只能记）');
  await settle.__saveReconExceptions([['out', settle.__reconCompare(ledger, S.orders, 'out')]], 'o-k');
  ok(S.recon_exceptions.length === 3, '再对一次：不重复建');

  console.log('\n待办与处理');
  let t = await call('o-k', { action: 'qTodo' });
  const card = t.data.mine.find(x => x.go === 'recon');
  ok(card && card.n === 3, '库管待办：「库房台账有对不上的」3 条');
  let l = await call('o-s', { action: 'qReconExceptions' });
  ok(!l.ok, '业务经理看不了');
  l = await call('o-b', { action: 'qReconExceptions' });
  ok(l.ok && l.data.length === 3, '领导能看');
  let r = await call('o-b', { action: 'resolveReconException', id: dd._id, note: '看过了' });
  ok(!r.ok, '领导不能销号（归库管）');
  r = await call('o-k', { action: 'resolveReconException', id: dd._id, note: '' });
  ok(!r.ok && /写一句/.test(r.msg), '不写原因：不让销号');
  r = await call('o-k', { action: 'resolveReconException', id: dd._id, note: '台账多记 0.1 吨，已让库房改' });
  ok(r.ok && dd.status === 'resolved' && dd.resolveNote === '台账多记 0.1 吨，已让库房改' && dd.resolvedBy === '姚旭升', '写了原因：销号、留痕（谁、何时、怎么处理的）');
  t = await call('o-k', { action: 'qTodo' });
  ok(t.data.mine.find(x => x.go === 'recon').n === 2, '待办剩 2 条');
  await settle.__saveReconExceptions([['out', settle.__reconCompare(ledger, S.orders, 'out')]], 'o-k');
  ok(dd.status === 'resolved', '已销号的再对出来也不重新打开');
  ok(require('fs').readFileSync(path.join(__dirname, '..', 'miniprogram', 'utils', 'todonav.js'), 'utf8').includes("recon:       '/pages/import/index?recon=1'"), '待办卡点开进导入页（就地处理）');

  console.log(bad ? ('\n❌ d171 有 ' + bad + ' 处不对') : '\n✅ d171 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
