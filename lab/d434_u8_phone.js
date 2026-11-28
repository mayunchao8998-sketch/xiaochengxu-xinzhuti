// d434 · 2026-09-27 代码：U8（第十一轮落实单；Codex E16）司机电话明确清空后，导出、详情、闻喜库任务、车次、待导出预填都不再回退单头旧号
// 原来：savePlanTrucks / markPlanExported 只在 first.driverPhone 有值时写单头，清空时单头留旧号；读法 it.driverPhone || order.driverPhone 又把旧号印回来。
// 改：行上电话字段在（含空串）认行上；缺字段的老单才退单头（多车单不退）；单车单第一行明确清空，单头跟着清；没传电话键的写入不动行上电话。
const XLSX = require('xlsx-js-style');
const { api, ex, S, as, stub, call, exp, say, mkOk } = require('./h83_common');
const ok = mkOk();
const files = {};
stub.uploadFile = async (o) => { files[o.cloudPath] = o.fileContent; return { fileID: 'cloud://lab/' + o.cloudPath }; };
const rowsOf = r => {
  const wb = XLSX.read(files[String(r.fileID || '').replace('cloud://lab/', '')], { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, defval: '' }).map(x => x.join('|'));
};
// 编的号，不是真号
const OLD = '10000000077', NEW = '10000000022';
const has = (s, v) => String(s).indexOf(v) >= 0 || String(s).indexOf(v.slice(-4)) >= 0;
const it = (truck, x) => Object.assign({ spec: 'Φ12×9000', weight: 10, pieces: 4, salePrice: 3300, truck: truck }, x || {});
const order = (id, truck, items, head) => Object.assign({ _id: id, code: 'SJTH-' + id, mode: 'out', date: '2026-09-27', createTime: new Date(), truck: truck, party: '测试客户甲', customerName: '测试客户甲',
  salesOpenid: 'o-s', orgUnit: '公司领导', voided: false, items: items, logs: [], rev: 1 }, head || {});
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const HEAD = { driver: '测司机甲', driverPhone: OLD, driverIdNo: '000000199001010011' };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__crashAfterWrite = null; S.__missing = []; S.__hold = null; S.__throwNth = null;
  S.users = [U('a', 'admin'), U('k', 'keeper'), U('w', 'wenxi'), U('s', 'sales', { orgUnit: '公司领导' }), U('b', 'boss', { orgUnit: '公司领导' })];
  S.orders = [
    order('S1', '晋M10001', [it('晋M10001', { driver: '测司机甲' }), it('晋M10001', { driver: '测司机甲' })], HEAD),   // 单车，行上没电话字段，单头有旧号
    order('OLD', '晋M10003', [it('晋M10003'), it('晋M10003')], HEAD),   // 老单：行上全缺，单头有
    order('M2', '晋M10005 等 2 车', [it('晋M10005', { driverPhone: NEW }), it('晋M10006')], HEAD)   // 多车：车 1 行上有号，车 2 缺
  ];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.prices = []; S.exports = []; S.switches = [{ _id: 'newGate', open: true }];
  stub.__clearSent && stub.__clearSent();
}
const O = id => S.orders.find(o => o._id === id);
async function outbill(id) { const r = await exp('o-a', { type: 'outbill', orderId: id }); return r.ok ? rowsOf(r) : ['导不出：' + (r.msg || '')]; }
async function docPhone(id) { const r = await call('o-a', { action: 'qOrderDoc', id: id }); return r.ok ? String((r.data.order || {}).driverPhone || '') : '拒：' + r.msg; }
async function wxRows(id) {
  O(id).exported = true; O(id).wxStatus = 'pending'; O(id).exportTime = new Date();
  const r = await call('o-w', { action: 'qWenxiTasks' });
  const t = r.ok ? (r.data || []).find(x => x._id === id) : null;
  return t ? JSON.stringify(t.trucks) : '无任务：' + say(r);
}
async function trips(truck) { const r = await call('o-a', { action: 'qVehicle', truck: truck }); return r.ok ? JSON.stringify(r.data.trips) + '|' + r.data.phone : '拒：' + r.msg; }
async function planCard(id) {
  S.plans.push({ _id: 'P-' + id, _openid: 'o-s', byRole: 'sales', salesOpenid: 'o-s', orgUnit: '公司领导', customerName: '测试客户甲', schemeCode: 'JH-' + id, status: 'approved',
    orderId: id, rows: [{ cat: '螺纹钢', spec: 'Φ12×9000', weight: 20, quotePrice: 3300 }], totalWeight: 20, planDate: '2026-09-27', logs: [], createTime: new Date(), rev: 1 });
  const r = await call('o-a', { action: 'qPlans', status: 'approved' });
  const c = r.ok ? (r.data || []).find(x => x.orderId === id || x._id === 'P-' + id) : null;
  return c ? { rows: JSON.stringify(c.actualRows), car: JSON.stringify(c.carInfo) } : { rows: '无卡：' + say(r), car: '无卡' };
}
(async () => {
  console.log('\n【d434】U8 司机电话明确清空不回退单头旧号');
  // ① 单车单：库管在待导出页把电话清空（前端 saveTrucks 带 driverPhone:''）
  seed();
  let L = await outbill('S1');
  ok(L.filter(x => x.indexOf('晋M10001') >= 0).every(x => has(x, OLD)) && L.some(x => x.indexOf('晋M10001') >= 0), '（前提）清空前：行上缺电话，单车照旧回退单头旧号');
  let r = await call('o-k', { action: 'savePlanTrucks', id: 'S1', rows: [{ truck: '晋M10001', driver: '测司机甲', driverPhone: '' }, { truck: '晋M10001', driver: '测司机甲', driverPhone: '' }] });
  ok(r.ok && O('S1').items.every(x => x.driverPhone === ''), '（前提）savePlanTrucks 清空电话写进行上（' + say(r) + '）');
  ok(O('S1').driverPhone === '', '★ U8-1 单车单第一行明确清空 → 单头电话跟着清（原来留旧号）（单头=' + O('S1').driverPhone + '）');
  L = await outbill('S1');
  ok(L.some(x => x.indexOf('晋M10001') >= 0) && !L.some(x => has(x, OLD)), '★ U8-2 提货申请单不印旧号');
  // 单头电话先恢复成旧号，模拟清之前写进来的历史单头（只看读法）
  O('S1').driverPhone = OLD;
  L = await outbill('S1');
  ok(!L.some(x => has(x, OLD)), '★ U8-3 读法：行上明确空串，单头即使还留旧号，导出也不回退');
  let d = await docPhone('S1');
  ok(d === '', '★ U8-4 详情 qOrderDoc 单头电话不带旧号（' + d + '）');
  let c = await planCard('S1');
  ok(!has(c.rows, OLD) && c.rows.indexOf('晋M10001') >= 0, '★ U8-5 待导出预填 actualRows 不带旧号');
  ok(!has(c.car, OLD) && c.car.indexOf('晋M10001') >= 0, '★ U8-6 待导出预填 carInfo 不带旧号');
  let w = await wxRows('S1');
  ok(w.indexOf('晋M10001') >= 0 && !has(w, OLD), '★ U8-7 闻喜库任务车行不带旧号');
  let t = await trips('晋M10001');
  ok(t.indexOf('SJTH-S1') >= 0 && !has(t, OLD), '★ U8-8 车次查询不带旧号');
  // ② 老单：行上全缺字段，照旧退单头（不回归）
  seed();
  L = await outbill('OLD');
  ok(L.filter(x => x.indexOf('晋M10003') >= 0).length === 2 && L.filter(x => x.indexOf('晋M10003') >= 0).every(x => has(x, OLD)), 'U8-9 老单行上缺电话字段：导出两行照旧印单头号');
  d = await docPhone('OLD');
  ok(d === OLD || has(d, OLD), 'U8-10 老单详情单头号照旧（' + d + '）');
  c = await planCard('OLD');
  ok(has(c.rows, OLD) && has(c.car, OLD), 'U8-11 老单待导出预填照旧带单头号');
  w = await wxRows('OLD');
  ok(has(w, OLD), 'U8-12 老单闻喜库任务照旧带单头号');
  // 老前端只补车号司机（不带电话键）：行上电话不被冲成空，单头不清
  r = await call('o-k', { action: 'savePlanTrucks', id: 'OLD', truck: '晋M10003', driver: '测司机丙' });
  ok(r.ok && O('OLD').items.every(x => !('driverPhone' in x)) && O('OLD').driverPhone === OLD, '★ U8-13 没传电话键的写入：行上不落空电话、单头旧号不动（' + say(r) + '）');
  L = await outbill('OLD');
  ok(L.filter(x => x.indexOf('晋M10003') >= 0).every(x => has(x, OLD)), 'U8-14 老前端补完车号司机后导出照旧印单头号');
  // ③ 多车单：车 2 缺字段不退单头，车 1 行上有号照印
  seed();
  L = await outbill('M2');
  const m1 = L.find(x => x.indexOf('晋M10005') >= 0) || '', m2 = L.find(x => x.indexOf('晋M10006') >= 0) || '';
  ok(has(m1, NEW) && m2 && !has(m2, OLD) && !has(m2, NEW), 'U8-15 多车单：车 1 印自己的号，车 2 缺字段不回退单头');
  w = await wxRows('M2');
  const wt = JSON.parse(w.indexOf('[') === 0 ? w : '[]');
  const w2 = JSON.stringify(wt.find(x => x.truck === '晋M10006') || {});
  ok(w2.indexOf('晋M10006') >= 0 && !has(w2, OLD), 'U8-16 多车单闻喜库车 2 不带单头号');
  // 多车单车 1 清空电话：单头不跟着清（单头是多车代表值，别的车还靠行上）
  r = await call('o-k', { action: 'savePlanTrucks', id: 'M2', rows: [{ truck: '晋M10005', driver: '甲', driverPhone: '' }, { truck: '晋M10006', driver: '乙', driverPhone: '' }] });
  ok(r.ok && O('M2').driverPhone === OLD, 'U8-17 多车单写入不动单头电话（' + say(r) + '）');
  L = await outbill('M2');
  ok(!L.some(x => has(x, OLD) || has(x, NEW)), 'U8-18 多车单两车都清空后导出不印任何旧号');
  // ④ 导出时带空电话（按单导出 markPlanExported → markOneOrderExported）同样清单头
  seed();
  r = await call('o-k', { action: 'markPlanExported', id: 'S1', rev: O('S1').rev, rows: [{ truck: '晋M10001', driver: '测司机甲', driverPhone: '', driverIdNo: '000000199001010011' }, { truck: '晋M10001', driver: '测司机甲', driverPhone: '', driverIdNo: '000000199001010011' }] });
  ok(r.ok && O('S1').driverPhone === '' && O('S1').items.every(x => x.driverPhone === ''), '★ U8-19 按单导出带空电话：行上、单头都清（' + say(r) + '）');
  // ⑤ 计划导出（actMarkPlanExported 计划分支）带空电话
  seed();
  S.plans.push({ _id: 'PX', _openid: 'o-s', byRole: 'sales', salesOpenid: 'o-s', orgUnit: '公司领导', customerName: '测试客户甲', schemeCode: 'JH-PX', status: 'approved',
    orderId: 'S1', rows: [{ cat: '螺纹钢', spec: 'Φ12×9000', weight: 10 }, { cat: '螺纹钢', spec: 'Φ12×9000', weight: 10 }], totalWeight: 20, planDate: '2026-09-27', logs: [], createTime: new Date(), rev: 1 });
  r = await call('o-k', { action: 'markPlanExported', id: 'PX', rev: 1, rows: [{ truck: '晋M10001', driver: '测司机甲', driverPhone: '', driverIdNo: '000000199001010011' }, { truck: '晋M10001', driver: '测司机甲', driverPhone: '', driverIdNo: '000000199001010011' }] });
  ok(r.ok && O('S1').driverPhone === '', '★ U8-20 计划导出带空电话：单头清（' + say(r) + '，单头=' + O('S1').driverPhone + '）');
  // ⑥ 业务经理待办「等你补司机车牌」（chainPending 的 truckMissing）：行上明确空电话算没补齐
  seed();
  S.plans.push({ _id: 'PT', _openid: 'o-s', byRole: 'sales', salesOpenid: 'o-s', orgUnit: '公司领导', customerName: '测试客户甲', schemeCode: 'JH-TD434', status: 'approved',
    orderId: 'S1', rows: [{ cat: '螺纹钢', spec: 'Φ12×9000', weight: 20 }], totalWeight: 20, planDate: '2026-09-27', logs: [], createTime: new Date(), rev: 1 });
  const needTruck = async () => { const q = await call('o-s', { action: 'qTodo' }); return q.ok ? (q.data.mine || []).concat(q.data.others || []).some(g => /补司机车牌/.test(g.label) && JSON.stringify(g.items).indexOf('JH-TD434') >= 0) : '拒：' + q.msg; };
  ok(await needTruck() === false, '（前提）行上缺电话字段、单头四项齐：不进「等你补司机车牌」');
  O('S1').items.forEach(x => { x.driverPhone = ''; });
  ok(await needTruck() === true, '★ U8-21 行上电话明确清空（单头还留旧号）：进「等你补司机车牌」');
  // ⑦ 日报 / 按区间导的提货申请单（dailyExportMail/exportCore.js 的 pickupRowsOf，未导出，现编一个带出口的副本）
  const Mod = require('module'), F = require('path').join(__dirname, '../cloudfunctions/dailyExportMail/exportCore.js');
  const cm = new Mod(F, null); cm.filename = F; cm.paths = Mod._nodeModulePaths(require('path').dirname(F)).concat([__dirname + '/node_modules']);
  cm._compile(require('fs').readFileSync(F, 'utf8') + '\nmodule.exports.__pickupRowsOf = pickupRowsOf;', F);
  const pr = cm.exports.__pickupRowsOf;
  let R = pr(order('P1', '晋M10001', [it('晋M10001', { driverPhone: '' }), it('晋M10001', { driverPhone: '' })], HEAD));
  ok(R.length === 2 && R.every(x => x.driverPhone === '') && !R.some(x => has(JSON.stringify(x), OLD)), '★ U8-22 日报提货单：单车单行上电话明确清空，不印单头旧号（' + R.map(x => x.driverPhone).join('/') + '）');
  R = pr(order('P2', '晋M10005 等 2 车', [it('晋M10005', { driverPhone: NEW }), it('晋M10006')], HEAD));
  ok(R.length === 2 && R[0].driverPhone === NEW && R[1].driverPhone === '', '★ U8-23 日报提货单：多车单某行缺电话字段，不回退单头（' + R.map(x => x.driverPhone).join('/') + '）');
  ok.end('d434');
})().catch(e => { console.error(e); process.exit(1); });
