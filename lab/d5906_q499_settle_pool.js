// d5906 · 问499 复查8：对账单（stmtRecon）、库房台账对账（warehouseRecon）的单据池按人所属单位取，三家互不进对方池。
// 用 Excel 解析桩实跑：自营上传「甲公司」对账单，本部、集采各有一张同客户同日同规格的寄存出库单，自营人员不得匹配到。
// 反证：Q499P_UNDO=<k> 重跑，撤掉对应修复必须红（stmt：对账单池；own：集采按本单位取；wh：台账池）。末行「结果：…」。
'use strict';
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const stub = require('./stubs/wx-server-sdk.js');
const IDX = path.join(__dirname, '..', 'cloudfunctions/settle/index.js');
const IDX_BAK = fs.readFileSync(IDX, 'utf8');
const UNDO = process.env.Q499P_UNDO || '';
const MUTS = {
  stmt: [["CONSIGN_UNITS_X.indexOf(String(o.stockOwner || '')) < 0; });   // 问499 复查8：自营人员的池", "String(o.stockOwner || '') !== '集采分公司'; });   // 问499 复查8：自营人员的池"]],
  own: [["owner: (String(me.orgUnit || '') === require('./orgunits.js').CS_UNIT && me.role !== 'admin') ? require('./orgunits.js').CS_UNIT : '' });", "owner: '' });"]],
  wh: [["      else if (_role !== 'admin') allOrders = allOrders.filter(", "      else if (false) allOrders = allOrders.filter("]]
};
if (UNDO) {
  if (!MUTS[UNDO]) { console.log('未知反证：' + UNDO); process.exit(2); }
  let s = IDX_BAK, hit = 0;
  MUTS[UNDO].forEach(a => { if (s.indexOf(a[0]) >= 0) { s = s.replace(a[0], a[1]); hit++; } });
  if (!hit) { console.log('撤修锚点没找到：' + UNDO); process.exit(2); }
  fs.writeFileSync(IDX, s);
}
process.on('exit', () => { if (UNDO) fs.writeFileSync(IDX, IDX_BAK); });
const settle = load('cloudfunctions/settle/index.js');
const XLSX = require('xlsx');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, uid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function wb(sheets) { const w = XLSX.utils.book_new(); Object.keys(sheets).forEach(k => XLSX.utils.book_append_sheet(w, XLSX.utils.aoa_to_sheet(sheets[k]), k)); return XLSX.write(w, { type: 'buffer', bookType: 'xlsx' }); }
const bill = (truck, rows) => ({ truck, shipDate: '2026-10-01', billNo: 'D' + truck, rows });
const mk = (id, owner, truck, by) => ({ _id: id, mode: 'out', showCode: id, date: '2026-10-01', truck: truck, party: '甲公司', stockOwner: owner, salesOpenid: by || 'o-s', items: [{ spec: 'Φ25', weight: 30, salePrice: 3500, truck }], warehouseBills: [bill(truck, [{ spec: 'Φ25', weight: 30 }])] });
// 对账单：自营晋A1、本部晋A9、集采晋A8 三车同规格同吨位
const STMT = wb({ Sheet1: [['甲公司 10 月对账单'], ['日期', '车号', '规格', '吨位', '单价'], ['2026-10-01', '晋A1', 'Φ25', 30, 3500], ['2026-10-01', '晋A9', 'Φ25', 30, 3500], ['2026-10-01', '晋A8', 'Φ25', 30, 3500]] });
const LEDGER = wb({ '出库明细': [['承岳库出库明细'], ['序号', '日期', '车号', '货物名称', '规格', '件数', '吨位', '备注'], [1, '2026-10-01', '晋A1', '螺纹钢', '25', 0, 30, ''], [2, '2026-10-01', '晋A9', '螺纹钢', '25', 0, 30, ''], [3, '2026-10-01', '晋A8', '螺纹钢', '25', 0, 30, '']] });
function base() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__addThrowOn = null; S.__missing = []; S.__newGate = 'on'; S.__env = 'cloud-test';
  S.users = [U('k', 'keeper'), U('b', 'boss'), U('a', 'admin'), U('s', 'sales', { orgUnit: '贸易分公司' }), U('jcs', 'sales', { orgUnit: '集采分公司' }), U('jck', 'keeper', { orgUnit: '集采分公司' }), U('bbk', 'keeper', { orgUnit: '物资贸易总部' })];
  S.orders = [mk('o1', '', '晋A1'), mk('o9', '物资贸易总部', '晋A9'), mk('o8', '集采分公司', '晋A8', 'o-jcs')];
  S.recon_exceptions = []; S.oplogs = []; S.switches = [];
}
const call = (oid, ev) => { as(oid); return settle.main(Object.assign({ fileID: 'cloud://cloud-test.bucket/settle/x.xlsx', _fv: 2 }, ev)); };
const say = r => r && (r.ok ? 'ok' : r.msg);
(async () => {
  console.log('\n【d5906】问499 复查8 对账池按人所属单位');
  base(); stub.downloadFile = async () => ({ fileContent: STMT });
  // 对账单：自营（库管 k、领导 b、业务经理 s）只能对上自营晋A1，晋A9、晋A8 对方多、系统没有
  for (const id of ['k', 'b']) {
    const r = await call('o-' + id, { action: 'stmtRecon', customer: '甲公司' });
    const keys = r.ok ? r.rows.map(x => x.key + ':' + x.status).sort().join(',') : say(r);
    ok(r.ok && keys === '2026-10-01|晋A8|Φ25:more,2026-10-01|晋A9|Φ25:more', id + ' 自营对账单：寄存单不进池，晋A9／晋A8 报「对方多」，晋A1 对上：' + keys);
  }
  // 只有寄存单的客户：自营人员的池里没有这家 → 「没有出库单」；运维三家都在池里 → 能进到比对
  S.orders.push(Object.assign(mk('o7', '物资贸易总部', '晋B7'), { party: '乙公司' }), Object.assign(mk('o6', '集采分公司', '晋B6', 'o-jcs'), { party: '丙公司' }));
  for (const [id, cu] of [['b', '乙公司'], ['k', '乙公司'], ['b', '丙公司'], ['k', '丙公司']]) {
    const r = await call('o-' + id, { action: 'stmtRecon', customer: cu });
    ok(!r.ok && /没有出库单/.test(r.msg || ''), id + ' 自营：' + cu + ' 只有寄存单，池里没有：' + say(r));
  }
  for (const cu of ['乙公司', '丙公司']) {
    const r = await call('o-a', { action: 'stmtRecon', customer: cu });
    ok(r.ok, '运维：' + cu + ' 在池里，进到比对：' + say(r));
  }
  const rj = await call('o-jcs', { action: 'stmtRecon', customer: '乙公司' });
  ok(!rj.ok && /没有出库单/.test(rj.msg || ''), '集采业务经理：本部的客户不在其池：' + say(rj));
  const rj2 = await call('o-jcs', { action: 'stmtRecon', customer: '丙公司' });
  ok(rj2.ok, '集采业务经理：自己单位的客户在池里：' + say(rj2));
  // 问499 修补二：集采人员上传本单位对账单，能匹配到本单位寄存单（晋A8 对上，只剩晋A1／晋A9 对方多）；自营、本部寄存单不进其池
  for (const id of ['jcs', 'jck']) {
    const r = await call('o-' + id, { action: 'stmtRecon', customer: '甲公司' });
    const keys = r.ok ? r.rows.map(x => x.key + ':' + x.status).sort().join(',') : say(r);
    ok(r.ok && keys === '2026-10-01|晋A1|Φ25:more,2026-10-01|晋A9|Φ25:more', id + ' 集采对账单：本单位晋A8 对上，自营晋A1、本部晋A9 不在池：' + keys);
  }
  const rbb = await call('o-bbk', { action: 'stmtRecon', customer: '甲公司' });
  // 问753（问524／526 本部同集采）：本部库管锁本单位的账，对账池＝本部寄存单；本部晋A9 对上，自营晋A1、集采晋A8 不在池
  const kbb = rbb.ok ? rbb.rows.map(x => x.key + ':' + x.status).sort().join(',') : say(rbb);
  ok(rbb.ok && kbb === '2026-10-01|晋A1|Φ25:more,2026-10-01|晋A8|Φ25:more', '本部库管：对账池只有本部晋A9（问753 同集采），晋A1／晋A8 报「对方多」：' + kbb);
  // 台账对账
  stub.downloadFile = async () => ({ fileContent: LEDGER });
  const wk = await call('o-b', { action: 'warehouseRecon' });
  const lo = wk.ok && wk.out ? wk.out.ledgerOnly.map(x => x.truck || x.plate || JSON.stringify(x)).join('|') : say(wk);
  ok(wk.ok && wk.out && wk.out.matched.length === 1 && wk.out.ledgerOnly.length === 2 && wk.out.systemOnly.length === 0, '领导台账对账：自营只对上晋A1，晋A9／晋A8 记「台账有、系统没有」，系统侧不多出寄存单：对上 ' + (wk.out && wk.out.matched.length) + ' 台账独有 ' + (wk.out && wk.out.ledgerOnly.length) + ' 系统独有 ' + (wk.out && wk.out.systemOnly.length));
  const wj = await call('o-jck', { action: 'warehouseRecon' });
  ok(wj.ok && wj.out && wj.out.matched.length === 1 && wj.out.matched[0].truck === '晋A8' && JSON.stringify(wj.out).indexOf('"orderIds":["o1"]') < 0 && JSON.stringify(wj.out).indexOf('"o9"') < 0, '集采库管：只对上集采晋A8，自营 o1、本部 o9 不进池：对上 ' + (wj.out && wj.out.matched.map(x => x.truck)));
  const wa = await call('o-a', { action: 'warehouseRecon' });
  ok(wa.ok && wa.out && wa.out.matched.length === 3, '运维台账对账：三家全在池：对上 ' + (wa.out && wa.out.matched.length));
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项失败' : '✅ 全部通过') + '（' + n + ' 条断言）');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.log('  ❌ 异常：' + (e && e.stack || e)); process.exit(1); });
