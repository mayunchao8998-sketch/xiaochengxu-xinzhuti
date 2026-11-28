// d5192 · 2026-11-01 两审越权①：qPlanCheck 草稿传未授权货源，必须回无权限、不露该货源的可提吨数
//   业务经理（贸易分公司）没有「华东分公司」寄存的提交授权；草稿 stockOwner 写华东分公司 → 必须被拒；
//   对照：同一业务经理的自营草稿（不带货源）照常出检查结果。
//   反证：--bug 撤掉 api/index.js 里「草稿货源须在 stockOwnerList 内」一行 → 必须有断言变红（泄露「可用 xx 吨」）。
//   跑法：export UNITSTOCK_LEGACY_NEW=1; perl -e 'alarm 300; exec @ARGV' node lab/d5192_q162_planchk_owner_leak.js [--bug]
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./load'); const { load, S, as } = L;
const BUG = process.argv.indexOf('--bug') >= 0;
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const FIX = "if (p.stockOwner && !(await stockOwnerList(me)).some(function (x) { return x && x.name === p.stockOwner; })) return fail(NOPE_MSG);";
const SPEC = 'Φ20×12000', OWN = '华东分公司';
const TODAY = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
const api = load('cloudfunctions/api/index.js', BUG ? { replace: [{ from: FIX, to: '' }] } : {});
const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 999, quotePrice: 1100 }];
const seed = () => { Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [{ _id: 's', _openid: 'o-s', name: 's', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' }];
  S.orders = [{ _id: 'CI', code: 'CI', mode: 'in', date: TODAY, voided: false, stockOwner: OWN, orgUnit: OWN, totalWeight: 5, items: [{ spec: SPEC, weight: 5, settled: true, costPrice: 1000 }] }];
  S.prices = []; S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.millstock = [{ _id: 'CONFIG', fundLimit: 5000000 }]; S.cust_credit_ledger = []; };
(async () => {
  console.log('\n【d5192】qPlanCheck 草稿未授权货源' + (BUG ? '（--bug 撤修）' : ''));
  seed(); as('o-s');
  const r = await api.main({ action: 'qPlanCheck', draft: { customerName: '演练客户', rows, stockOwner: OWN, payMode: 'prepay' } });
  const txt = JSON.stringify(r);
  ok(!r.ok, '1 未授权货源的草稿被拒（' + (r.msg || '放行了') + '）');
  ok(!/可用|可提/.test(txt) && !/5\.000/.test(txt), '2 回包不含该货源的可提吨数');
  seed(); as('o-s');
  const r2 = await api.main({ action: 'qPlanCheck', draft: { customerName: '演练客户', rows, payMode: 'prepay' } });
  ok(r2.ok, '3 对照：自营草稿（不带货源）照常出检查结果');
  console.log('\n结果：' + (bad ? '❌ ' + bad + ' 项不过（共 ' + n + '）' : '✅ 全部通过（' + n + ' 条断言）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
