// d2112 · 2026-10-16 N03 使用记录周表：只记做成的写动作（动作名、次数、步数、秒数），读、登录类、客户、闻喜库不记动作；客户与闻喜库只数打开次数；qUsageWeek 只运维；返回里没有单据内容
//   反证：D2112_REVERT=1 把「读动作不记」的判断撤掉，q 开头的读动作也进了周表，n2 必须红
const fs = require('fs');
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
if (process.env.D2112_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/api\/usage\.js$/.test(String(f))) return t;
    const a = "if (/^(q[A-Z]|my[A-Z]|list[A-Z])/.test(action)) return;";
    if (t.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.replace(a, '');
  };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const UG = require('../cloudfunctions/api/usage.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const roles = ['admin', 'boss', 'keeper', 'sales', 'purchase', 'guest', 'wenxi'];
function seed() {
  UG.resetMemory();
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  S.users = roles.map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, role, status: 'active', phoneVerified: true,
    orgUnit: role === 'boss' ? '公司领导' : '物资贸易总部', company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '' }));
}
const q = (role, action, extra) => { as('FAKE_' + role); return api.main(Object.assign({ action: action }, extra || {})); };
const NOW = Date.now();
const W = UG.weekOf(NOW);

(async () => {
  console.log('\n【d2112】N03 使用记录周表');
  // n1 做成的写动作记一笔：动作名、次数，步数秒数是估计值
  seed();
  const a1 = await q('admin', 'setFundLimit', { fundLimit: 5000 });
  const a2 = await q('admin', 'sweepNow');
  const a3 = await q('admin', 'sweepNow');
  const rows = S.usage_week || [];
  const r = rows.find(x => x._id === W + '_admin_sweepNow'), r0 = rows.find(x => x._id === W + '_admin_setFundLimit');
  ok(a1.ok && a2.ok && a3.ok && r && r.n === 2 && r.role === 'admin' && r.action === 'sweepNow' && r.week === W && r0 && r0.n === 1, 'n1a 办成两次＝次数 2、另一个动作单独一条，键＝周一日期_岗位_动作：' + JSON.stringify(rows));
  ok(r && r.steps === 5 && r.secs >= 0, 'n1b 同一段操作里步数累加（第 2、3 步合计 2＋3＝5）：' + JSON.stringify(r));
  const bad1 = await q('admin', 'setFundLimit', { fundLimit: 0 });
  ok(!bad1.ok && (S.usage_week.find(x => x._id === W + '_admin_setFundLimit') || {}).n === 1, 'n1c 没办成的不计');
  ok(rows.every(x => Object.keys(x).every(k => ['_id', 'week', 'role', 'action', 'n', 'steps', 'secs'].indexOf(k) >= 0)), 'n1d 记录里只有周、岗位、动作名、次数、步数、秒数，没有单据内容');

  // n2 读、登录类不记
  seed();
  await q('admin', 'me'); await q('admin', 'qUsageWeek'); await q('boss', 'qTaskIndex', { limit: 5 }); await q('admin', 'qOpsHealth');
  ok((S.usage_week || []).length === 0, 'n2 me、读动作（q 开头）不进周表：' + JSON.stringify(S.usage_week));

  // n3 活跃人数：打开或做事都算本周活跃，一人一周只算一次
  seed();
  await q('admin', 'me'); await q('admin', 'me'); await q('boss', 'setFundLimit', { fundLimit: 5000 });
  const act = (S.usage_active || []).map(x => x._id).sort();
  ok(act.length === 2 && act.indexOf(W + '_FAKE_USER_admin') >= 0 && act.indexOf(W + '_FAKE_USER_boss') >= 0, 'n3 运维、领导各一条活跃，重复打开不重复记：' + JSON.stringify(act));

  // n4 客户、闻喜库只数打开次数，不记动作
  seed();
  await q('guest', 'me'); await q('guest', 'me'); await q('wenxi', 'me');
  await q('guest', 'setFundLimit', { fundLimit: 5000 }); await q('wenxi', 'setFundLimit', { fundLimit: 5000 });
  const g = (S.usage_week || []).find(x => x._id === W + '_guest_open'), w = (S.usage_week || []).find(x => x._id === W + '_wenxi_open');
  ok(g && g.n === 2 && w && w.n === 1, 'n4a 客户打开 2 次、闻喜库打开 1 次：' + JSON.stringify(S.usage_week));
  ok((S.usage_week || []).every(x => x.action === 'open') && !(S.usage_active || []).some(x => /guest|wenxi/.test(x._id)), 'n4b 客户、闻喜库没有动作记录、不进活跃表');

  seed(); S.users.find(u => u.role === 'boss').loggedOut = true;
  await q('boss', 'me');
  ok(!(S.usage_active || []).length, 'n4c 已退出的账号打开不算活跃');

  // n5 qUsageWeek 只运维
  seed();
  const leaks = [];
  for (const role of roles) { const r5 = await q(role, 'qUsageWeek'); if (role !== 'admin' && r5.ok) leaks.push(role); }
  ok(leaks.length === 0, 'n5a 只运维能读，其余岗位全被拒' + (leaks.length ? '，泄露：' + leaks.join(',') : ''));
  const okr = await q('admin', 'qUsageWeek', { range: 'cur' });
  ok(okr.ok && okr.data.roster.length === 5 && okr.data.labels[0] === '本周', 'n5b 运维读到五个岗位的活跃表、标签本周');

  // n6 周表汇总：高频动作按次数排、步数秒数取均值；活跃按人去重；上周归上周
  seed();
  const P = UG.weekOf(NOW - 7 * 86400e3);
  S.usage_week = [
    { _id: W + '_sales_submitPlan', week: W, role: 'sales', action: 'submitPlan', n: 10, steps: 40, secs: 600 },
    { _id: W + '_keeper_addOrder', week: W, role: 'keeper', action: 'addOrder', n: 4, steps: 8, secs: 100 },
    { _id: P + '_sales_submitPlan', week: P, role: 'sales', action: 'submitPlan', n: 99, steps: 99, secs: 99 },
    { _id: W + '_guest_open', week: W, role: 'guest', action: 'open', n: 7, steps: 0, secs: 0 },
    { _id: P + '_wenxi_open', week: P, role: 'wenxi', action: 'open', n: 3, steps: 0, secs: 0 }
  ];
  S.usage_active = [{ _id: W + '_u1', week: W, role: 'sales', uid: 'u1' }, { _id: W + '_u2', week: W, role: 'sales', uid: 'u2' }, { _id: P + '_u1', week: P, role: 'sales', uid: 'u1' }];
  const t = (await q('admin', 'qUsageWeek', { range: 'cur' })).data;
  ok(t.top[0].action === 'submitPlan' && t.top[0].n === 10 && t.top[0].steps === 4 && t.top[0].secs === 60 && t.top[0].label === '提计划', 'n6a 高频动作：10 次、均 4 步、均 60 秒（上周的 99 不混进来）：' + JSON.stringify(t.top[0]));
  const sr = t.roster.find(x => x.role === 'sales');
  ok(sr.cur === 2 && sr.prev === 1, 'n6b 业务经理本周活跃 2、上周 1');
  ok(t.opens.guest.cur === 7 && t.opens.wenxi.cur === 0 && t.opens.wenxi.prev === 3, 'n6c 打开次数：客户本周 7，闻喜库上周 3');
  const l = (await q('admin', 'qUsageWeek', { range: 'last' })).data;
  ok(l.top[0].n === 99 && l.labels[0] === '上周', 'n6d 选上周看到上周的数');

  // n7 AI 建议采纳：决定类任务，给出＝建出，采纳＝决定批准；被顶掉的不算
  seed();
  const iso = NOW => new Date(NOW).toISOString();
  S.ai_trade_tasks = [
    { _id: 'k1', taskKind: 'decide', role: 'boss', state: 'decided', result: { decision: 'approve' }, createdAt: iso(NOW) },
    { _id: 'k2', taskKind: 'decide', role: 'boss', state: 'decided', result: { decision: 'reject' }, createdAt: iso(NOW) },
    { _id: 'k3', taskKind: 'decide', role: 'boss', state: 'pending', result: null, createdAt: iso(NOW) },
    { _id: 'k4', taskKind: 'decide', role: 'boss', state: 'superseded', result: null, createdAt: iso(NOW) },
    { _id: 'k5', taskKind: 'verify', role: 'sales', state: 'decided', result: { decision: 'approve' }, createdAt: iso(NOW) }
  ];
  const ai = (await q('admin', 'qUsageWeek', { range: 'cur' })).data.ai;
  ok(ai.given === 3 && ai.adopted === 1 && ai.rejected === 2 && ai.byRole.length === 1 && ai.byRole[0].rate === 33, 'n7 给出 3、采纳 1、未采纳 2、采纳率 33%，只数决定类、不数被顶掉的：' + JSON.stringify(ai));

  // n8 返回里没有个人信息
  const body = JSON.stringify((await q('admin', 'qUsageWeek', { range: '4w' })).data);
  ok(!/FAKE_|openid|phone|_id/.test(body.replace(/"role"/g, '')), 'n8 返回里没有用户编号、openid、手机号');

  console.log(bad ? '\n❌ d2112 有 ' + bad + ' 项红' : '\n✅ d2112 全绿');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
