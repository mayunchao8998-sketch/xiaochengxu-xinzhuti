// d1792 · 2026-10-14 寄存货并进主流程 · 出库：提计划选货源，只从该货源在库数里提
// 覆盖：按货源限量；自营库存不含寄存货（库存闸、看板聚合、单据全量）；货源继承到出库单；
//       跨单位越权看不到/提不了；客户和直发不许带货源；占用按货源分开算
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const SPEC = 'Φ20×12000', OWN = '集采分公司';
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = (who, ev) => { as(who); return api.main(ev); };
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const inO = (id, w, owner) => Object.assign({ _id: id, code: 'RK-' + id, mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: w, pieces: 0 }], totalWeight: w }, owner ? { stockOwner: owner, orgUnit: owner } : {});
function reset() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    U('b', 'boss', { name: '领导', orgUnit: '公司领导' }),
    U('s1', 'sales', { name: '业务甲', orgUnit: '贸易分公司', unitStockSubmitUnits: [OWN], unitStockReadUnits: [OWN] }),
    U('s2', 'sales', { name: '业务乙', orgUnit: '贸易分公司' }),
    U('s4', 'sales', { name: '业务丁', orgUnit: OWN }),   // 问1081-45（二类）：集采业务经理，名下客户见 cust_books
    U('s3', 'sales', { name: '业务丙', orgUnit: '物资贸易总部', unitStockSubmitUnits: ['物资贸易总部'] }),
    U('g', 'guest', { name: '客户', company: '某公司', companyKey: 'k1' })
  ];
  S.orders = [inO('in-self', 10), inO('in-hd', 5, OWN)];
  // 2026-11-15 问1081-45（二类）：按问597（042240378）／问1004-46（集采不开给贸易分公司业务经理）／问1025 重钉——寄存货计划只许集采、本部本单位业务经理给「名下客户」提，
  //   贸易分公司业务经理（s1，哪怕被授权）提集采寄存货一律拒；提寄存货的正向流程改由集采业务经理 s4（名下客户已指定）走，拒的格子更严。
  S.cust_books = [{ _id: 'cb_d1792', ownerUnit: OWN, customerKey: require('../cloudfunctions/api/arcalc.js').ckNorm('演练客户'), customerName: '演练客户', limitFen: 1e9, mgrOpenid: 'o-s4' }];
  S.cust_pays = [{ _id: 'cp_d1792', ownerUnit: OWN, customerKey: require('../cloudfunctions/api/arcalc.js').ckNorm('演练客户'), customerName: '演练客户', amountFen: 1e9, payDate: '2026-11-01', reqId: 'd1792' }];   // 同问716 夹具做法：足额打款，断言不动
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = []; S.reqVerify = [];
}
const sub = (who, w, owner, extra) => call(who, Object.assign({ action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self',
  truckNo: '晋A2' + String(Math.floor(Math.random() * 9000) + 1000), rows: [{ cat: '螺纹钢', spec: SPEC, weight: w, quotePrice: 3300 }] }, owner === undefined ? {} : (owner === OWN ? { stockOwner: owner, payTerm: 'cash' } : { stockOwner: owner }), extra || {}));
