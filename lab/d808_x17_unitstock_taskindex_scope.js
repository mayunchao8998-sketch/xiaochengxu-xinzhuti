// d808 · 2026-10-04 X-17（I-09，非闻喜库部分）：单位寄存与任务索引的单位范围
// ① 别单位的寄存单号直开（qUnitStockDoc）：业务经理、分公司领导一律「无权限或不存在」，与不存在的号同一句；本单位的能开
// ② 任务索引 qTaskIndex：分公司领导只含本单位的计划与寄存单；客户（只有本家公司）不含任何内部行；库管看全部；传 unit/orgUnit 不生效
// 闻喜库部分按用户令只记录、不演练。样本 FAKE_ 前缀，本地桩
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
(async () => {
  console.log('\n【d808】X-17 寄存单号直开与任务索引的单位范围');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  const mu = (id, role, unit, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: 'FAKE_' + id, role, status: 'active', phoneVerified: true, orgUnit: unit }, x || {});
  const DS = '物资贸易总部', TJ = '集采分公司';
  S.users = [mu('sD', 'sales', DS), mu('sT', 'sales', TJ), mu('bD', 'boss', DS), mu('bT', 'boss', TJ), mu('k', 'keeper', ''), mu('g', 'guest', '', { company: 'FAKE_C', companyKey: 'FAKE_C', companyRole: 'owner' })];
  for (const c of ['orders', 'plans', 'requests', 'reqResults', 'reqVerify', 'customer_stock_jobs', 'cust_stock_applies', 'unit_stock_jobs', 'unit_stock_fixes', 'unit_stock_diffs', 'diff_cases', 'inbound_holds', 'pendingReassign']) S[c] = [];
  S.plans = [{ _id: 'pD', _openid: 'o-sD', salesOpenid: 'o-sD', status: 'pending', orgUnit: DS, stockOwner: DS, rows: [], trucks: [], logs: [] }, { _id: 'pT', _openid: 'o-sT', salesOpenid: 'o-sT', status: 'pending', orgUnit: TJ, stockOwner: TJ, rows: [], trucks: [], logs: [] }];
  S.unit_stock_jobs = [{ _id: 'usj_D', createdBy: 'o-sD', unit: DS, direction: 'out', status: 'pending_approval', rows: [], rev: 0 }, { _id: 'usj_T', createdBy: 'o-sT', unit: TJ, direction: 'out', status: 'pending_approval', rows: [], rev: 0 }];
  S.counters = []; S.oplogs = [];
  const go = async (w, ev) => { as(w); return api.main(ev); };
  const rows = r => Object.values(r.data.groups).flatMap(g => g.rows || []).map(x => x.objectId);
  const NOPE = '无权限或不存在';
  const a = await go('o-sT', { action: 'qUnitStockDoc', id: 'usj_D' }), b = await go('o-bT', { action: 'qUnitStockDoc', id: 'usj_D' }), c = await go('o-sT', { action: 'qUnitStockDoc', id: 'nope' });
  ok(!a.ok && !b.ok && !c.ok && a.msg === NOPE && JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) === JSON.stringify(c), '集采业务经理 / 集采领导直开本部的寄存单号：与不存在的号同一句「' + NOPE + '」');
  ok((await go('o-sD', { action: 'qUnitStockDoc', id: 'usj_D' })).ok && (await go('o-bD', { action: 'qUnitStockDoc', id: 'usj_D' })).ok, '本部业务经理、本部领导开本单位的寄存单：能');
  const g = await go('o-g', { action: 'qUnitStockDoc', id: 'usj_D' });
  ok(!g.ok && !/usj_D|本部/.test(JSON.stringify(g)), '客户直开寄存单号：拒：' + g.msg);
  let r = await go('o-bT', { action: 'qTaskIndex' });
  ok(r.ok && rows(r).sort().join() === 'pT,usj_T', '集采领导的任务索引：只有 pT、usj_T：' + (r.ok ? rows(r).join() : r.msg));
  r = await go('o-bT', { action: 'qTaskIndex', unit: DS, orgUnit: DS, companyKey: 'FAKE_C' });
  ok(r.ok && rows(r).sort().join() === 'pT,usj_T' && !/pD|usj_D/.test(JSON.stringify(r)), '集采领导塞本部的 unit / orgUnit：不生效');
  r = await go('o-bD', { action: 'qTaskIndex' });
  ok(r.ok && !/pT|usj_T/.test(JSON.stringify(r)), '本部领导的任务索引：看不到集采的行');
  r = await go('o-g', { action: 'qTaskIndex' });
  ok(r.ok && rows(r).length === 0 && !/pD|pT|usj_/.test(JSON.stringify(r)), '客户的任务索引：没有任何内部计划 / 寄存单行');
  r = await go('o-k', { action: 'qTaskIndex' });
  ok(r.ok && ['pD', 'pT', 'usj_D', 'usj_T'].every(x => rows(r).indexOf(x) >= 0), '库管（全局岗）的任务索引：两个单位的都在');
  console.log(bad ? '\n❌ d808 有 ' + bad + ' 条不过' : '\n✅ d808 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
