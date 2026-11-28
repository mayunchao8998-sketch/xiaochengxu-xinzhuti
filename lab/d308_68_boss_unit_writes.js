// d308 · 2026-09-25 本机代码：审核 5bp 第 68 条——领导的写动作按单位拦；预付记删、改额度只本部公司领导和运维（用户定 U22「不能」）
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
const O = (id, unit, x) => Object.assign({ _id: id, code: 'SJTH-' + id, mode: 'out', date: '2026-09-20', orgUnit: unit, voided: false, wbRequired: true, exported: true, items: [], logs: [] }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('bE', 'boss', { orgUnit: '集采分公司' })];
  S.orders = [O('T1', '贸易分公司', { unsealed: true }), O('E1', '集采分公司', { unsealed: true })];
  S.millstock = [{ _id: 'CONFIG', fundLimit: 1000000, fundBatches: [{ id: 'FB0', date: '2026-09-01', amount: 1000000, note: '', byName: 'x', at: new Date() }] }];
  ['plans', 'requests', 'counters', 'oplogs', 'reqResults'].forEach(c => { S[c] = []; });
}
const call = async (who, ev) => { as(who); return api.main(ev); };
const T = () => S.orders.find(o => o._id === 'T1'), E = () => S.orders.find(o => o._id === 'E1');
(async () => {
  console.log('\n【d308】68 领导写动作按单位拦、预付只本部公司领导和运维');
  seed();
  let r = await call('o-bE', { action: 'sealTodo', ids: ['T1', 'nope', 'E1'], why: '演练封账' });
  const sk = (r.data && r.data.skipped) || [];
  ok(r.ok && !T().todoSealed && E().todoSealed && sk.length === 2 && sk.every(x => x.why === '无权限或不存在' && !x.code), '★ 68-1 分公司领导批量封账：别单位那张当不存在（同一句、不回单号），本单位那张照关');
  seed();
  const w1 = await call('o-bE', { action: 'waiveWb', id: 'T1', why: '演练放行' }), w0 = await call('o-bE', { action: 'waiveWb', id: 'nope', why: '演练放行' });
  ok(!w1.ok && w1.msg === '无权限或不存在' && w1.msg === w0.msg && T().wbRequired === true, '★ 68-2 分公司领导放行别单位的盖章单：同「不存在」一句，库不动');
  const re1 = await call('o-bE', { action: 'resealOrder', id: 'T1' }), re0 = await call('o-bE', { action: 'resealOrder', id: 'nope' });
  ok(!re1.ok && re1.msg === '无权限或不存在' && re1.msg === re0.msg && T().unsealed === true, '★ 68-3 分公司领导重新封账别单位的单：同「不存在」一句，库不动');
  const ok4 = [await call('o-bE', { action: 'waiveWb', id: 'E1', why: '本单位放行' }), await call('o-bE', { action: 'resealOrder', id: 'E1' }), await call('o-bt', { action: 'waiveWb', id: 'T1', why: '公司领导放行' })];
  ok(ok4.every(x => x.ok), '68-4 本单位的、公司领导的照常办');
  seed();
  const f = [await call('o-bE', { action: 'addFundBatch', date: '2026-09-25', amount: 100 }), await call('o-bE', { action: 'delFundBatch', id: 'FB0' }), await call('o-bE', { action: 'setFundLimit', fundLimit: 2000000 })];
  ok(f.every(x => !x.ok) && S.millstock[0].fundBatches.length === 1 && S.millstock[0].fundLimit === 1000000, '★ 68-5 分公司领导记预付、删预付、改额度：都拒，库不动（U22 定「不能」）（' + f.map(x => x.msg).join(' / ') + '）');
  const g = [await call('o-bt', { action: 'addFundBatch', date: '2026-09-25', amount: 100 }), await call('o-a', { action: 'addFundBatch', date: '2026-09-25', amount: 200 })];
  // 2026-10-11 用户令①（运维看和改都放开）：原 !g[1].ok（运维被拒）、合计 1000100 → 现 g[1].ok（运维能记）、合计 1000300（100 万 + 公司领导 100 + 运维 200）；
  // 负例（分公司领导被拒、库不动）仍由上面 68-5 担着
  ok(g[0].ok && g[1].ok && S.millstock[0].fundLimit === 1000300,
    '68-6 公司领导记预付成功；运维也能记（2026-10-11 用户令①，原 10-04 关闭）');
  // 2026-09-26 审核 5cg：三行必须在权限表里、领导一列是「本单位」；再绕开权限闸（直接调动作函数）测服务端那层
  const PT = require('../miniprogram/utils/permtable.js');
  const rows = ['waiveWb', 'sealTodo', 'resealOrder'].map(a => PT.RULES.find(r => r.action === a));
  ok(rows.every(r => r && r.roles.boss === 'unit' && r.roles.admin === 'any'), '68-7 三行都在权限表里，领导一列「本单位」、运维「任意」');
  seed();
  const apiT = api._t || {};
  if (typeof apiT.actWaiveWb === 'function' && typeof apiT.actResealOrder === 'function') {
    const meE = S.users.find(u => u._openid === 'o-bE');
    const d1 = await apiT.actWaiveWb(meE, { id: 'T1', why: '绕闸' }), d2 = await apiT.actResealOrder(meE, { id: 'T1' });
    ok(!d1.ok && !d2.ok && d1.msg === '无权限或不存在' && d2.msg === '无权限或不存在' && T().wbRequired === true && T().unsealed === true, '★ 68-8 绕开权限闸直接调：服务端这层照样按单位拦');
  } else ok(false, '68-8 api._t 没导出 actWaiveWb / actResealOrder，测不了服务端那层');

  console.log(bad ? '\n❌ d308 有 ' + bad + ' 处不对' : '\n✅ d308 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
