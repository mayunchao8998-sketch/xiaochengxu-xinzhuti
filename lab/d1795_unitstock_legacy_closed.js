// d1795 · 2026-10-15 审核裁定 3：过渡期旧 unitstock 只读、不再新建。
//   旧写接口里「新建类」三个（submitUnitIn / submitUnitOut / proposeUnitOpening）服务端直接拒；
//   旧数据照常读，已有的旧单后续动作（检、认、取消等）照常办；runall 与老演练用 UNITSTOCK_LEGACY_NEW=1 放开。
// 反证：去掉分发处那一行，三个新建都又能建出来。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const req = x => 'fixture-request-' + x + '-0000000000000000';
const GATE = "if (UNIT_NEW_CLOSED.indexOf(action) >= 0 && process.env.UNITSTOCK_LEGACY_NEW !== '1') return fail('单位寄存货已并入出库计划与入库导入，旧入口不再新建');";
function reset() {
  S.users = [
    { _id: 'fs', _openid: 'fs-t', name: 'fixture', role: 'sales', status: 'active', orgUnit: '集采分公司' },
    { _id: 'fp', _openid: 'fp-t', name: 'fixture', role: 'purchase', status: 'active', orgUnit: '贸易分公司', unitStockReadUnits: ['集采分公司'], unitStockSubmitUnits: ['集采分公司'] },
    { _id: 'fk', _openid: 'fk-t', name: 'fixture', role: 'keeper', status: 'active', orgUnit: '贸易分公司' }
  ];
  for (const n of ['unit_stock_jobs', 'unit_stock_bal', 'unit_stock_ledger', 'unit_stock_fixes', 'unit_stock_diffs', 'counters', 'orders', 'plans', 'prices', 'requests', 'reqResults']) S[n] = [];
}
const inEv = k => ({ action: 'submitUnitIn', _fv: 2, reqId: req(k), unit: '集采分公司', date: '2026-10-04', truck: 'FAKE_TRUCK', driver: 'fixture', driverPhone: '', rows: [{ spec: 'Φ16×9000', pieces: 2, weight: 1 }] });
(async () => {
  console.log('\n【d1795】旧 unitstock 新建入口关闭');
  const api = load('cloudfunctions/api/index.js');
  // 先放开，造一张旧入库单（模拟迁移前已有的旧数据）
  process.env.UNITSTOCK_LEGACY_NEW = '1'; reset(); as('fs-t');
  let r = await api.main(inEv('seed'));
  ok(r.ok && r.data.id && S.unit_stock_jobs.length === 1, '1 放开开关时旧入口能建（造旧数据）');
  const id = r.data.id;
  delete process.env.UNITSTOCK_LEGACY_NEW;
  const n0 = S.unit_stock_jobs.length;
  as('fs-t');
  r = await api.main(inEv('new1'));
  ok(r.ok === false && /并入/.test(r.msg || '') && S.unit_stock_jobs.length === n0, '2 默认：submitUnitIn 被拒，且没新建（' + (r.msg || '') + '）');
  r = await api.main({ action: 'submitUnitOut', _fv: 2, reqId: req('out1'), unit: '集采分公司', rows: [{ spec: 'Φ16×9000', pieces: 1, weight: 0.5 }] });
  ok(r.ok === false && /并入/.test(r.msg || '') && S.unit_stock_jobs.length === n0, '3 默认：submitUnitOut 被拒');
  r = await api.main({ action: 'proposeUnitOpening', _fv: 2, reqId: req('open1'), unit: '集采分公司', rows: [{ spec: 'Φ16×9000', pieces: 1, weight: 0.5 }] });
  ok(r.ok === false && /并入/.test(r.msg || '') && S.unit_stock_jobs.length === n0, '4 默认：proposeUnitOpening 被拒');
  // 旧数据只读照常；旧单后续动作照办
  r = await api.main({ action: 'qUnitStockDoc', id: id });
  ok(r.ok && r.data && Number.isInteger(r.data.rev), '5 旧单照常能读（qUnitStockDoc）');
  r = await api.main({ action: 'qUnitStockJobs' });
  ok(r.ok, '6 旧单列表照常能读（qUnitStockJobs）');
  r = await api.main({ action: 'qUnitStockBal' });
  ok(r.ok, '7 旧余额照常能读（qUnitStockBal）');
  as('fp-t');
  const d = await api.main({ action: 'qUnitStockDoc', id: id });
  const chk = await api.main({ action: 'checkUnitIn', _fv: 2, reqId: req('check'), id: id, seenRev: d.data.rev });
  ok(chk.ok, '8 旧单后续动作（核对 checkUnitIn）不受影响（' + (chk.msg || 'ok') + '）');
  // 反证：去掉分发处这一行，新建又通了
  const open = load('cloudfunctions/api/index.js', { drop: [GATE] });
  reset(); as('fs-t');
  r = await open.main(inEv('cp1'));
  ok(r.ok === true && S.unit_stock_jobs.length === 1, '9 反证：去掉关闭的那一行，submitUnitIn 又能新建 → 判定会红');
  console.log(bad ? '\n❌ d1795 有 ' + bad + ' 处不对' : '\n✅ d1795 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
