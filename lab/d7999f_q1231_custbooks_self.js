// -*- coding: utf-8 -*-
// 演练 d7999f · 问1231-02：qCustBooks 三本账都出——自营（山晋国贸）／集采分公司／物资贸易总部。
//   自营只有「先款后货」：读客户预付台账（货主为空＝自营），没有赊销额度、没有应收；别家货主的流水不混进来；
//   只给两类领导和运维，业务经理、本单位领导、贸易分公司领导点自营一律拒；账对不上的客户不出部分数。
//   反证：D7999F_MUT=序号 撤掉某条修复整条重跑必须红；无参数运行时逐个子进程跑一遍。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d7999f_q1231_custbooks_self.js
const path = require('path'), cp = require('child_process');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules'), process.env.NODE_PATH || ''].filter(Boolean).join(path.delimiter);
require('module').Module._initPaths();
process.env.TCB_ENV = 'labenv';
const C = require('./v15chain');
const { S, ok, seed, as } = C;
const L = require('./load');
const B1 = '集采分公司', B2 = '物资贸易总部';
const MUTS = [
  ['M1 自营不按货主收窄（别家货主流水混进自营）', [["return r && s_(r.stockOwner) === ''; });", "return !!r; });"]]],
  ['M2 自营不查身份（谁都能看）', [["if (!d.canEdit(me)) return FAIL('没有权限看客户额度');\n    const CC", 'const CC']]],
  ['M3 对不上的客户当 0 出', [["if (sm.state !== 'ok') { unknown++; return; }", "if (sm.state !== 'ok') { sm.prepaidFen = 0; sm.occupiedFen = 0; sm.availableFen = 0; }"]]],
  ['M4 自营带赊销额度', [["credit: { limitFen: 0, occFen: 0, arFen: 0, availFen: 0, flag: '' }, noCredit: true", "credit: { limitFen: 500000, occFen: 0, arFen: 0, availFen: 500000, flag: '' }"]]]
];
const MI = process.env.D7999F_MUT === undefined ? -1 : Number(process.env.D7999F_MUT);
if (MI < 0 && process.argv.length <= 2 && process.env.D7999F_CHILD === undefined) {
  const path2 = __filename; let bad = 0;
  const r0 = cp.spawnSync('node', [path2], { env: Object.assign({}, process.env, { D7999F_CHILD: '1' }), encoding: 'utf8' }); process.stdout.write(r0.stdout || ''); if (r0.status !== 0) bad++;
  MUTS.forEach((m, i) => { const r = cp.spawnSync('node', [path2], { env: Object.assign({}, process.env, { D7999F_CHILD: '1', D7999F_MUT: String(i) }), encoding: 'utf8' }); const red = r.status !== 0; console.log((red ? '  ✓ 反证红 ' : '  ✗ 反证没红 ') + m[0]); if (!red) bad++; });
  console.log(bad ? '❌ d7999f 有 ' + bad + ' 处不对' : '✅ d7999f 全过'); process.exit(bad ? 1 : 0);
}
const repl = (MI >= 0) ? MUTS[MI][1].map(x => ({ from: x[0], to: x[1] })) : [];
const cbMod = L.load('cloudfunctions/api/custbook.js', { replace: repl });
{ const ABS = path.join(L.ROOT, 'cloudfunctions/api/custbook.js'), M = require('module'); const mm = new M(ABS, null); mm.filename = ABS; mm.exports = cbMod; mm.loaded = true; require.cache[ABS] = mm; }
const api = L.load('cloudfunctions/api/index.js', {});
const U = (id, role, unit, extra) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true, orgUnit: unit }, extra || {});
const led = (id, key, kind, fen, owner) => Object.assign({ _id: id, companyKey: key, kind: kind, amountFen: fen, date: '2026-10-20', refCode: kind === 'deposit' ? '' : 'R' + id }, owner === undefined ? {} : { stockOwner: owner });
function seedAll() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ad', 'admin', ''), U('top', 'boss', '公司领导'), U('tr', 'boss', '贸易分公司'), U('c1', 'boss', B1), U('hq', 'boss', B2), U('s1', 'sales', B1),
    U('g1', 'guest', '', { company: '甲公司', companyKey: 'K甲' }), U('g2', 'guest', '', { company: '乙公司', companyKey: 'K乙' })];
  S.cust_credit_ledger = [
    led('a1', 'K甲', 'deposit', 1000000, ''), led('a2', 'K甲', 'occupy', 300000, ''),                    // 自营：存 10,000 占 3,000
    led('a3', 'K乙', 'deposit', 800000),                                                                      // 老流水没有货主字段＝自营
    led('b1', 'K甲', 'deposit', 7700000, B1), led('b2', 'K乙', 'deposit', 6600000, B2),                       // 集采、本部的流水不许混进自营
    { _id: 'bad', companyKey: 'K丁', kind: 'deposit', amountFen: 1.5, date: '2026-10-20', stockOwner: '' }   // 对不上
  ];
  S.cust_books = []; S.cust_pays = []; S.ar_entries = []; S.plans = []; S.orders = [];
}
const call = async (who, ev) => { as(who); return api.main(Object.assign({ _fv: 2, action: 'qCustBooks' }, ev)); };
(async () => {
  const res = [], k = (c, m) => res.push({ c: !!c, m });
  for (const [who, nm] of [['o-ad', '运维'], ['o-top', '公司领导']]) {
    seedAll(); const r = await call(who, { ownerUnit: 'self' });
    const rows = (r.data && r.data.rows) || [], a = rows.find(x => x.customerKey === 'K甲'), b = rows.find(x => x.customerKey === 'K乙');
    k(r.ok && r.data.ownerUnit === 'self' && r.data.selfBook === true, nm + '选自营：回自营账');
    k(a && a.customerName === '甲公司' && a.prepay.paidFen === 1000000 && a.prepay.occFen === 300000 && a.prepay.availFen === 700000, nm + '自营甲：已打款 10,000、占用 3,000、可用 7,000（不含集采 77,000）');
    k(b && b.prepay.paidFen === 800000 && b.prepay.availFen === 800000, nm + '自营乙：老流水（没货主字段）算自营 8,000，不含本部 66,000');
    k(rows.length === 2 && r.data.summary.n === 2 && r.data.summary.unknown === 1, nm + '对不上的客户不出数、只计 unknown=1（不当 0）');
    k(rows.every(x => x.noCredit === true && x.credit.limitFen === 0 && x.credit.arFen === 0 && x.credit.availFen === 0), nm + '自营只有先款后货：赊销额度、应收全 0');
    k(r.data.canPay === false, nm + '自营只读：不开记打款');
    seedAll(); const j = await call(who, { ownerUnit: B1 }), h = await call(who, { ownerUnit: B2 });
    k(j.ok && j.data.ownerUnit === B1 && !j.data.selfBook, nm + '三本账之集采：照旧出集采账');
    k(h.ok && h.data.ownerUnit === B2 && !h.data.selfBook, nm + '三本账之本部：照旧出本部账');
  }
  for (const [who, nm] of [['o-tr', '贸易分公司领导'], ['o-c1', '集采领导'], ['o-hq', '本部领导'], ['o-s1', '业务经理']]) {
    seedAll(); const r = await call(who, { ownerUnit: 'self' });
    k(!r.ok && !JSON.stringify(r).match(/甲公司|1000000|K甲/), nm + '点自营：拒，回包没有数');
  }
  seedAll(); const bad = await call('o-ad', { ownerUnit: '贸易分公司' }); k(!bad.ok, '运维点贸易分公司单位名：仍拒（只认 self、集采、本部）');
  const red = res.filter(x => !x.c);
  if (MI >= 0) { process.exit(red.length ? 1 : 0); }
  res.forEach(x => console.log((x.c ? '  ✓ ' : '  ✗ ') + x.m));
  console.log(red.length ? '❌ d7999f 有 ' + red.length + ' 处失败' : '✅ d7999f 子进程全过'); process.exit(red.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
