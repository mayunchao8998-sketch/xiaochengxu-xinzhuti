// ============ 演练 d4561 · 2026-11-07 问734 审核裁：补价挂先款后货闸、部分填价拦下、确认价走亏损闸 ============
// 正证：全空（只锁量）/全填都能提；预付够则补价放行；价高于成本确认价放行。
// 反证：部分填价在开单和补价都拦并报哪一行；预付不足补价拦（开关开）；确认价时不再核预付；低于成本的确认价须领导「知道亏」。
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const CC = require('../cloudfunctions/api/custcredit.js');
const DEFAULT_FLAGS = CC.FLAGS;
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const flags = on => { CC.FLAGS = Object.freeze(Object.assign({}, DEFAULT_FLAGS, { blockPrepay: on })); };
const SP1 = 'Φ14×9000', SP2 = 'Φ16×9000', CUST = '演练客户公司', KEY = CUST.toLowerCase();
const rowOf = (spec, w, price) => ({ cat: '螺纹钢', spec: spec, pieces: 10, weight: w, quotePrice: price });
let seq = 0;
function seed(ledgerFen) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', orgUnit: '贸易分公司' },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active' }
  ];
  S.orders = [
    { _id: 'in1', code: 'RK1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none', items: [{ spec: SP1, pieces: 28, weight: 100, settled: true, costPrice: 3000 }, { spec: SP2, pieces: 28, weight: 100, settled: true, costPrice: 3000 }], totalWeight: 200, logs: [] }
  ];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.cust_credit_ledger = [];
  if (ledgerFen) S.cust_credit_ledger.push({ _id: 'cc1', companyKey: KEY, kind: 'deposit', amountFen: ledgerFen, date: '2026-10-20', refCode: '', reverseOf: '', idemKey: 'k1' });
}
const submit = (rows, extra) => call('o-s', Object.assign({ action: 'submitPlan', salesManager: '杨晓锋', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'Q61-' + (++seq), delivery: 'self', lockMode: true, customerName: CUST, rows: rows }, extra || {}));
const planOf = id => S.plans.find(p => p._id === id) || {};

