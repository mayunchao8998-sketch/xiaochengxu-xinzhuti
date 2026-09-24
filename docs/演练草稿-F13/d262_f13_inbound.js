// d262 · F13 入库差异（规格-F8F9F13 F13 + 09-24 对照节；设计 09-24 草稿，给代码抄进 lab/）
// 先红后绿。TODO（代码定名后改）：超送待处理字段 overPending、破损隔离字段 damaged / isolated、开退回动作 returnOver
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed(actual, extra) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [Object.assign({ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'in', status: 'keeper_confirm',
    truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], actualRows: actual,
    wenxiBills: [{ ver: 1, current: true, truck: '晋测·A0001', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], mismatch: true }], logs: [] }, extra || {})];
  S.customer_stock_ledger = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
}
const avail = async () => { as('o-g'); const r = await api.main({ action: 'custStockList' }); const b = (r.ok && r.data && r.data.balance) || []; const x = Array.isArray(b) ? (b.find(y => y.spec === 'Φ20×12') || {}) : (b['Φ20×12'] || {}); return Number(x.avail !== undefined ? x.avail : x.weight || 0); };
(async () => {
  console.log('\n【d262】F13 入库差异');

  console.log('\n超送：入账照实，多出的部分先不进可用');
  seed([{ spec: 'Φ20×12', pieces: 70, weight: 28.0 }]);
  as('o-k'); let r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(r.ok, '超送照实确认入账（不拦，事后只能记）（' + (r.msg || 'ok') + '）');
  const J = S.customer_stock_jobs[0];
  ok(J.overPending && Math.abs(Number(J.overPending.weight) - 2.4) < 1e-6, '多出的 2.4 吨记成「超送待处理」');
  ok(Math.abs(await avail() - 25.6) < 1e-6, '可用只加申请的 25.6 吨，多出的 2.4 吨不进可用（现在 ' + (await avail()) + '）');

  console.log('\n破损：单列隔离，不进可用');
  seed([{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }]);
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1', damaged: [{ spec: 'Φ20×12', pieces: 4, weight: 1.6 }] });
  ok(r.ok && Math.abs(await avail() - 24.0) < 1e-6, '破损 4 件 1.6 吨隔离：可用 24.0（现在 ' + (await avail()) + '）');

  console.log('\n换车：车牌不一致核实前不入');
  seed([{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], { wenxiBills: [{ ver: 1, current: true, truck: '晋测·Z9999', bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'] }] });
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs1', zone: 'A1' });
  ok(!r.ok || S.customer_stock_jobs[0].status === 'exception', '现场车牌和申请不同：不直接入账（标异常「车辆不匹配」待决定）（现在：' + (r.ok ? '直接入了' : r.msg) + '）');

  console.log('\n库内挪动：余额不变、记一条移库流水');
  seed([{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], { status: 'completed', zone: 'A1', ledgered: true });
  as('o-k'); r = await api.main({ action: 'fixCustZone', id: 'cs1', zone: 'B2' });
  const mv = S.customer_stock_ledger.filter(l => l.kind === 'zoneFix' || l.direction === 'move');
  ok(r.ok && mv.length === 1 && Number(mv[0].weight || 0) === 0, '移库一条流水，件吨为 0（余额不变）');

  console.log(bad ? '\n❌ d262 有 ' + bad + ' 处不对' : '\n✅ d262 全部通过');
  process.exit(bad ? 1 : 0);
})();
