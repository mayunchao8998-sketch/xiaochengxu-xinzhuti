// d255 · 第 7、8 批：D7 我的存货 · D4 库管工作台 · D5 通知单 · D16 扫码定位（演练断言-第5-8批 第 7、8 批；设计 09-24 草稿，给代码抄进 lab/）
// D9 已由代码 lab/d232_c9_c10_c11.js 覆盖（「D9 三条」），F3 核对摘要是页面交互（放 mpload 页面演练，等代码定了组件名再写）
// 字段 balance.book / avail / reserved / inTransit / frozen、sum、custStockLedger、counts、qWenxiLocate 按规格写；代码定了别的名字就改这里
// 草稿：现在跑会红——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
if (!S.__newGate) S.__newGate = 'on';   // 2026-09-27 第 54 条（审核 09-26 ⑤）：桩没记录默认按关，本演练钉的是开闸行为，显式开（offrun 那一遍已写 'off' 的照关）
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const job = (id, dir, status, w) => ({ _id: id, code: 'KH-' + id, customerOpenid: 'o-g', companyKey: A, company: A, direction: dir, status: status,
  truck: '晋测·' + id, rows: [{ spec: 'Φ20×12', pieces: 30, weight: w }], wenxiBills: [], logs: [] });
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('g2', 'guest', { company: B, companyKey: B, companyRole: 'owner' })];
  S.customer_stock_ledger = [{ companyKey: A, customerOpenid: 'o-g', direction: 'in', spec: 'Φ20×12', pieces: 240, weight: 96 }];
  S.customer_stock_jobs = [job('ie', 'in', 'keeper_export', 32), job('iw', 'in', 'wenxi_pending', 10), job('ic', 'in', 'keeper_confirm', 10),
    job('oe', 'out', 'keeper_export', 12), job('ow', 'out', 'wenxi_pending', 5), job('oc', 'out', 'keeper_confirm', 3)];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.diff_cases = [];
}
(async () => {
  console.log('\n【d255】D7 / D4 / D5 / D16');

  console.log('\nD7 我的存货');
  seed();
  as('o-g'); let r = await api.main({ action: 'custStockList' });
  const b = (r.ok && r.data && r.data.balance) || {};
  const row = Array.isArray(b) ? (b.find(x => x.spec === 'Φ20×12') || {}) : (b['Φ20×12'] || b);
  ok(Number(row.book) === 96, '账面 96（' + row.book + '）');
  ok(Number(row.reserved) === 12 && Number(row.inTransit) === 8 && Number(row.frozen || 0) === 0 && Number(row.avail) === 76,
    '三桶互斥：待执行占用 12、已导出在途 8（5+3）、冻结 0 → 可用 76（' + JSON.stringify(row) + '）');
  const sum = (r.data && r.data.sum) || {};
  ok(sum.inbound && Number(sum.inbound.weight) === 52, '汇总：入库中 52 吨（32+10+10）');
  as('o-g'); r = await api.main({ action: 'custStockLedger', spec: 'Φ20×12' });
  ok(r.ok && Array.isArray(r.data) && r.data.length >= 1, '台账流水接口 custStockLedger');
  as('o-g'); r = await api.main({ action: 'submitCustStock', direction: 'out', truck: '晋测·Z1', driver: 'x', driverPhone: '10000000001', rows: [{ spec: 'Φ32×12', pieces: 1, weight: 1 }] });
  ok(!r.ok, '出库只能选余额里的规格');

  console.log('\nD4 库管工作台');
  seed();
  as('o-k'); r = await api.main({ action: 'custStockList' });
  const c = (r.ok && r.data && r.data.counts) || {};
  ok(c.inExport === 1 && c.inWenxi === 1 && c.inConfirm === 1 && c.outExport === 1 && c.outWenxi === 1 && c.outConfirm === 1, '七格计数（' + JSON.stringify(c) + '）');
  as('o-k'); r = await api.main({ action: 'qTodo' });
  // 2026-09-24 r88「(关)」：新跳转只给新前端（同 recon），开关关着时待办里本来就不出这条——关着那面断言不出
  if (process.env.GATE === 'off') ok(r.ok && JSON.stringify(r.data).indexOf('客户存货待办') < 0, '开关关着：待办里不出客户存货（旧前端认不得）');
  else ok(r.ok && JSON.stringify(r.data).indexOf('custstock') >= 0, '我的页待办带客户存货数（= 待导出×2 + 待确认×2 + 异常）');

  console.log('\nD16 扫码定位');
  seed();
  as('o-w'); const r1 = await api.main({ action: 'qWenxiLocate', scene: 'NOPE' });
  as('o-w'); const r2 = await api.main({ action: 'qWenxiLocate', scene: 'OTHER-CO-SCENE' });
  ok(!r1.ok && !r2.ok && r1.msg === r2.msg && !/未知操作|闻喜库账号仅可/.test(r1.msg), '乱编的码和别家的码：回话逐字一样（「无权」）（' + r1.msg + '）');

  console.log(bad ? '\n❌ d255 有 ' + bad + ' 处不对' : '\n✅ d255 全部通过');
  process.exit(bad ? 1 : 0);
})();
