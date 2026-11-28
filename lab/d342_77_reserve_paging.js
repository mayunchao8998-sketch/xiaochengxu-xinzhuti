// d342 · 2026-09-26 本机代码：Codex 第九轮 77——锁货 / 出单中的计划占用只读头 1000 张，第 1001 张起漏算、多卖
// livePlanReservedBySpec 的 locked、issuing 两处翻页读全，翻到上限还没读完就失败关闭；客户现货、提交 / 审批再核、AI 同源
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const aiData = load('cloudfunctions/ai/data.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const A = 'Φ20×12000', B = 'Φ25×12000';
function seed(n, kind, lastSpec) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 's', _openid: 'o-s', name: '业务', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' }];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: A, weight: 30000, pieces: 0 }, { spec: B, weight: 600, pieces: 0 }], totalWeight: 30600 }];
  S.plans = []; S.prices = []; S.counters = []; S.oplogs = []; S.requests = []; S.reqResults = [];
  for (let i = 0; i < n; i++) {
    const last = i === n - 1 && lastSpec;
    const p = { _id: 'p' + String(i).padStart(5, '0'), schemeCode: 'JH' + i, mode: 'lock', customerName: '演练客户', companyKey: '演练客户',
      rows: [{ spec: last ? B : A, weight: last ? 500 : 1, pieces: 0 }], createTime: new Date() };
    if (kind === 'locked') p.status = 'locked'; else Object.assign(p, { status: 'approved', issuing: true, issuingAt: Date.now() });
    S.plans.push(p);
  }
}
const leftOf = (r, spec) => ((r.data && r.data.specs) || []).find(x => x.spec === spec);
const sub = w => call('o-s', { action: 'submitPlan', salesManager: '业务', customerName: '演练客户', projectName: '项目', address: '山西省运城市', delivery: 'self', planDate: '2026-09-26',
  trucks: [{ truckNo: '晋A00001', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: B, weight: w, quotePrice: 3300 }] }] });
