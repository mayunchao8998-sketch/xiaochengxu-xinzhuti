// 10-30 用户令：集采、本部重开——对接单位 H 改用海南山晋（物资贸易总部成了只认本单位货源的单位）
// d2312 · 2026-10-17 外部单位寄存 · 入库导入（建龙发货表）写外部货主
// 覆盖：外部货主入库单 stockOwner＝全称、orgUnit＝stockHost＝对接单位；对接单位物采可导、别的单位物采拒、公司级领导可导、点名授权可导；
//       停用／不在名册的名字拒；不选货源＝自营不写归属；内部单位寄存（orgUnit＝stockOwner）一字不变；库存池分开
// 反证：撤掉每处保护，对应断言必须变红
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const H = '山晋国际贸易（海南）有限公司', T = '集采分公司', T0 = '贸易分公司', X1 = '外部甲货栈', X2 = '外部乙货栈';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const row = (tk, truck) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
let n = 0;
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    U('ph', 'purchase', { name: 'H物采', orgUnit: H }), U('pt', 'purchase', { name: 'T物采', orgUnit: T0 }), U('pc', 'purchase', { name: '集采物采', orgUnit: T }),
    U('pn', 'purchase', { name: '点名物采', orgUnit: T0, unitStockSubmitUnits: [X1] }),
    U('b', 'boss', { name: '总领导', orgUnit: '公司领导' }), U('pb', 'purchase', { name: '无单位物采', orgUnit: '' })
  ];
  S.ext_consignors = [
    { _id: 'ext1', name: X1, hostUnit: H, status: 'active', rates: [], rev: 1, logs: [] },
    { _id: 'ext2', name: X2, hostUnit: T0, status: 'closed', rates: [], rev: 1, logs: [] }
  ];
  S.orders = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
async function run(settle) {
  const res = [], ok = (c, m) => res.push({ c: !!c, m });
  reset();
  const imp = async (who, owner) => { n++; const tk = 'FH-D2312-' + n; as(who); const r = await settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [row(tk, '晋A23' + (1000 + n))], reqId: 'rq-d2312-' + String(n).padStart(8, '0'), ...(owner === undefined ? {} : { stockOwner: owner }) }); return { r, o: (S.orders || []).find(x => x.ticketNo === tk) }; };
  let x = await imp('o-ph', X1);
  ok(x.r.ok && x.o && x.o.stockOwner === X1 && x.o.stockHost === H && x.o.orgUnit === H, '1 对接单位物采导入外部货主：stockOwner＝全称、orgUnit＝stockHost＝对接单位（' + JSON.stringify(x.o ? [x.o.stockOwner, x.o.orgUnit, x.o.stockHost] : x.r.msg) + '）');
  ok(x.o && x.o.mode === 'in' && x.o.noticeNo && x.o.source === 'import', '2 其余照主流程：mode in、通知单号、source import');
  x = await imp('o-pt', X1);
  ok(!x.r.ok && !x.o, '3 别的单位物采导甲：拒，库不动（' + x.r.msg + '）');
  x = await imp('o-pc', X1);
  ok(!x.r.ok && !x.o, '3b 集采物采导别单位的外部货主：拒（' + x.r.msg + '）');
  x = await imp('o-pn', X1);
  ok(x.r.ok && x.o && x.o.stockHost === H, '4 点名授权的人可导（' + JSON.stringify(x.r) + JSON.stringify(x.o && [x.o.stockOwner, x.o.stockHost]) + '）');
  x = await imp('o-b', X1);
  ok(!x.r.ok && !x.o, '5 领导岗本就不能导入（导入仅限物采），外部货主也不开口子（' + x.r.msg + '）');
  x = await imp('o-pt', X2);
  ok(!x.r.ok && !x.o, '6 停用的外部货主不能再导入（' + x.r.msg + '）');
  x = await imp('o-b', '名册里没有的货栈');
  ok(!x.r.ok && !x.o, '7 名册里没有的名字：拒');
  x = await imp('o-ph');
  ok(x.r.ok && x.o && !('stockOwner' in x.o) && !('orgUnit' in x.o) && !('stockHost' in x.o), '8 不选货源＝自营：不写归属字段');
  x = await imp('o-pc', T);
  ok(x.r.ok && x.o && x.o.stockOwner === T && x.o.orgUnit === T && !('stockHost' in x.o), '9 内部单位寄存（本单位）：orgUnit＝stockOwner，不写 stockHost，一字不变');
  x = await imp('o-pb', X1);
  ok(!x.r.ok, '10 没有单位的物采不是对接单位的人：拒');
  return res;
}
const MUTS = {
  no_host_write: ["...(stockHost ? { stockHost: stockHost } : {})", ''],
  host_as_owner: ['orgUnit: stockHost || stockOwner,', 'orgUnit: stockOwner,'],
  any_unit_ok: ["if (!xo || !(full || staffOk || named)) return", "if (!xo) return"],
  closed_ok: ["const xo = xoAny.status === 'active' ? xoAny : null;", 'const xo = xoAny;'],
  named_bypass: ['if (xoAny) {', 'if (false) {']
};
(async () => {
  console.log('\n【d2312】外部单位寄存：入库导入');
  const SRC = fs.readFileSync(path.join(__dirname, '../cloudfunctions/settle/index.js'), 'utf8');
  let bad = 0;
  (await run(load('cloudfunctions/settle/index.js'))).forEach(x => { console.log((x.c ? '  ✅ ' : '  ❌ ') + x.m); if (!x.c) bad++; });
  for (const k of Object.keys(MUTS)) {
    const [a, b] = MUTS[k];
    if (SRC.indexOf(a) < 0) { console.log('  ❌ 反证 ' + k + '：锚点没找到'); bad++; continue; }
    const red = (await run(load('cloudfunctions/settle/index.js', { replace: [{ from: a, to: b }] }))).filter(x => !x.c).length;
    console.log('  ' + (red ? '✅' : '❌') + ' 反证 ' + k + '：撤掉后 ' + (red ? red + ' 条变红' : '没变红')); if (!red) bad++;
  }
  console.log(bad ? '\n❌ d2312 有 ' + bad + ' 处不对' : '\n✅ d2312 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
