// d257 · D5 客户存货通知单（演练断言-第5-8批 第 8 批 D5；设计 09-24 草稿，给代码抄进 lab/）
// 读法：把演练桩的 uploadFile 包一层，截下导出云函数上传的 xlsx 内容，用 xlsx 解出来逐格看
// TODO（代码定名后改）：列名「司机电话 / 证件号 / 货位 / 批次 / 版本 / 核验码」、二维码字段 qrScene、版本字段 noticeVer / noticeCode、详情「显示全号」动作 showPii
// 草稿：D5 没做，现在跑会红——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const XLSX = require('xlsx');
const { load, S, as } = require('./load');
const SDK = require('wx-server-sdk');   // 和 load.js 拿到的是同一个桩（NODE_PATH 映射）
const ex = load('cloudfunctions/export/index.js');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const up = [];
const orig = SDK.uploadFile;
SDK.uploadFile = async o => { up.push(o); return orig(o); };
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('s', 'sales', { orgUnit: '电商分公司' }),
    U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: 'out', status: 'keeper_export',
    truck: '晋测·A0001', driver: '测司机', driverPhone: '10000000001', driverIdNo: '000000199001010011',
    rows: [{ spec: 'Φ12×12', pieces: 32, weight: 12 }], alloc: [{ batch: '0918-01-1', slot: 'A1', weight: 11.4 }, { batch: '0922-03-1', slot: 'B2', weight: 0.6 }],
    wenxiBills: [], logs: [] }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
const lastSheet = () => {
  const o = up[up.length - 1]; if (!o || !o.fileContent) return [];
  const wb = XLSX.read(o.fileContent, { type: 'buffer' });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1 });
};
const flat = aoa => aoa.map(r => r.join('|')).join('\n');
(async () => {
  console.log('\n【d257】D5 通知单');
  seed();
  as('o-k'); let r = await ex.main({ type: 'custstocknotice', jobId: 'cs1' });
  const t1 = flat(lastSheet());
  ok(up.length === 1 && /客户存货提货通知单/.test(t1), '前提：截到了导出上传的表（读法本身是通的）');
  ok(r.ok && /10000000001/.test(t1), '字段：司机电话全号（' + (r.msg || 'ok') + '）');
  ok(r.ok && /000000\*+0011/.test(t1) && !/000000199001010011/.test(t1), '字段：证件号打码（审核 09-24 定 D5）');
  ok(/A1/.test(t1) && /B2/.test(t1) && /0918-01-1/.test(t1), '字段：货位、批次（按预分配）');
  const job1 = JSON.parse(JSON.stringify(S.customer_stock_jobs[0]));
  const scene = job1.qrScene;   // TODO 字段名
  ok(scene && !/KH-T-01|山西|测司机|10000000001/.test(String(scene)) && String(scene).length >= 8, '二维码：只带不可猜的 scene，不带单号明文、客户信息');
  // 重新下载：同一版
  as('o-k'); r = await ex.main({ type: 'custstocknotice', jobId: 'cs1' });
  const job2 = S.customer_stock_jobs[0];
  ok(r.ok && job2.noticeVer === job1.noticeVer && job2.noticeCode === job1.noticeCode && job2.status === 'keeper_export' && job1.noticeVer,
    '重新下载：版本号、核验码不变，状态不变（' + job1.noticeVer + ' / ' + job1.noticeCode + '）');
  // 越权
  for (const who of ['o-bt', 'o-s', 'o-g']) {
    seed(); as(who); r = await ex.main({ type: 'custstocknotice', jobId: 'cs1' });
    ok(!r.ok, '越权：' + who + ' 导出通知单拒（' + r.msg + '）');
  }
  // 详情显示全号
  seed(); as('o-k'); r = await api.main({ action: 'showPii', id: 'cs1', kind: 'custstock', field: 'driverIdNo' });   // TODO 动作名
  ok(r.ok && /000000199001010011/.test(JSON.stringify(r.data)), '库管在详情点「显示」：证件号全号');
  seed(); as('o-bt'); r = await api.main({ action: 'showPii', id: 'cs1', kind: 'custstock', field: 'driverIdNo' });
  ok(!/未知操作/.test(r.msg || '') && (!r.ok || !/000000199001010011/.test(JSON.stringify(r.data))), '领导点「显示」：拿不到全号');
  SDK.uploadFile = orig;
  console.log(bad ? '\n❌ d257 有 ' + bad + ' 处不对' : '\n✅ d257 全部通过');
  process.exit(bad ? 1 : 0);
})();