(async () => {
  console.log('\n【d342】77 计划占用翻页读全');
  for (const kind of ['locked', 'issuing']) {
    seed(1001, kind, true);
    const g = await call('o-g', { action: 'qGuestStock' });
    const b = leftOf(g, B);
    ok(g.ok && (!b || Math.abs(b.left - 100) < 0.001), '★ 77-1 ' + kind + ' 1001 张（第 1001 张占 B 规格 500 吨）：客户现货 B 只剩 100 吨（' + (b ? b.left : '不出') + '）');
    const n0 = S.plans.length;
    const r = await sub(200);
    ok(!r.ok && /库存不够|差/.test(r.msg || '') && S.plans.length === n0, '★ 77-2 ' + kind + '：提 B 规格 200 吨，按读全的占用拦住（' + (r.msg || 'ok') + '）');
    let ai = null; try { ai = await aiData.guestStockStrict(); } catch (e) { ai = { err: e.message }; }
    const ab = ai && (ai.specs || []).find(x => x.spec === B);
    ok(!!ai && !ai.err && (!ab || Math.abs(ab.left - 100) < 0.001), '77-3 ' + kind + '：AI 客户现货同源，B 只剩 100 吨（' + (ab ? ab.left : (ai && ai.err) || '不出') + '）');
  }
  // 2026-09-26 77b：改一次聚合以后没有翻页上限——20001 张照常读全
  seed(20001, 'locked', true);
  const gA = await call('o-g', { action: 'qGuestStock' });
  const bA = leftOf(gA, B), aA = leftOf(gA, A);
  ok(gA.ok && (!bA || Math.abs(bA.left - 100) < 0.001) && (!aA || Math.abs(aA.left - (30000 - 20000)) < 0.001), '★ 77b-1 20001 张（一次聚合，没有页界）：A 剩 10000、B 剩 100（' + (aA && aA.left) + ' / ' + (bA ? bA.left : '不出') + '）');
  // 聚合读失败：失败关闭
  seed(5, 'locked', true);
  S.__aggThrowOn = { plans: 'database request timeout' };   // 只坏占用那一次聚合，计划本身照读得到
  const g2 = await call('o-g', { action: 'qGuestStock' });
  const n1 = S.plans.length;
  const r2 = await sub(1);
  S.plans.push({ _id: 'pz', schemeCode: 'JHZ', status: 'pending', mode: 'lock', orgUnit: '物资贸易总部', customerName: '演练客户', companyKey: '演练客户', rows: [{ spec: B, weight: 1 }], createTime: new Date() });
  const rb = await call('o-b', { action: 'reviewPlan', id: 'pz', pass: false, returnShort: true });
  let ai2 = null; try { ai2 = await aiData.guestStockStrict(); } catch (e) { ai2 = { err: e.message }; }
  S.__aggThrowOn = null;
  ok(g2.msg === '暂时办不了，请稍后再试' && !r2.ok && /暂时办不了/.test(r2.msg || '') && S.plans.length === n1 + 1 && !rb.ok && rb.msg === '暂时办不了，请稍后再试' && S.plans.find(p => p._id === 'pz').status === 'pending' && !!ai2 && !!ai2.err,
    '★ 77-4 占用聚合读失败：客户现货「暂时办不了」、提交不放行、一键退回不动、AI 照实抛（' + [g2.msg, r2.msg, rb.msg, ai2 && ai2.err].join('｜') + '）');
  // 组数到上限（1000 个规格）：失败关闭
  seed(0, 'locked', false);
  for (let i = 0; i < 1000; i++) S.plans.push({ _id: 'q' + i, status: 'locked', mode: 'lock', rows: [{ spec: 'Φ' + (10 + i) + '×9000', weight: 1 }], createTime: new Date() });
  const g3 = await call('o-g', { action: 'qGuestStock' });
  let ai3 = null; try { ai3 = await aiData.guestStockStrict(); } catch (e) { ai3 = { err: e.message }; }
  ok(g3.msg === '暂时办不了，请稍后再试' && !!ai3 && !!ai3.err, '★ 77b-2 占用按规格到 1000 组上限：客户现货「暂时办不了」、AI 照实抛（' + (ai3 && ai3.err) + '）');
  // 2026-09-26 77b（审核 5el，替 iso77/t2 的按页注入——现在没有页了）：占用那一次聚合读失败，各出口都失败关闭、不留半截
  { const DOWN = '暂时办不了，请稍后再试';
    const res = [];
    const arm = n => { S.__aggThrowNth = { col: 'plans', skip: n }; };
    seed(5, 'locked', true); arm(1); let n0 = S.plans.length;
    const r2 = await sub(1);
    res.push(['提交落库后再核', !r2.ok && r2.msg === DOWN && S.plans.filter(p => p.status !== 'canceled' && p.status !== 'withdrawn').length === n0, r2.msg]);
    const mkRv = () => S.plans.push({ _id: 'rv1', schemeCode: 'JHRV1', status: 'pending', mode: 'lock', orgUnit: '物资贸易总部', customerName: '演练客户', companyKey: '演练客户', salesManager: '业务', salesOpenid: 'o-s', rev: 0, rows: [{ cat: '螺纹钢', spec: B, weight: 1, quotePrice: 3300 }], createTime: new Date() });
    seed(5, 'locked', true); mkRv(); arm(0); let o0 = S.orders.length;
    const rv = await call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 });
    res.push(['审批批前再核', !rv.ok && rv.msg === DOWN && S.plans.find(p => p._id === 'rv1').status === 'pending' && S.orders.length === o0, rv.msg]);
    seed(5, 'locked', true); mkRv(); arm(1);
    const rv2 = await call('o-b', { action: 'reviewPlan', id: 'rv1', pass: true, rev: 0 });
    const live = S.orders.filter(o => o.planId === 'rv1' && o.voided !== true).length;
    res.push(['审批批后再核', !rv2.ok && S.plans.find(p => p._id === 'rv1').status === 'pending' && live === 0, rv2.msg + ' 未作废单 ' + live]);
    S.__aggThrowNth = null;
    ok(res.every(r => r[1]), '★ 77b-3 占用聚合在第二道读失败：提交落库后再核撤掉、审批批前 / 批后再核都不放行、不留没作废的出库单（' + res.map(r => r[0] + (r[1] ? '✓' : '✗') + ' ' + r[2]).join('｜') + '）'); }
  // 2026-09-26 77b：lab/i77 下隔离复现（t1 读全、t3 翻页中途改状态 a/b/c/d/d2/e、t3e 审批批前批后、t4 不漏字段 / 读不全、t6 AI 与客户现货同源）逐个跑，要求无 FAIL。
  // 收进 lab 时改了三处：common.js 快照路径换成本仓库；t3 的卡点放在那一次聚合上（没有第 2 页了）；t4 的「读不全」改成那一次聚合失败。t2 按页注入对一次聚合不适用，由上面 77-4、77b-3 覆盖
  { const { execFileSync } = require('child_process');
    const run = f => { try { return execFileSync(process.execPath, [path.join(__dirname, 'i77', f)], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }); } catch (e) { return String(e.stdout || '') + '\nEXIT ' + e.status; } };
    for (const [f, m] of [['t1_paging.js', 't1 3000 / 2000 张：客户现货、AI、提交闸、审批再核、一键退回同数'], ['t3_race.js', 't3 读占用时别人改状态（a/b/c/d/d2/e）：不漏算、不重算、审批不超卖'],
      ['t3e_review_race.js', 't3e 审批批前、批后两道再核都拦住'], ['t4_leak.js', 't4 客户现货不漏字段、读不全失败关闭'], ['t6_ai_scope_boot.js', 't6 AI 与客户现货页同源']]) {
      const out = run(f); const fails = out.match(/^\s*FAIL .*$/mg) || [];
      ok(!fails.length && !/EXIT/.test(out) && /PASS \d+ \/ FAIL 0/.test(out), m + '（' + f + '）' + (fails.length ? '｜' + fails.slice(0, 2).join('｜').trim() : ''));
    } }
  // 5el ③：AI 算钱、算库存的地方严格读——订单某一页读失败，额度问答说暂不可用、审批风险回查不到、每日批量整批不出
  { const asst = load('cloudfunctions/ai/assistant.js'), aiIdx = load('cloudfunctions/ai/index.js');
    seed(3, 'locked', false); S.millstock = [{ _id: 'CONFIG', fundLimit: 4800000 }]; ['aichecks', 'aidaily', 'aipredicts', 'ailogs', 'aiconfig', 'aidocs'].forEach(c => { S[c] = []; });
    S.__throwOn = { orders: 'database request timeout' };
    const cr = await asst.answer({ role: 'boss', _openid: 'o-b', orgUnit: '公司领导' }, 'credit', {}, '2026-09-26', { orders: async () => [], prices: async () => [] });
    as('o-b'); const ar = await aiIdx.main({ action: 'approveRisk', planId: S.plans[0]._id });
    let dj = null; try { dj = await aiIdx._t.dailyJob(true); } catch (e) { dj = { err: e.message }; }
    S.__throwOn = null;
    ok(cr && cr.text === '额度暂不可用。' && ar && !ar.ok && /查不到/.test(ar.msg || '') && dj && !!dj.err && !S.aidaily.length,
      '★ 77b-4 订单读失败：AI 额度问答「额度暂不可用。」、审批风险「现在查不到」、每日批量整批不出（' + [cr && cr.text, ar && ar.msg, dj && dj.err].join('｜') + '）'); }
  // 77b：结存那一次聚合（订单）读失败——客户现货回「暂时办不了」，不弹内部原话
  seed(3, 'locked', false); S.__aggThrowOn = { orders: 'database request timeout' };
  const gO = await call('o-g', { action: 'qGuestStock' });
  S.__aggThrowOn = null;
  ok(gO.msg === '暂时办不了，请稍后再试', '★ 77b-6 结存聚合读失败：客户现货「暂时办不了」（' + gO.msg + '）');
  // 5el ④：客户现货页先读到一次、第二次读不全——规格列表、已锁合计一起清掉，不挂着上一次的
  { const { mkPage } = require('./mpload'); const W = globalThis.wx; W._store = {}; W.setStorageSync('user_role', 'guest'); W.setStorageSync('view_role', 'guest');
    let fail2 = false;
    const pg = mkPage('pages/customer/index.js', { call: async a => { if (a === 'qGuestStock') { if (fail2) throw new Error('暂时办不了，请稍后再试'); return { specs: [{ spec: B, left: 100, pieces: 5 }], lockedTotal: 500 };   /* 2026-10-17 审核：aab144ed 客户现货只回已锁合计 */ } if (a === 'qGuestQuotes') return { items: [], asOf: '' }; return {}; }, alert: () => {} });
    pg.load(); await new Promise(r => setTimeout(r, 60));
    const before = { n: (pg.data.shown || []).length, lk: pg.data.lockedTotal };
    fail2 = true; pg.load(); await new Promise(r => setTimeout(r, 60));
    ok(before.n === 1 && before.lk === '500.000' && (pg.data.shown || []).length === 0 && pg.data.lockedTotal === '0.000' && pg.data.total === '—',
      '★ 77b-5 客户现货页第二次读不全：规格列表、「另有 X 吨已锁」一起清掉（之前 ' + before.n + ' 行 / ' + before.lk + '）'); }
  console.log(bad ? '\n❌ d342 有 ' + bad + ' 处不对' : '\n✅ d342 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
