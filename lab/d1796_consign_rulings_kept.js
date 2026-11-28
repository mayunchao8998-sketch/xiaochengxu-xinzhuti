// d1796 · 2026-10-15 审核裁定 2、4 保持不变的钉子（数字取 d1791、d1792 的同一套造数）：
//   2 采购导入寄存单位的货，须有该单位的提交授权（unitStockSubmitUnits 口径）：有授权成、无授权／越范围／公司领导拒
//   4 待批计划不占库存；数量上限在批准出库时按货源核（与自营一致）：自营 10 吨，两张 8 吨计划都能提，批第一张后批第二张被拦
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const settle = load('cloudfunctions/settle/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', OWN = '集采分公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const row = (tk, truck) => ({ ticketNo: tk, date: '2026-10-13', grade: 'HRB400E', spec: 'Φ16×12000', pieces: 10, weight: 2.5, truck: truck, contractNo: '', handler: '', recvAddr: '', shipTime: '' });
const inO = (id, w) => ({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: w, pieces: 0 }], totalWeight: w });
const sub = (who, w, k) => { as(who); return api.main({ action: 'submitPlan', salesManager: '业务', customerName: '演练客户' + k, projectName: '项目', address: '山西省运城市', deliveryDate: '2026-10-20',
  truckNo: '晋A' + k, rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] }); };
(async () => {
  console.log('\n【d1796】裁定 2、4 保持');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('p', 'purchase', { name: '物采甲', orgUnit: '贸易分公司', unitStockSubmitUnits: [OWN] }), U('q', 'purchase', { name: '物采乙', orgUnit: '贸易分公司' }),
    U('l', 'purchase', { name: '物采丙', orgUnit: '贸易分公司', unitStockSubmitUnits: ['公司领导'] }),
    U('b', 'boss', { name: '领导', orgUnit: '公司领导' }), U('s1', 'sales', { name: '业务甲', orgUnit: '贸易分公司' })];
  S.orders = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.plans = []; S.prices = []; S.requests = []; S.reqVerify = [];
  as('o-p'); let r = await settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1796-1', '晋A1796')], stockOwner: OWN });
  ok(r && r.ok === true, '1 有该单位提交授权：导入寄存单位的货成功');
  as('o-q'); r = await settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1796-2', '晋A1797')], stockOwner: OWN });
  ok(r && r.ok === false && !S.orders.some(o => o.ticketNo === 'FH-D1796-2'), '2 没授权：拒，库不动');
  as('o-l'); r = await settle.main({ action: 'shipImport', warehouse: '闻喜承岳库', rows: [row('FH-D1796-3', '晋A1798')], stockOwner: '公司领导' });
  ok(r && r.ok === false, '3 公司领导不是寄存单位：拒');
  // 4：待批不占库存
  S.orders = [inO('in-self', 10)];
  r = await sub('o-s1', 8, '1801'); ok(r.ok === true, '4 自营 10 吨，第一张 8 吨计划提交成功');
  const p1 = r.data && r.data.id;
  r = await sub('o-s1', 7, '1802'); ok(r.ok === true, '5 第二张 7 吨计划也能提（待批计划不占库存，合计 15 吨 > 10 吨仍不拦）（' + (r.msg || 'ok') + '）');
  const p2 = r.data && r.data.id;
  as('o-b'); r = await api.main({ action: 'reviewPlan', id: String(p1), pass: true });
  ok(r.ok === true, '6 批准第一张：出库 8 吨，成功（' + (r.msg || 'ok') + '）');
  as('o-b'); r = await api.main({ action: 'reviewPlan', id: String(p2), pass: true });
  ok(r.ok === false && /库存|不足|超/.test(r.msg || ''), '7 批准第二张：在库只剩 2 吨，批准时被数量上限拦（' + (r.msg || '') + '）');
  ok(S.orders.filter(o => o.mode === 'out').length === 1, '8 被拦后没多出库单');
  console.log(bad ? '\n❌ d1796 有 ' + bad + ' 处不对' : '\n✅ d1796 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
