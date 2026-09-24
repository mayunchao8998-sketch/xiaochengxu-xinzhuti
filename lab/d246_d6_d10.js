// d246 · D6 闻喜库客户存货任务带司机、电话 + D10 上传「异常说明」（演练断言-第1-2批 第 1 批；设计 09-24 草稿，给代码抄进 lab/）
// 口径：D6 本批只出司机、电话（闻喜库全号岗）；证件号 D5 后补（本批断言「不出」）。D10 说明选填、60 字截断、领导看打码、客户白名单不带
// 草稿：现在的代码跑会红（D6、D10 都没做）——先红后绿
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const A = '山西测试甲钢铁有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role: role, status: 'active', phoneVerified: true }, x || {});
const G = ['bill', 'stamp', 'head', 'tail'];
function seed(dir) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bt', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('w', 'wenxi'), U('g', 'guest', { company: A, companyKey: A, companyRole: 'owner' })];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KH-T-01', customerOpenid: 'o-g', companyKey: A, company: A, direction: dir || 'out', status: 'wenxi_pending', exported: true,
    truck: '晋测·A0001', driver: '测司机', driverPhone: '10000000001', rows: [{ spec: 'Φ20×12', pieces: 64, weight: 25.6 }], wenxiBills: [], logs: [] }];
  S.orders = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
const up = (extra) => Object.assign({ action: 'uploadWenxiBill', id: 'cs_cs1', pieces: [{ spec: 'Φ20×12', pieces: 62 }] },
  G.reduce((o, g) => (o[g] = ['cloud://' + g + '1'], o), {}), extra || {});
const J = () => S.customer_stock_jobs[0];
const curBill = () => { const a = (J().wenxiBills || []).filter(b => !b.superseded); return a[a.length - 1] || {}; };
(async () => {
  console.log('\n【d246】D6 / D10');

  console.log('\nD6 闻喜库客户存货任务带司机、电话');
  seed();
  as('o-w'); let r = await api.main({ action: 'qWenxiTasks' });
  const t = r.ok && (r.data || []).find(x => x._id === 'cs_cs1');
  const tr = t && t.trucks && t.trucks[0] || {};
  ok(tr.driver === '测司机', 'D6 车行 driver（' + tr.driver + '）');
  ok(tr.driverPhone === '10000000001', 'D6 车行 driverPhone 全号（闻喜库能拨）（' + tr.driverPhone + '）');
  ok(!tr.driverIdNo, 'D6 证件号本批不出（D5 后补）');
  as('o-g'); r = await api.main({ action: 'qWenxiTasks' });
  ok(!r.ok, 'D6 越权：客户调 qWenxiTasks 拒');
  as('o-k'); r = await api.main({ action: 'qWenxiTasks' });
  ok(!r.ok, 'D6 越权：库管调 qWenxiTasks 拒（闻喜库专属）');

  console.log('\nD10 上传「异常说明」');
  seed('in');
  as('o-w'); r = await api.main(up({ note: '少装两件' }));
  ok(r.ok && curBill().note === '少装两件', 'D10 带说明：当前有效版 note = 原文（' + (r.ok ? curBill().note : r.msg) + '）');
  ok(!/少装两件/.test(String(J().stReason || '') + JSON.stringify(J().stHist || [])), 'D10 说明是上传备注、不是状态原因：状态历史里没有这句（审核 09-24 定）');
  seed('in');
  as('o-w'); r = await api.main(up());
  ok(r.ok && (curBill().note || '') === '', 'D10 不带说明：成功（选填，不拦）');
  seed('in');
  as('o-w'); r = await api.main(up({ note: '字'.repeat(70) }));
  ok(r.ok && (curBill().note || '').length === 60, 'D10 70 字截到 60（不拒）');
  seed('in');
  as('o-w'); await api.main(up({ note: '司机电话 10000000001' }));
  Object.assign(J(), { reviewBy: '人bt', reviewByOpenid: 'o-bt' });   // 2026-09-24 代码：fixture 补——公司领导按单号只看待审批的、和他审批过的（隔离返修单 6 / D9），草稿没写审批人，领导被拒在打码之前
  as('o-bt'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && /司机电话/.test(JSON.stringify(r.data)) && !/司机电话 10000000001/.test(JSON.stringify(r.data)), 'D10 领导看说明里的电话是打码的（说明本身要在）');
  as('o-k'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && /司机电话 10000000001/.test(JSON.stringify(r.data)), 'D10 库管看说明原文（全号口径）');
  as('o-g'); r = await api.main({ action: 'qCustStockDoc', id: 'cs1' });
  ok(r.ok && !/司机电话|少装/.test(JSON.stringify(r.data)) && !('note' in ((r.data && r.data.job) || {})), 'D10 越权：客户返回体不带内部说明');
  as('o-g'); r = await api.main(up({ note: 'x' }));
  ok(!r.ok, 'D10 越权：客户调上传拒');

  // 2026-09-24 代码：D10 页面静态（施工单「页-wxtask」：只客户存货任务多一栏，出库单没有；submit 带 note）
  { const fs0 = require('fs'), MP0 = path.join(__dirname, '..', 'miniprogram', 'pages', 'wxtask');
    const wm = fs0.readFileSync(path.join(MP0, 'index.wxml'), 'utf8'), wj = fs0.readFileSync(path.join(MP0, 'index.js'), 'utf8');
    ok(/wx:if="\{\{cur\.isCs\}\}">\s*<input class="wt-note" maxlength="60"[^>]*placeholder="异常说明"/.test(wm) && (wm.match(/异常说明"/g) || []).length === 1, 'D10 静态：弹层只在客户存货任务（cur.isCs）多一栏「异常说明」，占位字只写字段名');
    ok(/isCs: String\(oid \|\| ''\)\.indexOf\('cs_'\) === 0/.test(wj) && /if \(cur\.isCs\) body\.note = /.test(wj), 'D10 静态：只有 cs_ 任务算客户存货；提交只在客户存货任务带 note（出库单不带）'); }
  console.log(bad ? '\n❌ d246 有 ' + bad + ' 处不对' : '\n✅ d246 全部通过');
  process.exit(bad ? 1 : 0);
})();