(async function () {
  console.log('\n【d4561】问734 审核裁补充');
  console.log('\n① 开单：部分填价拦下并报行，全空/全填放行');
  seed(0); flags(false);
  let r = await submit([rowOf(SP1, 10, 3300), rowOf(SP2, 10, 0)]);
  ok(r.ok === false && /第 2 行/.test(r.msg || '') && /Φ16×9000/.test(r.msg || '') && S.plans.length === 0, '两行只填一行：拦下，报第 2 行没填，没落单：' + (r.msg || ''));
  r = await submit([rowOf(SP1, 10, 0), rowOf(SP2, 10, 3300)]);
  ok(r.ok === false && /第 1 行/.test(r.msg || ''), '反过来第 1 行没填：报第 1 行：' + (r.msg || ''));
  r = await submit([rowOf(SP1, 10, 0), rowOf(SP2, 10, 0)]);
  ok(r.ok === true && planOf(r.data.id).priceState === 'pending', '全空：放行，落待定价');
  r = await submit([rowOf(SP1, 10, 3300), rowOf(SP2, 10, 3400)]);
  ok(r.ok === true && !planOf(r.data.id).priceState, '全填：放行，不进待定价');

  console.log('\n② 补价：部分填价拦下并报行');
  seed(0);
  r = await submit([rowOf(SP1, 10, 0), rowOf(SP2, 10, 0)]);
  const id = r.data.id;
  await call('o-b', { action: 'reviewPlan', id: id, pass: true });
  r = await call('o-s', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SP1]: 3300 } });
  ok(r.ok === false && /第 2 行/.test(r.msg || '') && planOf(id).priceState === 'pending', '只补一行：拦下报第 2 行，状态仍待定价：' + (r.msg || ''));
  r = await call('o-s', { action: 'fillPlanPrice', planId: id, seenRev: ((S.plans.find(p => p._id === id) || {}).rev || 0), prices: { [SP1]: 3300, [SP2]: 3400 } });
  ok(r.ok === true && planOf(id).priceState === 'confirming', '每行都补：放行' + (r.ok ? '' : '：' + r.msg));

  console.log('\n③ 补价挂先款后货闸（开关开）');
  const NEED = (3300 * 10 + 3400 * 10) * 100;   // 67,000 元
  seed(NEED - 1); flags(true);
  r = await submit([rowOf(SP1, 10, 0), rowOf(SP2, 10, 0)]);
  ok(r.ok === true, '待定价时开单不核预付（金额 0，不占）');
  const id2 = r.data.id;
  await call('o-b', { action: 'reviewPlan', id: id2, pass: true });
  ok(planOf(id2).status === 'locked', '待定价批准通过，预付没拦（待定价不占资金）' + (planOf(id2).status === 'locked' ? '' : '：' + JSON.stringify(planOf(id2).status)));
  r = await call('o-s', { action: 'fillPlanPrice', planId: id2, seenRev: ((S.plans.find(p => p._id === id2) || {}).rev || 0), prices: { [SP1]: 3300, [SP2]: 3400 } });
  ok(r.ok === false && /预付不足/.test(r.msg || '') && planOf(id2).priceState === 'pending', '预付差 1 分：补价被拦，仍待定价：' + (r.msg || ''));
  S.cust_credit_ledger[0].amountFen = NEED;
  r = await call('o-s', { action: 'fillPlanPrice', planId: id2, seenRev: ((S.plans.find(p => p._id === id2) || {}).rev || 0), prices: { [SP1]: 3300, [SP2]: 3400 } });
  ok(r.ok === true && planOf(id2).priceState === 'confirming', '预付补够：补价放行' + (r.ok ? '' : '：' + r.msg));
  S.cust_credit_ledger[0].amountFen = 1;
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id2, seenRev: planOf(id2).rev, pass: true });
  ok(r.ok === true && !planOf(id2).priceState, '确认价时不再核预付（预付后来变少也不拦）' + (r.ok ? '' : '：' + r.msg));
  flags(false);
  seed(NEED - 1);
  r = await submit([rowOf(SP1, 10, 0), rowOf(SP2, 10, 0)]);
  const id3 = r.data.id; await call('o-b', { action: 'reviewPlan', id: id3, pass: true });
  r = await call('o-s', { action: 'fillPlanPrice', planId: id3, seenRev: ((S.plans.find(p => p._id === id3) || {}).rev || 0), prices: { [SP1]: 3300, [SP2]: 3400 } });
  ok(r.ok === true, '开关关：预付不足也放行（开关照现行）');

  console.log('\n④ 确认价走亏损闸（账本成本 3000 元/吨）');
  seed(0); flags(false);
  r = await submit([rowOf(SP1, 10, 0)]);
  const id4 = r.data.id; await call('o-b', { action: 'reviewPlan', id: id4, pass: true });
  r = await call('o-s', { action: 'fillPlanPrice', planId: id4, seenRev: ((S.plans.find(p => p._id === id4) || {}).rev || 0), prices: { [SP1]: 2900 } });
  ok(r.ok === true, '补低于成本的价：业务经理能补（拦在领导确认）');
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id4, seenRev: planOf(id4).rev, pass: true });
  ok(r.ok === false && r.needLossConfirm === true && planOf(id4).priceState === 'confirming', '领导直接确认低于成本的价：被拦，要「知道亏」：' + (r.msg || ''));
  const fen = r.loss && r.loss.bookFen;
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id4, seenRev: planOf(id4).rev, pass: true, confirmLossFen: fen });
  ok(r.ok === true && !planOf(id4).priceState && !!planOf(id4).lossConfirm, '带账面数确认「知道亏」：放行并留确认记录' + (r.ok ? '' : '：' + r.msg));
  seed(0);
  r = await submit([rowOf(SP1, 10, 0)]);
  const id5 = r.data.id; await call('o-b', { action: 'reviewPlan', id: id5, pass: true });
  await call('o-s', { action: 'fillPlanPrice', planId: id5, seenRev: ((S.plans.find(p => p._id === id5) || {}).rev || 0), prices: { [SP1]: 3300 } });
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id5, seenRev: planOf(id5).rev, pass: true });
  ok(r.ok === true && !planOf(id5).lossConfirm, '反证：高于成本的价直接确认，不要亏损确认');

  console.log('\n④b 确认价和其他写动作同口径：所见版本过期、等运维核实都拦');
  seed(0); flags(false);
  r = await submit([rowOf(SP1, 10, 0)]);
  const id7 = r.data.id; await call('o-b', { action: 'reviewPlan', id: id7, pass: true });
  await call('o-s', { action: 'fillPlanPrice', planId: id7, seenRev: ((S.plans.find(p => p._id === id7) || {}).rev || 0), prices: { [SP1]: 3300 } });
  const rev7 = planOf(id7).rev;
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id7, pass: true });
  ok(r.ok === false && planOf(id7).priceState === 'confirming', '不带所见版本：拦（请更新小程序）：' + (r.msg || ''));
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id7, seenRev: rev7 - 1, pass: false });
  ok(r.ok === false && planOf(id7).priceState === 'confirming', '过期的所见版本驳回价：拦，价不动：' + (r.msg || ''));
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id7, seenRev: rev7 - 1, pass: true });
  ok(r.ok === false && planOf(id7).priceState === 'confirming', '过期的所见版本确认价：拦：' + (r.msg || ''));
  planOf(id7).ovHold = true;
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id7, seenRev: rev7, pass: true });
  ok(r.ok === false && /运维核实/.test(r.msg || '') && planOf(id7).priceState === 'confirming', '等运维核实的计划：确认价被拦：' + (r.msg || ''));
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id7, seenRev: rev7, pass: false });
  ok(r.ok === false && /运维核实/.test(r.msg || ''), '等运维核实的计划：驳回价也被拦');
  delete planOf(id7).ovHold;
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id7, seenRev: rev7, pass: true });
  ok(r.ok === true && !planOf(id7).priceState, '反证：版本对、没挂核实：正常确认价' + (r.ok ? '' : '：' + r.msg));

  console.log('\n⑤ 领导待办列表：待确认价的锁价计划要出现，点进去能确认价');
  seed(0); flags(false);
  r = await submit([rowOf(SP1, 10, 0)]);
  const id6 = r.data.id; await call('o-b', { action: 'reviewPlan', id: id6, pass: true });
  r = await call('o-b', { action: 'qPlans', status: 'locked' });
  let it = (r.data || []).find(x => x._id === id6);
  ok(r.ok && !!it && it.priceState === 'pending' && (it.acts || []).indexOf('confirmPlanPrice') < 0, '待定价：在锁定列表但领导没有确认价动作（还没补价）');
  await call('o-s', { action: 'fillPlanPrice', planId: id6, seenRev: ((S.plans.find(p => p._id === id6) || {}).rev || 0), prices: { [SP1]: 3300 } });
  r = await call('o-b', { action: 'qPlans', status: 'locked' });
  it = (r.data || []).find(x => x._id === id6);
  ok(!!it && it.priceState === 'confirming' && (it.acts || []).indexOf('confirmPlanPrice') >= 0, '待确认价：领导列表里有，且带「确认价」动作' + (it ? '：' + JSON.stringify(it.acts) : ''));
  r = await call('o-s', { action: 'qPlans', status: 'locked' });
  it = (r.data || []).find(x => x._id === id6);
  ok(!!it && (it.acts || []).indexOf('confirmPlanPrice') < 0, '反证：提交人（业务经理）自己的列表里没有确认价动作');
  const src = require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/pages/planapprove/logic.js'), 'utf8');
  ok(/priceState === 'confirming' && \(x\.acts \|\| \[\]\)\.indexOf\('confirmPlanPrice'\)/.test(src) && /concat\(lkConfirm\)/.test(src) && /lkDone/.test(src), '审批页把待确认价并入待我办，不再放进已完成');

  const pj = require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/pages/plan/index.js'), 'utf8');
  const pw = require('fs').readFileSync(require('path').join(__dirname, '../miniprogram/pages/plan/index.wxml'), 'utf8');
  ok(/p\.priceState === 'pending'[\s\S]{0,400}priceOpen: true/.test(pj) && /<price-sheet /.test(pw) && !/先补价：到详情页/.test(pj), '业务经理计划列表：点待定价直接弹补价半屏（不再只弹提示）');
  ok(/PA\.submitPrice\(/.test(pj), '半屏提交走 planActs.submitPrice 同一份');
  { const fs = require('fs'); const wxss = fs.readFileSync('miniprogram/pages/plan/index.wxss', 'utf8'); const wxml = fs.readFileSync('miniprogram/pages/plan/index.wxml', 'utf8');
    ok(/\.cbrow-bot > \.numfld \+ \.numfld\.pricefld\{\s*margin-left:24rpx;\s*\}/.test(wxss) && /numfld pricefld/.test(wxml), '开单页本身：吨数列与单价框间距 24rpx（320 宽）'); }

  console.log(bad ? '\n❌ d4561 有 ' + bad + ' 处不对' : '\n✅ d4561 全部通过');
  process.exit(bad ? 1 : 0);
})();