(async () => {
  console.log('\n【d1792】寄存货并进主流程：出库按货源');
  reset();
  let r = await call('o-s1', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && r.data.stockOwners.map(x => x.name).join('|') === '|' + OWN && r.data.stockOwners.every(x => x.name !== '贸易分公司'), '1 货源下拉：自营在首位（贸易分公司即自营，问1116-01 不再单列）+ 授权单位（' + JSON.stringify(r.data && r.data.stockOwners.map(x => x.label)) + '）');
  r = await call('o-s3', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok && r.data.stockOwners.every(x => x.name !== OWN), '2 天津的业务经理下拉里没有华东（跨单位看不到）');
  r = await call('o-g', { action: 'qPlanSuggest', ownersOnly: true });
  ok(r.ok === false || (r.data && r.data.stockOwners.length === 1 && r.data.stockOwners[0].name === ''), '3 客户拿不到寄存单位下拉（门口就拦，或只有自营）（' + JSON.stringify(r) + '）');

  r = await sub('o-s4', 8, OWN);
  ok(r.ok === false && /库存|不足|超/.test(r.msg || ''), '4 华东寄存只有 5 吨，提 8 吨被库存闸拦（' + (r.msg || '') + '）');
  r = await sub('o-s1', 12);
  ok(r.ok === false, '5 自营只有 10 吨（寄存 5 吨不算进来），提 12 吨被拦（' + (r.msg || '') + '）');
  r = await sub('o-s1', 4, OWN);
  ok(r.ok === false && /不在你名下/.test(r.msg || ''), '6a 贸易分公司业务经理（即便被授权）提集采寄存货：拒（问597／问1004-46，实 ' + (r.msg || '放行了') + '）');
  r = await sub('o-s4', 4, OWN);
  ok(r.ok === true, '6 集采寄存提 4 吨成功（集采业务经理、名下客户）' + (r.ok ? '' : '　' + r.msg));
  const p1 = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(p1 && p1.stockOwner === OWN, '7 计划带 stockOwner＝集采分公司');
  r = await sub('o-s1', 10);
  ok(r.ok === true, '9 寄存的占用不挤占自营：自营仍可提满 10 吨');
  const p2 = S.plans.find(p => String(p._id) === String(r.data && r.data.id));
  ok(p2 && !p2.stockOwner, '10 自营计划不带归属（空）');

  r = await sub('o-s2', 1, OWN);
  ok(r.ok === false, '11 没有授权的业务经理提华东寄存货：拒（' + (r.msg || '') + '）');
  r = await sub('o-s3', 1, OWN);
  ok(r.ok === false, '12 天津业务经理提华东寄存货：拒（跨单位越权）');
  r = await sub('o-g', 1, OWN);
  ok(r.ok === false, '13 客户不许带货源');
  r = await sub('o-s1', 1, OWN, { mode: 'direct' });
  ok(r.ok === false, '14 直发不许带货源');

  r = await call('o-b', { action: 'reviewPlan', id: String(p1._id), pass: true });
  ok(r.ok === true, '15 领导批准寄存货计划（' + (r.msg || 'ok') + '）');
  const out = S.orders.find(o => o.mode === 'out' && String(o.stockOwner || '') === OWN);
  ok(!!out && out.stockOwner === OWN, '16 出库单继承货源归属');
  r = await sub('o-s4', 2, OWN);
  ok(r.ok === false, '17 批准出库 4 吨后华东寄存只剩 1 吨，再提 2 吨被拦（出库按货源扣，不扣自营）（' + (r.msg || '') + '）');
  r = await sub('o-s4', 1, OWN);
  ok(r.ok === true, '17b 华东寄存剩 1 吨，提 1 吨可以');
  const stk = await call('o-b', { action: 'qStock', start: '2026-10-01', end: '2026-10-31' });
  const tot = ((stk.data && stk.data.specAgg) || []).reduce((a, x) => a + Number(x.inW || 0) - Number(x.outW || 0), 0);
  ok(stk.ok && Math.abs(tot - 10) < 0.001, '18 看板库存聚合只算自营：在库 10 吨，不含寄存货（' + tot + '）');
  const oq = await call('o-b', { action: 'qOrders' });
  ok(oq.ok && oq.data.every(o => !o.stockOwner), '19 单据全量默认只给自营');
  const oq1 = await call('o-s1', { action: 'qOrders', stockOwner: OWN });
  ok(oq1.ok && oq1.data.length > 0 && oq1.data.every(o => o.stockOwner === OWN), '20 有读权限的人点名华东：只给华东的单');
  const oq2 = await call('o-s3', { action: 'qOrders', stockOwner: OWN });
  // 2026-10-15 期望按审核裁定改（d1798 断言 6 同口径）：点名了不在读权限内的货源，直接拒，不再退回自营单据（原来退回自营，调用方会把自营当成华东的货）
  ok(oq2.ok === false && oq2.msg === '无权限或不存在', '21 无权限的人点名华东：直接拒（无权限或不存在），不回别的池');
  console.log(bad ? '\n❌ d1792 有 ' + bad + ' 处不对' : '\n✅ d1792 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
