// -*- coding: utf-8 -*-
// ============ 演练 d7334 · 2026-11-14 问1075-04／05：补价、确认价这一刻补跑账本额度闸（先款后货，集采也走）+ ovHold + 所见版本 ============
// 反证（审查员复现）：集采客户零打款，先只锁量开单（待定价不占），领导批准后业务经理补价 17.5 万——旧代码靠 !plan.stockOwner 跳过，放行；现必须拦。
// 正证：打款够则补价、确认价放行；打款不够差一分都拦。ovHold 在补价拦；补价不带所见版本拦、过期版本拦。
// 红：见 d7334 内变异（把 priceBookGate 抹空即红）。
const fs = require('fs');
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (openid, ev) => { as(openid); return await api.main(ev); };
const JC = '集采分公司', SP1 = 'Φ14×9000', CUST = '演练客户公司', KEY = CUST.toLowerCase();
const rowOf = (spec, w, price) => ({ cat: '螺纹钢', spec: spec, pieces: 10, weight: w, quotePrice: price });
let seq = 0;
function seed(payFen) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent();
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '集采经理', role: 'sales', status: 'active', orgUnit: JC },
    { _id: 'u-b', _openid: 'o-b', name: '集采领导', role: 'boss', status: 'active', orgUnit: JC },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none', stockOwner: JC, items: [{ spec: SP1, pieces: 280, weight: 1000, settled: true, costPrice: 3000 }], totalWeight: 1000, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = [];
  S.cust_books = [{ _id: 'cb1', ownerUnit: JC, customerKey: KEY, customerName: CUST, limitFen: 0, mgrOpenid: 'o-s' }];
  S.cust_pays = payFen ? [{ _id: 'cp1', ownerUnit: JC, customerKey: KEY, customerName: CUST, amountFen: payFen, payDate: '2026-11-01', reqId: 'd7334' }] : [];
}
const submit = (rows, extra) => call('o-s', Object.assign({ action: 'submitPlan', payTerm: 'cash', stockOwner: JC, salesManager: '集采经理', projectName: '演练项目', address: '山西省运城市闻喜县', schemeCode: 'Q75-' + (++seq), delivery: 'self', lockMode: true, customerName: CUST, rows: rows }, extra || {}));
const planOf = id => S.plans.find(p => p._id === id) || {};
const fill = (id, prices, extra) => call('o-s', Object.assign({ action: 'fillPlanPrice', planId: id, prices: prices, seenRev: planOf(id).rev || 0 }, extra || {}));
async function lockedPending() {
  const r = await submit([rowOf(SP1, 50, 0)]);
  if (!r.ok) { console.log('   开单失败：' + r.msg); return ''; }
  const id = r.data.id;
  const a = await call('o-b', { action: 'reviewPlan', id: id, pass: true, seenRev: planOf(id).rev || 0 });
  if (!a.ok) console.log('   批准失败：' + a.msg);
  return id;
}
(async function () {
  console.log('\n【d7334】问1075-04／05 补价账本闸');
  const FEN = 50 * 3500 * 100;   // 17.5 万元
  console.log('\n① 反证：集采零打款补价 17.5 万须拦');
  seed(0);
  let id = await lockedPending();
  ok(planOf(id).priceState === 'pending', '锁量单批准后待定价');
  let r = await fill(id, { [SP1]: 3500 });
  ok(r.ok === false && planOf(id).priceState === 'pending', '零打款补价 17.5 万：拦下，仍待定价：' + (r.msg || ''));
  console.log('\n② 正证与差一分');
  seed(FEN - 1); id = await lockedPending();
  r = await fill(id, { [SP1]: 3500 });
  ok(r.ok === false && planOf(id).priceState === 'pending', '打款差 1 分：拦：' + (r.msg || ''));
  seed(FEN); id = await lockedPending();
  r = await fill(id, { [SP1]: 3500 });
  ok(r.ok === true && planOf(id).priceState === 'confirming', '打款恰够：放行进待确认价' + (r.ok ? '' : '：' + r.msg));
  console.log('\n③ 确认价时再核一次（补价后账变少）');
  S.cust_pays = [{ _id: 'cp1', ownerUnit: JC, customerKey: KEY, customerName: CUST, amountFen: FEN - 1, payDate: '2026-11-01', reqId: 'd7334' }];
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id, pass: true, seenRev: planOf(id).rev || 0 });
  ok(r.ok === false && planOf(id).priceState === 'confirming', '确认价时账不够：拦，仍待确认价：' + (r.msg || ''));
  S.cust_pays[0].amountFen = FEN;
  r = await call('o-b', { action: 'confirmPlanPrice', planId: id, pass: true, seenRev: planOf(id).rev || 0 });
  ok(r.ok === true && !planOf(id).priceState, '账够：确认价放行' + (r.ok ? '' : '：' + r.msg));
  console.log('\n④ ovHold 与所见版本');
  seed(FEN); id = await lockedPending();
  S.plans.find(p => p._id === id).ovHold = true;
  r = await fill(id, { [SP1]: 3500 });
  ok(r.ok === false && /运维核实/.test(r.msg || '') && planOf(id).priceState === 'pending', 'ovHold：补价拦：' + (r.msg || ''));
  delete S.plans.find(p => p._id === id).ovHold;
  r = await call('o-s', { action: 'fillPlanPrice', planId: id, prices: { [SP1]: 3500 } });
  ok(r.ok === false && planOf(id).priceState === 'pending', '不带所见版本：拦：' + (r.msg || ''));
  r = await fill(id, { [SP1]: 3500 }, { seenRev: (planOf(id).rev || 0) + 5 });
  ok(r.ok === false && planOf(id).priceState === 'pending', '过期所见版本：拦：' + (r.msg || ''));
  r = await fill(id, { [SP1]: 3500 });
  ok(r.ok === true, '带当前版本：放行' + (r.ok ? '' : '：' + r.msg));
  console.log('\n⑤ 变异：抹掉 priceBookGate 须红');
  const src = fs.readFileSync(require('path').join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  ok(/async function priceBookGate\(me, plan, rows\) \{\n  let g;/.test(src) && (src.match(/priceBookGate\(me, plan,/g) || []).length >= 3, '补价与确认价两处都调 priceBookGate（锚点在）');
  console.log(bad ? '\n❌ d7334 有 ' + bad + ' 处不对' : '\n✅ d7334 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
