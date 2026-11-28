// d1861 · 2026-10-15 G02 提计划页保本价接口 qPlanFloor：按岗位给数，只回数、不回层
// 样本同 d1860：A 40@1000(30天)、B 25@900(20天)、C 60@1010(10天)；整规格保本价 993.08；分公司领导按档中点 19 天：984.8＋0.45×19＝993.35。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const SPEC = 'Φ20×12000', E = '电商分公司';
const api = load('cloudfunctions/api/index.js');
const bj = ms => new Date(ms + 8 * 3600e3).toISOString().slice(0, 10);
const TODAY = bj(Date.now());
const ago = d => bj(Date.now() - d * 86400e3);
const IN = (id, code, date, w, pr, x, spec) => Object.assign({ _id: id, code, mode: 'in', date, voided: false, totalWeight: w, orgUnit: '公司领导', items: [Object.assign({ spec: spec || SPEC, weight: w, settled: true }, pr ? { costPrice: pr } : {})] }, x || {});
const BASE = () => [IN('A', 'A', ago(30), 40, 1000), IN('B', 'B', ago(20), 25, 900), IN('C', 'C', ago(10), 60, 1010)];
const DUP = () => IN('D', 'A', ago(9), 1, 500, null, 'Φ16×9000');   // 同单号 → 逐单口径
const near = (a, b) => Math.abs(a - b) < 1e-6;
const seedUsers = () => [
  { _id: 'b', _openid: 'o-b', name: '公司领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
  { _id: 'be', _openid: 'o-be', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
  { _id: 'se', _openid: 'o-se', name: '电商业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: E },
  { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
const plan = (id, status, w, pr, t, x) => {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: w, quotePrice: pr }];
  return Object.assign({ _id: id, schemeCode: 'FA-' + id, status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲', orgUnit: '物资贸易总部',
    customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: TODAY, delivery: 'self', payMode: 'credit',
    rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows }], totalWeight: w, logs: [],
    createTime: t === undefined ? new Date(Date.parse('2026-10-15T01:00:00Z') + 0) : t }, x || {});
};
const T = m => new Date(Date.parse('2026-10-15T01:00:00Z') + m * 60000);
const seed = (orders, plans, prices) => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = seedUsers(); S.orders = JSON.parse(JSON.stringify(orders)); S.plans = plans; S.prices = prices || []; S.requests = []; S.counters = []; S.oplogs = [];
};
const doc = async (who, id) => { as(who); const r = await api.main({ action: 'qPlanDoc', id }); return r.ok ? r.data.plan : { err: r.msg }; };
const pl4 = d => (d.review || {}).pl4 || null;
const fen = x => x && [x.fifoGrossFen, x.fundingFen, x.afterFundFen].join();
const mkPlans = () => [plan('L', 'locked', 10, 950, T(5)), plan('P1', 'pending', 50, 910, T(10)), plan('P2', 'pending', 50, 920, T(20))];


const floor = async (who, specs) => { as(who); return api.main({ action: 'qPlanFloor', specs }); };
(async () => {
  console.log('\n【d1861】G02 qPlanFloor');
  seed(BASE(), []);
  let r = await floor('o-b', [SPEC]);
  ok(r.ok && r.data.floors[SPEC] && r.data.floors[SPEC].even === 993.08 && r.data.floors[SPEC].evenText === '993.08', '1 公司领导：保本价 993.08（' + JSON.stringify(r.data) + '）');
  ok(Object.keys(r.data.floors[SPEC]).sort().join() === 'even,evenText' && !/ageDays|layers|date|avg|fund/.test(JSON.stringify(r.data)), '1b 只有 even、evenText，没有层、库龄、均价、资金成本');
  r = await floor('o-s', [SPEC]);
  ok(r.ok && r.data.floors[SPEC].even === 993.08, '2 业务经理：993.08');
  r = await floor('o-be', [SPEC]);
  ok(r.ok && r.data.floors[SPEC].even === 993.35 && !/ageDays|layers/.test(JSON.stringify(r.data)), '3 分公司领导：按库龄档中点算 993.35，不给精确库龄（' + JSON.stringify(r.data) + '）');
  for (const [w, nm] of [['o-g', '客户'], ['o-k', '库管']]) {
    r = await floor(w, [SPEC]);
    ok(r.ok === false && !!r.msg && !r.data, '4 越权：' + nm + ' 调用被拒，没有任何数（' + JSON.stringify(r) + '）');
  }
  S.users.push({ _id: 'pu', _openid: 'o-pu', name: '物采', role: 'purchase', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' });
  r = await floor('o-pu', [SPEC]);
  ok(r.ok === false && !r.data, '4b 越权：物采也拒');
  S.users.push({ _id: 'wx', _openid: 'o-wx', name: '闻喜', role: 'wenxi', status: 'active', phoneVerified: true, orgUnit: '公司领导' });
  r = await floor('o-wx', [SPEC]);
  ok(r.ok === false && !r.data, '4c 越权：闻喜库也拒');
  r = await floor('o-b', ['Φ99×12000', SPEC]);
  ok(r.ok && r.data.floors['Φ99×12000'].na === true && r.data.floors[SPEC].even === 993.08, '5 没有库存的规格：{na:true}，不给半截数；有库存的照给');
  seed([IN('U', 'U', ago(40), 10, 0)].concat(BASE()), []);
  r = await floor('o-b', [SPEC]);
  ok(r.ok && r.data.floors[SPEC].na === true, '6 含无价层、保本价不完整：{na:true}（' + JSON.stringify(r.data) + '）');
  seed(BASE().concat([IN('K', 'K', ago(35), 500, 800, { stockOwner: '华东分公司' })]), []);
  r = await floor('o-b', [SPEC]);
  ok(r.ok && r.data.floors[SPEC].even === 993.08, '7 寄存入库 500 吨不进层：保本价仍 993.08');
  r = await floor('o-b', []);
  ok(r.ok && Object.keys(r.data.floors).length === 0, '8 没传规格：空');
  // 9 提交不被拦：低于保本价的计划（单价 910）能正常提交
  seed(BASE(), []);
  as('o-s');
  const sub = await api.main({ action: 'submitPlan', salesManager: '业务甲', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: TODAY, payMode: 'prepay',
    trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '140101199001010011', rows: [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 30, quotePrice: 910 }] }] });
  ok(sub.ok === true, '9 单价 910（低于保本价 993.08）照常提交：' + JSON.stringify(sub).slice(0, 100));
  console.log(bad ? '\n❌ d1861 有 ' + bad + ' 处不对' : '\n✅ d1861 全部 ' + n + ' 条通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
