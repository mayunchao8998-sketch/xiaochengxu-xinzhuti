// -*- coding: utf-8 -*-
// 演练 d8121 · 问1305-55：贸易分公司业务经理只读看本人名下客户额度（本部账按 cust_books 指定给他的客户，山晋自营账按他名下计划的客户）；
//   别人名下的客户一行不给、集采账不开、canEdit 恒 false（设额度、记打款仍只给两类领导和运维）。
//   反证：D8121_MUT=序号 撤掉某条修复整条重跑必须红；无参数运行时逐个子进程跑一遍。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d8121_q1305_55_trade_sales_readonly.js
const path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const B1 = '集采分公司', B2 = '物资贸易总部';
const MUTS = [
  ['M1 去掉贸易业务经理只读口子（回到一律拒）', [["if (isTradeSales(me)) {", "if (false) {"]]],
  ['M2 本部账不按名下收窄（别人的客户也出）', [["return { unit: HQ_BOOK, mineOnly: true, canEdit: false,", "return { unit: HQ_BOOK, mineOnly: false, canEdit: false,"]]],
  ['M3 只读口子带编辑权（canEdit 变 true）', [["return { unit: HQ_BOOK, mineOnly: true, canEdit: false,", "return { unit: HQ_BOOK, mineOnly: true, canEdit: true,"]]],
  ['M4 集采账也放开（点集采不拒）', [["if (u && u !== HQ_BOOK) return { err: '没有权限看客户额度' };", ""]]],
  ['M5 自营账不按名下收窄', [["if (tradeSales) {   // 名下客户", "if (false) {   // 名下客户"]]],
  ['M6 自营账只读口子带编辑权', [["mineOnly: tradeSales, canEdit: !tradeSales,", "mineOnly: tradeSales, canEdit: true,"]]]
];
const MI = process.env.D8121_MUT === undefined ? -1 : Number(process.env.D8121_MUT);
if (MI < 0 && process.argv.length <= 2 && process.env.D8121_CHILD === undefined) {
  const path2 = __filename; let bad = 0;
  const r0 = cp.spawnSync('node', [path2], { env: Object.assign({}, process.env, { D8121_CHILD: '1' }), encoding: 'utf8' }); process.stdout.write(r0.stdout || ''); if (r0.status !== 0) bad++;
  MUTS.forEach((m, i) => { const r = cp.spawnSync('node', [path2], { env: Object.assign({}, process.env, { D8121_CHILD: '1', D8121_MUT: String(i) }), encoding: 'utf8' }); const red = r.status !== 0; console.log((red ? '  ✓ 反证红 ' : '  ✗ 反证没红 ') + m[0]); if (!red) bad++; });
  console.log(bad ? '❌ d8121 有 ' + bad + ' 处不对' : '✅ d8121 全过'); process.exit(bad ? 1 : 0);
}
const repl = (MI >= 0) ? MUTS[MI][1].map(x => ({ from: x[0], to: x[1] })) : [];
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl });
{ const ABS = path.join(L.ROOT, 'cloudfunctions/api/custbook.js'), M = require('module'); const mm = new M(ABS, null); mm.filename = ABS; mm.exports = cbMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', {});
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, orgUnit: unit }, extra || {});
const led = (id, key, kind, fen, owner) => Object.assign({ _id: id, companyKey: key, kind: kind, amountFen: fen, date: '2026-10-20', refCode: kind === 'deposit' ? '' : 'R' + id }, owner === undefined ? {} : { stockOwner: owner });
const IDS = ['o-ts1'];
function seedAll() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'admin', ''), U('top', 'boss', '公司领导'), U('ts1', 'sales', '贸易分公司'), U('ts2', 'sales', '贸易分公司'), U('c1', 'boss', B1), U('s1', 'sales', B1),
    U('g1', 'guest', '', { company: '甲公司', companyKey: 'K甲' }), U('g2', 'guest', '', { company: '乙公司', companyKey: 'K乙' })];
  S.cust_credit_ledger = [led('a1', 'K甲', 'deposit', 1000000, ''), led('a2', 'K乙', 'deposit', 800000, '')];   // 自营：甲、乙各一笔预付
  S.cust_books = [
    { _id: 'cb1', ownerUnit: B2, customerKey: '甲公司', customerName: '甲公司', limitFen: 1e9, mgrOpenid: 'o-ts1' },
    { _id: 'cb2', ownerUnit: B2, customerKey: '乙公司', customerName: '乙公司', limitFen: 1e9, mgrOpenid: 'o-ts2' },
    { _id: 'cb3', ownerUnit: B1, customerKey: '甲公司', customerName: '甲公司', limitFen: 1e9, mgrOpenid: 'o-s1' }];
  S.cust_pays = []; S.ar_entries = []; S.orders = [];
  S.plans = [{ _id: 'p1', customerName: '甲公司', salesOpenid: 'o-ts1', stockOwner: '', status: 'approved', payTerm: 'cash', rows: [] },
    { _id: 'p2', customerName: '乙公司', salesOpenid: 'o-ts2', stockOwner: '', status: 'approved', payTerm: 'cash', rows: [] }];
}
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2, action: 'qCustBooks' }, ev)); };
(async () => {
  const res = [], k = (c, m) => res.push({ c: !!c, m });
  // 本部账：只出指定给本人的客户，只读
  seedAll(); let r = await call('o-ts1', { ownerUnit: B2 });
  let rows = (r.data && r.data.rows) || [];
  k(r.ok, '贸易业务经理看本部账：给看（' + (r.msg || '') + '）');
  k(r.ok && r.data.ownerUnit === B2 && r.data.mineOnly === true && r.data.canEdit === false && r.data.canPay === false, '本部账：只看本人名下、canEdit／canPay 都是 false');
  k(rows.length === 1 && rows[0].customerKey === '甲公司', '本部账只有名下客户甲公司一行，别人的乙公司不出（实 ' + rows.map(x => x.customerKey).join(',') + '）');
  seedAll(); r = await call('o-ts2', { ownerUnit: B2 });
  k(r.ok && ((r.data && r.data.rows) || []).length === 1 && r.data.rows[0].customerKey === '乙公司', '另一位贸易业务经理只看到自己的乙公司');
  seedAll(); r = await call('o-ts1', { ownerUnit: B1 });
  k(!r.ok && !JSON.stringify(r).match(/甲公司/), '点集采账：拒、回包没有数');
  seedAll(); r = await call('o-ts1', { ownerUnit: 'self' });
  rows = (r.data && r.data.rows) || [];
  k(r.ok && r.data.selfBook === true && r.data.canEdit === false && r.data.mineOnly === true && r.data.canPay === false, '自营账：只读（canEdit／canPay 都 false）');
  k(rows.length === 1 && rows[0].customerKey === 'K甲' && !JSON.stringify(r).match(/乙公司|K乙/), '自营账只出名下客户甲，别人的乙不出也不泄（实 ' + rows.map(x => x.customerKey).join(',') + '）');
  // 只读：设额度、记打款仍拒
  seedAll(); r = await call('o-ts1', { action: 'setCustLimit', ownerUnit: B2, customerKey: '甲公司', book: 'credit', limitFen: 100 });
  k(!r.ok, '设赊销额度：仍只给领导运维（拒）');
  seedAll(); r = await call('o-ts1', { action: 'addCustPay', ownerUnit: B2, customerKey: '甲公司', amountFen: 100 });
  k(!r.ok, '记打款：仍拒');
  // 其他人不受影响：集采业务经理点自营仍拒、点本部拒；运维照旧
  seedAll(); r = await call('o-s1', { ownerUnit: 'self' }); k(!r.ok, '集采业务经理点自营：仍拒');
  seedAll(); r = await call('o-ad', { ownerUnit: B2 }); k(r.ok && r.data.canEdit === true && r.data.rows.length >= 2, '运维看本部账：全出、可编辑，不受影响');
  const red = res.filter(x => !x.c);
  if (MI >= 0) { process.exit(red.length ? 1 : 0); }
  res.forEach(x => console.log((x.c ? '  ✓ ' : '  ✗ ') + x.m));
  console.log(red.length ? '❌ d8121 有 ' + red.length + ' 处失败' : '✅ d8121 子进程全过'); process.exit(red.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
