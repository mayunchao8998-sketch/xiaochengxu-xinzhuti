// d264 · S3 稳定键（规格-S3S4S6 §一、§一之二；演练断言-同步线代码部分 §一；设计 09-24 草稿，给代码抄进 lab/）
// 动态核客户存货（造数简单），出库单 / 导出列先静态核；代码落地后把静态那几条换成 addOrder / 改单 / 删行的动态断言。先红后绿
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const ROOT = path.join(__dirname, '..');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const KR = () => 'r' + Math.random().toString(16).slice(2).padEnd(16, '0') + Math.random().toString(16).slice(2).padEnd(16, '0');
const SRC = fs.readFileSync(path.join(ROOT, 'cloudfunctions/api/index.js'), 'utf8');
const EXP = fs.readFileSync(path.join(ROOT, 'cloudfunctions/dailyExportMail/exportCore.js'), 'utf8');
(async () => {
  console.log('\n【d264】S3 稳定键');

  console.log('\n客户存货：建单就有不变的 vehicleId');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = [];
  as('o-g'); const r = await api.main({ action: 'submitCustStock', reqId: KR(), direction: 'in', truck: '晋测·A0001', driver: '司机', driverPhone: '10000000001', rows: [{ spec: 'Φ20×12', pieces: 10, weight: 4 }] });
  const j = S.customer_stock_jobs[0] || {};
  ok(r.ok && typeof j.vehicleId === 'string' && j.vehicleId.length >= 8, '建单时生成 vehicleId（不可猜，≥ 8 位）（现在：' + j.vehicleId + '）');
  ok((j.rows || []).every(x => typeof x.lineId === 'string' && x.lineId.length >= 8), '每一行有 lineId');

  console.log('\n出库单：建单写 vehicleId / lineId；改单保留原 lineId、rev+1；删行留墓碑（先静态）');
  ok(/lineId/.test(SRC) && /vehicleId|tripId/.test(SRC), 'api 建单给每行 lineId、每车 vehicleId / tripId');
  ok(/deleted\s*:\s*true/.test(SRC) && /lineId/.test(SRC), '删行留墓碑（deleted:true + 时间、人、原因），不从数组里抹掉');
  ok(/rev\s*:\s*_\.inc\(1\)|rev\s*:\s*\(.*\)\s*\+\s*1/.test(SRC), '改单 rev + 1');

  console.log('\n导出：总表三个隐藏列（Y orderId、Z lineId、AA rev，用户 09-24 定）');
  ok(/orderId/.test(EXP) && /lineId/.test(EXP) && /\brev\b/.test(EXP), '流水表导出带 orderId / lineId / rev');
  ok(/deleted/.test(EXP), '墓碑行导出带 deleted（Mac 端按墓碑把总表那一行标删）');

  console.log(bad ? '\n❌ d264 有 ' + bad + ' 处不对' : '\n✅ d264 全部通过');
  process.exit(bad ? 1 : 0);
})();
