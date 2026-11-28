// d2071 · 2026-10-16 AI 检查 H05：寄存货的单位归属与 api 一致。
//   计划：单位＝货主 stockOwner（录入方 A 看不到，货主 B 领导看得到）；出库单：货主单位领导查车牌也算本单位；库管逐单找出库单连寄存货出库一起看
//   并与 api 正本 inUnit／inPlanUnit 原文对拍。反证 D2071_REVERT=1
const fs = require('fs'), path = require('path'), Module = require('module');
const REVERT = process.env.D2071_REVERT === '1';
if (REVERT) {
  const js = Module._extensions['.js'];
  const A = [[/ai\/data\.js$/, "rows.filter(p => inPlanUnit(me, p))", "rows.filter(p => inUnit(me, p))"], [/ai\/data\.js$/, " || (!!row && !!row.code && row.mode === 'out' && String(row.stockOwner || '') === sc)", ""],
    [/ai\/exportx\.js$/, "typeof env.ordersAll === 'function' ? env.ordersAll() : env.orders()", "env.orders()"]];
  Module._extensions['.js'] = function (mod, filename) {
    const hits = A.filter(x => x[0].test(filename)); if (!hits.length) return js(mod, filename);
    let u = fs.readFileSync(filename, 'utf8');
    for (const [, f, t] of hits) { if (u.indexOf(f) < 0) { console.log('撤修锚点没找到：' + f); process.exit(3); } u = u.split(f).join(t); }
    mod._compile(u, filename);
  };
}
const { S } = require('./load');
const AI = path.join(__dirname, '../cloudfunctions/ai/');
const D = require(AI + 'data.js'), X = require(AI + 'exportx.js'), OU = require(AI + 'orgunits.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
function grab(name) { const m = src.match(new RegExp('^(async )?function ' + name + '\\b[^\\n]*\\n(?:[\\s\\S]*?\\n}\\n)?', 'm')); return m[0]; }
const code = ['docUnit', 'unitScope', 'inUnit', 'planUnit', 'inPlanUnit'].map(grab).join('\n');
const API = new Function('OU', 'TOP_UNIT', 'FULL_UNITS', 'isFullUnit', 'PS', 'OD', code + '\nreturn {inUnit,inPlanUnit};')(OU, '公司领导', OU.FULL_UNITS, OU.isFullUnit, require('../cloudfunctions/api/planscope.js'), require('../cloudfunctions/api/orgdoc.js'));
S.orders = [
  { _id: 'o1', mode: 'out', code: 'CK-1', date: '2026-10-10', orgUnit: '集采分公司', stockOwner: '贸易分公司', truck: '晋A12345', items: [{ spec: 'Φ20×9000', weight: 10, truck: '晋A12345' }] },
  { _id: 'o2', mode: 'out', code: 'CK-2', date: '2026-10-10', orgUnit: '贸易分公司', truck: '晋A12345', items: [{ spec: 'Φ20×9000', weight: 5, truck: '晋A12345' }] }];
S.plans = [{ _id: 'p1', status: 'pending', orgUnit: '集采分公司', stockOwner: '贸易分公司', rows: [] }, { _id: 'p2', status: 'pending', orgUnit: '集采分公司', rows: [] }];
async function main() {
  for (const u of ['集采分公司', '贸易分公司']) {
    const me = { role: 'boss', orgUnit: u };
    const t = (await D.vehicleTrips(me, 'A12345', '2026-10-01', '2026-10-31')).map(x => x.code).sort();
    const p = (await D.scopedPlans(me)).map(x => x._id).sort();
    console.log('  ' + u + ' 车牌趟次=' + JSON.stringify(t) + ' 计划=' + JSON.stringify(p));
    let wantP = S.plans.filter(x => API.inPlanUnit(me, x)).map(x => x._id).sort(), wantO = S.orders.filter(x => API.inUnit(me, x)).map(x => x.code).sort();
    // 2026-11-14 问1081-26：问200／问452 三本账——集采（两单位之一）的人只在 stockOwner＝本单位的寄存账里找。手算：夹具 p1 货主贸易、p2 无货主、CK-1 货主贸易、CK-2 无货主 → 货主＝集采的计划 0 条、出库单 0 条 ＝ []；p2／CK-2 无货主归自营账，不进集采账。贸易仍与 api 同口径
    if (u === '集采分公司') { wantP = []; wantO = []; }
    ok(JSON.stringify(p) === JSON.stringify(wantP), u + ' 计划与 api inPlanUnit 同（' + JSON.stringify(wantP) + '）');
    ok(JSON.stringify(t) === JSON.stringify(wantO), u + ' 出库单与 api inUnit 同（' + JSON.stringify(wantO) + '）');
  }
  ok(!(await D.scopedPlans({ role: 'boss', orgUnit: '集采分公司' })).some(x => x._id === 'p1'), '录入方甲看不到乙的寄存计划');
  ok((await D.scopedPlans({ role: 'boss', orgUnit: '贸易分公司' })).some(x => x._id === 'p1'), '货主乙看得到');
  const env = { orders: () => D.orders(), ordersAll: () => D.ordersAll(), ownOrders: () => D.scopedOrders({ role: 'keeper' }), exportCall: async () => ({ ok: true, fileID: 'f' }) };
  const r = await X.answer({ role: 'keeper' }, { kind: 'outbill' }, '2026-10-16', env);
  const codes = r.pick ? r.pick.items.map(i => i.code).sort() : [];
  console.log('  库管 outbill 候选：' + JSON.stringify(codes));
  ok(codes.indexOf('CK-1') >= 0 && codes.indexOf('CK-2') >= 0, '库管逐单找得到寄存货出库单 CK-1');
  console.log(bad ? ('d2071 ❌ ' + bad + ' 项不过' + (REVERT ? '（撤修模式）' : '')) : ('d2071 ✅ 全过' + (REVERT ? '（撤修模式，不该全过）' : '')));
  process.exit(bad ? 1 : 0);
}
main().catch(e => { console.error(e); process.exit(2); });
