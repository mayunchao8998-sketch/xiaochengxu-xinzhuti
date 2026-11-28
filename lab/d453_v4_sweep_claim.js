// d453 · 2026-09-28 V4 存疑 2（第十二轮；Codex 云测试）：超时提醒、暂停待处理、补资料、待转派、差异超时——先原子占标记，占到了才发
// ① 两轮定时并发：发出去的和单跑一轮一样多（旧写法先发后写，两轮都发）；再跑一轮不重发
// ② 占位写报错：这一项不发，这一段整轮抛错（定时入口记日志，返回里这一段为空），标记不落
// ③ 存疑 3：差异 open 件翻页读全；读报错、超过页数上限照实抛
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const bj = s => Date.parse(s + '+08:00');
const NOW = bj('2026-09-23T10:00:00');   // 周三 10 点
const OLD = new Date(bj('2026-09-18T09:00:00'));   // 上周五 9 点：到 NOW 超 48 工作小时
const tick = () => { as(''); return api.main({ Type: 'Timer', now: NOW, nowMs: NOW }); };
const KEYS = { plan: /JH-1/, pause: /暂停待处理/, fix: /补资料已停/, reassign: /待转派/, diff: /差异事项超时/ };
const count = () => { const c = {}; Object.keys(KEYS).forEach(k => { c[k] = (S.__sent || []).filter(x => KEYS[k].test(JSON.stringify(x.arg))).length; }); return c; };

function build() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__sent = []; S.__updThrowOn = null;
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '公司领导甲', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-bE', _openid: 'o-bE', name: '电商领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '电商分公司' },
    { _id: 'u-a', _openid: 'o-a', name: '运维甲', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管甲', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '电商分公司' }
  ];
  S.requests = []; S.oplogs = []; S.counters = [];
  S.plans = [{ _id: 'p1', status: 'pending', schemeCode: 'JH-1', customerName: '甲公司', orgUnit: '电商分公司', salesOpenid: 'o-s', rows: [], totalWeight: 1, stCode: 'pending_approval', stAt: OLD, createTime: OLD, logs: [] }];
  S.customer_stock_jobs = [{ _id: 'cs1', code: 'KC-1', status: 'keeper_confirm', direction: 'in', pauseAgreed: { at: OLD }, stCode: 'keeper_confirm', stAt: new Date(NOW), createTime: OLD, logs: [] }];
  S.orders = [{ _id: 'o1', code: 'CK-1', date: '2026-09-18', status: 'done', salesOpenid: 'o-s', orgUnit: '电商分公司', items: [], salesFix: { status: 'pending', atMs: OLD.getTime() }, logs: [] }];
  S.pendingReassign = [{ _id: 'r1', status: 'open', atMs: OLD.getTime(), fromName: '离职甲' }];
  S.diff_cases = [{ _id: 'dc1', code: 'CY-1', status: 'open', atMs: OLD.getTime(), events: [] }];
}

