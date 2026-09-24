// d197 · 2026-09-23 待办 C4（+ Codex §3.1「新建单据成功后进入新单详情，有回我的计划 / 我的存货等确定出口」）
// ① 客户提计划完成卡：「看这一单 ›」navigateTo detail?plan=<新单 id>&from=plan；「完成」仍在（回提计划页）
// ② 客户存货提交成功：直接 navigateTo detail?cs=<新单 id>&from=custstock，返回落「我的存货」
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 40));

(async () => {
  console.log('\n【d197】C4 新建成功直达新单详情');
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' }];
  S.customer_stock_jobs = []; S.customer_stock_ledger = []; S.counters = []; S.oplogs = []; S.orders = []; S.plans = [];
  const nav = [];
  global.wx.navigateTo = o => { nav.push(o.url); if (o.success) o.success(); };
  const H = { call: async (a, d) => { as('o-g'); const r = await api.main(Object.assign({ action: a }, d || {})); if (!r.ok) throw new Error(r.msg); return r.data; } };

  console.log('\n① 提计划完成卡');
  const pl = mkPage('pages/plan/index.js', H);
  pl.setData({ okDone: true, doneCode: 'FA-0923-01', doneText: '已提交', doneId: 'plan123' });
  pl.doneOpen();
  ok(nav[nav.length - 1] === '/pages/detail/index?plan=plan123&from=plan', '「看这一单 ›」直达这张计划的详情（navigateTo，返回回完成卡）：' + nav[nav.length - 1]);
  const PW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.wxml'), 'utf8');
  const PJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.js'), 'utf8');
  ok(/wx:if="\{\{doneId\}\}" bindtap="doneOpen">看这一单 ›/.test(PW) && /bindtap="doneBack">完成/.test(PW) && /doneId: \(res && res\.id\)/.test(PJ), '完成卡：有新单 id 才出「看这一单 ›」（主按钮），「完成」保留为次按钮；id 取自 submitPlan 回的 res.id');

  console.log('\n② 客户存货提交成功');
  const cs = mkPage('pages/custstock/index.js', H);
  cs.setData({ direction: 'in', truck: '晋A77777', driver: '司机', driverPhone: '13800000001', rows: [{ spec: 'Φ16×9000', pieces: '10', weight: '20' }] });
  nav.length = 0;
  cs.submit(); await flush(); cs.confirmSummary(); await flush(); await flush();   // 2026-09-24 第 7 批 F3：提交先出核对摘要，「确认提交」才发
  const J = S.customer_stock_jobs[0];
  ok(!!J && nav[nav.length - 1] === '/pages/detail/index?cs=' + J._id + '&from=custstock', '提交成功直接进新单详情，返回落「我的存货」：' + nav[nav.length - 1]);

  console.log(bad ? ('\n❌ d197 有 ' + bad + ' 处不对') : '\n✅ d197 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