(async () => {
  console.log('\n【d453】超时类提醒：先占标记再发');

  console.log('\n① 单跑一轮（基准）');
  build();
  let r = await tick();
  const one = count();
  ok(r.ok && one.plan >= 2 && one.pause >= 2 && one.fix >= 2 && one.reassign >= 1 && one.diff >= 1, '五类都发了（' + JSON.stringify(one) + '）');
  ok(S.plans[0].odRemind === 'pending_approval' && S.plans[0].odEscalate === 'pending_approval', '计划：提醒、升级标记都落');
  ok(S.customer_stock_jobs[0].pauseAgreed.odRemind && S.customer_stock_jobs[0].pauseAgreed.odEscalate && S.customer_stock_jobs[0].pauseAgreed.at, '暂停待处理：两个标记都落，原来的 at 还在');
  ok(S.orders[0].salesFix.odRemind && S.orders[0].salesFix.odEscalate && S.orders[0].salesFix.status === 'pending', '补资料：两个标记都落，状态不动');
  ok(S.pendingReassign[0].told >= 2, '待转派：told 前移（' + S.pendingReassign[0].told + '）');
  ok(S.diff_cases[0].odTold === 2 && S.diff_cases[0].events.filter(x => x.t === '已知会领导').length === 1, '差异：odTold=2，只记一条「已知会领导」');

  console.log('\n② 两轮并发');
  build();
  const [a, b] = await Promise.all([tick(), tick()]);
  const two = count();
  ok(a.ok && b.ok, '两轮都跑完');
  Object.keys(KEYS).forEach(k => ok(two[k] === one[k], k + '：并发两轮发 ' + two[k] + ' 条，和单跑 ' + one[k] + ' 条一样'));
  ok(S.diff_cases[0].events.filter(x => x.t === '已知会领导').length === 1, '差异：并发也只记一条「已知会领导」');
  S.__sent = [];
  await tick();
  const three = count();
  ok(Object.keys(KEYS).every(k => three[k] === 0), '再跑一轮：一条不重发（' + JSON.stringify(three) + '）');

  console.log('\n③ 占位写报错：不发、不吞');
  build();
  S.__updThrowOn = { plans: '写超时（桩）', customer_stock_jobs: '写超时（桩）', orders: '写超时（桩）', pendingReassign: '写超时（桩）', diff_cases: '写超时（桩）' };
  const errs = []; const ce = console.error; console.error = function () { errs.push(Array.from(arguments).map(String).join(' ')); };
  r = await tick();
  console.error = ce;
  const z = count();
  ok(r.ok && Object.keys(KEYS).every(k => z[k] === 0), '五类一条不发（' + JSON.stringify(z) + '）');
  ok(r.data.overdue === null && r.data.reassignTold === null && r.data.diffTold === null, '三段都抛错，返回里为空（' + JSON.stringify({ od: r.data.overdue, ra: r.data.reassignTold, dv: r.data.diffTold }) + '）');
  ok(errs.some(x => /超时提醒占位没写上 \d+ 项/.test(x)) && errs.some(x => /待转派提醒占位没写上 1 条/.test(x)) && errs.some(x => /差异超时占位没写上 1 件/.test(x)), '错误进日志，带失败数');
  ok(!S.plans[0].odRemind && !S.customer_stock_jobs[0].pauseAgreed.odRemind && !S.orders[0].salesFix.odRemind && !S.pendingReassign[0].told && !S.diff_cases[0].odTold, '标记一个都没落（下一轮还会再试）');

  console.log('\n④ 写恢复后下一轮照发（反证：不是一律不发）');
  S.__updThrowOn = null; S.__sent = [];
  r = await tick();
  const back = count();
  ok(Object.keys(KEYS).every(k => back[k] === one[k]), '五类照单跑基准发出（' + JSON.stringify(back) + '）');

  // 2026-09-28 V4 存疑 3（第十二轮；Codex 云测试）：差异超时按 _id 翻页读全
  const many = n => Array.from({ length: n }, (_, i) => ({ _id: 'dc' + String(i).padStart(5, '0'), code: 'CY-' + i, status: 'open', atMs: OLD.getTime(), events: [] }));
  console.log('\n⑤ 差异 open 件 450 件：一轮全部处理（原来只读前 200 件）');
  build(); S.diff_cases = many(450);
  r = await tick();
  ok(r.ok && r.data.diffTold === 450, '返回处理 450 件（' + r.data.diffTold + '）');
  ok(S.diff_cases.every(d => d.odTold === 2), '450 件 odTold 都落了（没落的 ' + S.diff_cases.filter(d => d.odTold !== 2).length + ' 件）');
  ok(count().diff === 450, '差异提醒发了 450 条（' + count().diff + '）');

  console.log('\n⑥ 差异读报错：照实抛，不当没有');
  build(); S.__throwOn = { diff_cases: '读超时（桩）' };
  const errs2 = []; console.error = function () { errs2.push(Array.from(arguments).map(String).join(' ')); };
  r = await tick();
  console.error = ce; S.__throwOn = null;
  ok(r.ok && r.data.diffTold === null, '差异段返回为空，不是 0（' + r.data.diffTold + '）');
  ok(errs2.some(x => /差异超时没跑成/.test(x) && /读超时/.test(x)), '错误进日志');

  console.log('\n⑦ 超过页数上限：照实抛，一条不发');
  build(); S.diff_cases = many(50 * 200 + 1);
  const errs3 = []; console.error = function () { errs3.push(Array.from(arguments).map(String).join(' ')); };
  r = await tick();
  console.error = ce;
  ok(r.ok && r.data.diffTold === null && count().diff === 0, '差异段为空、一条不发（' + r.data.diffTold + ' / ' + count().diff + '）');
  ok(errs3.some(x => /差异事项超过 50 页没读全/.test(x)), '日志写明没读全');
  ok(S.diff_cases.every(d => d.odTold === undefined), '一件都没占位');

  console.log(bad ? '\n❌ d453 失败 ' + bad + ' 项' : '\n✅ d453 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
