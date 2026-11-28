// d2110 · 2026-10-16 N01 运维健康页：定时任务运行记录、超期判定、qOpsHealth（只运维）、超期进运维任务中心（其他岗没有）
//   反证：D2110_REVERT=1 把任务中心的「只运维」闸撤掉，非运维岗立刻看到超期卡，m5 必须红
const fs = require('fs');
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
if (process.env.D2110_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/api\/index\.js$/.test(String(f))) return t;
    const a = "if (me.role === 'admin') sources.push({ name: 'ops_job_runs'";
    if (t.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.replace(a, "if (true) sources.push({ name: 'ops_job_runs'");
  };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const OB = require('../cloudfunctions/api/opsboard.js');
const TI = require('../cloudfunctions/api/taskindex.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const H = 3600e3;
const roles = ['admin', 'boss', 'keeper', 'sales', 'purchase', 'guest'];
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.__throwOn = null; S.__throwNth = null; S.__missing = [];
  S.users = roles.map(role => ({ _id: 'FAKE_USER_' + role, _openid: 'FAKE_' + role, role, status: 'active', phoneVerified: true,
    orgUnit: role === 'boss' ? '公司领导' : '物资贸易总部', company: role === 'guest' ? 'FAKE_COMPANY' : '山西建投物资贸易有限公司', companyKey: role === 'guest' ? 'FAKE_COMPANY' : '' }));
  ['orders', 'plans', 'requests', 'reqResults', 'reqVerify', 'customer_stock_jobs', 'cust_stock_applies', 'unit_stock_jobs', 'unit_stock_fixes', 'unit_stock_diffs', 'diff_cases', 'inbound_holds', 'pendingReassign', 'counters', 'oplogs', 'exports', 'ai_trade_outbox', 'weekly_report_snap', 'ops_job_runs'].forEach(c => { S[c] = []; });
}
const q = (role, action, extra) => { as('FAKE_' + role); return api.main(Object.assign({ action: action }, extra || {})); };
const rowsOf = r => Object.values(r.data.groups).flatMap(g => g.rows || []);

(async () => {
  console.log('\n【d2110】N01 运维健康');
  // m1 超期判定：周期＋宽限之内正常；超过才超期；从没记过＝待首次、不报超期
  const job = OB.JOBS.find(j => j.key === 'invSelfCheck'), now = Date.now();
  ok(OB.overdueOf(job, now - 29 * H, now).state === 'ok', 'm1a 29 小时前成功（周期 24＋宽限 6）正常');
  const o2 = OB.overdueOf(job, now - 55 * H, now);
  ok(o2.state === 'over' && OB.overText(o2.overMs) === '1 天', 'm1b 55 小时前成功＝超期，已超 ' + OB.overText(o2.overMs));
  ok(OB.overdueOf(job, 0, now).state === 'new', 'm1c 从没记过＝待首次，不报超期');
  const hj = OB.JOBS.find(j => j.key === 'hourlySweep'), o3 = OB.overdueOf(hj, now - 3 * H, now);
  ok(o3.state === 'over' && OB.overText(o3.overMs) === '2 小时', 'm1d 每小时任务 3 小时前成功＝已超 ' + OB.overText(o3.overMs));

  // m2 运行记录：成功刷新，失败只记错误、保留上次成功
  seed();
  const dbh = { collection: n => ({ doc: id => ({ get: async () => { const d = (S[n] || []).find(x => x._id === id); if (!d) throw new Error('absent'); return { data: d }; }, set: async o => { const a = S[n] = S[n] || []; const i = a.findIndex(x => x._id === id); const v = Object.assign({ _id: id }, o.data); if (i >= 0) a[i] = v; else a.push(v); } }) }) };
  await OB.recordRun(dbh, 'hourlySweep', true, '', 1000);
  await OB.recordRun(dbh, 'hourlySweep', false, '坏了', 2000);
  const rec = S.ops_job_runs.find(x => x._id === 'hourlySweep');
  ok(rec && rec.lastOkAt === 1000 && rec.lastRunAt === 2000 && rec.lastErr === '坏了' && rec.runs === 2, 'm2 失败不冲掉上次成功时间：' + JSON.stringify(rec));
  ok(!(await OB.recordRun(dbh, '不存在的任务', true, '', 1)), 'm2b 不认识的任务 key 不写');

  // m3 小时定时器跑完会记一笔
  seed();
  as(''); const sw = await api.main({ Type: 'Timer', now: Date.now() });
  const hr = S.ops_job_runs.find(x => x._id === 'hourlySweep');
  ok(sw && sw.ok && hr && hr.lastOkAt > 0, 'm3 小时清扫跑完写了 hourlySweep 运行记录');

  // m4 qOpsHealth：只运维；四格＋任务清单
  seed();
  S.exports = [{ _id: 'mailsent-2026-10-15', type: 'mailMark', status: 'sent', bizDate: '2026-10-15', sentAt: now - 2 * H }];
  S.weekly_report_snap = [{ _id: 'w1', snapshotStatus: 'sealed', period: { current: ['2026-10-05', '2026-10-11'] } }];
  S.reqResults = [{ _id: 'r1', code: 'error' }, { _id: 'r2', code: 'error' }, { _id: 'r3', code: 'ok' }];
  S.ai_trade_outbox = [{ _id: 'o1', state: 'failed' }, { _id: 'o2', state: 'unknown' }, { _id: 'o3', state: 'failed' }, { _id: 'o4', state: 'sent' }];
  S.ops_job_runs = [{ _id: 'hourlySweep', key: 'hourlySweep', lastOkAt: now - 30 * 60e3 }, { _id: 'invSelfCheck', key: 'invSelfCheck', lastOkAt: now - 3 * 24 * H }];
  const h = await q('admin', 'qOpsHealth');
  ok(h.ok && h.data.cells.daily === '10-15' && h.data.cells.weekly === '10-11' && h.data.cells.unknown === 2 && h.data.cells.failed === 3, 'm4a 四格：' + JSON.stringify(h.data && h.data.cells));
  const jb = k => ((h.data || {}).jobs || []).find(j => j.key === k) || {};
  ok(jb('invSelfCheck').state === 'over' && jb('hourlySweep').state === 'ok' && jb('weeklySeal').state === 'new' && jb('dailyMail').state === 'ok', 'm4b 任务状态：自检超期、小时清扫正常、周报封存待首次、邮件正常');
  const noKeys = Object.keys(h.data.jobs[0]).sort().join();
  ok(noKeys === 'key,last,name,over,period,state', 'm4c 任务行只有名称、周期、时间、状态，没有别的：' + noKeys);
  for (const r of ['boss', 'keeper', 'sales', 'purchase', 'guest']) ok(!(await q(r, 'qOpsHealth')).ok, 'm4d ' + r + ' 调 qOpsHealth 被拒');

  // m5 任务中心：只有运维有超期卡；正常的、待首次的不出卡
  const adm = await q('admin', 'qTaskIndex', { limit: 50 });
  const ar = rowsOf(adm).filter(x => x.taskType === 'ops_overdue');
  ok(adm.ok && ar.length === 1 && ar[0].objectId === 'invSelfCheck', 'm5a 运维任务中心只一张超期卡（自检）：' + ar.map(x => x.objectId));
  const c = ar[0] || {};
  ok(adm.data.groups.mine.rows.some(x => x.objectId === 'invSelfCheck') && c.parent === '/pages/opsfix/health' && c.ownerRole === 'admin', 'm5b 在「该我办」，落点是运维健康页');
  ok(/^最近成功\|\d\d-\d\d \d\d:\d\d;已超\|3 天 ?;?/.test(c.spec) || /已超\|2 天|已超\|3 天/.test(c.spec), 'm5c 数格：' + c.spec);
  ok(c.status === 'red', 'm5d 超 1 天以上染红：' + c.status);
  let leak = 0;
  for (const r of ['boss', 'keeper', 'sales', 'purchase', 'guest']) { const x = await q(r, 'qTaskIndex', { limit: 50 }); if (x.ok && rowsOf(x).some(y => y.taskType === 'ops_overdue')) leak++; }
  ok(leak === 0, 'm5e 其他五个岗位的任务中心没有运维超期卡（泄漏 ' + leak + ' 个岗）');

  // m6 卡面不加字段、字段表不动
  ok(TI.FIELDS.length === 18 && Object.keys(c).sort().join() === TI.FIELDS.slice().sort().join(), 'm6 任务字段表仍是 18 个，卡片没有多出字段');

  // m7 周报封存分支写记录；前端接线
  const src = fs.readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  ok(/recordRun\(db, 'weeklySeal'/.test(src) && /recordRun\(db, 'hourlySweep'/.test(src), 'm7a 周报封存与小时清扫都登记运行记录');
  const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const app = JSON.parse(rd('miniprogram/app.json')), sub = app.subpackages.find(s => s.root === 'pages/opsfix');
  ok(sub && sub.pages.indexOf('health') >= 0 && fs.existsSync(path.join(__dirname, '../miniprogram/pages/opsfix/health.wxml')), 'm7b 运维健康页登记在 opsfix 分包');
  ok(/wx:for="\{\{opsRows\}\}"[^>]*data-p="\{\{item\.p\}\}"/.test(rd('miniprogram/pages/mine/index.wxml')) && /opsRows:\s*\[[^\]]*p: 'health'/.test(rd('miniprogram/pages/mine/index.js')) && /<block wx:if="\{\{isAdmin\}\}">\s*<view class="ssec">修数据/.test(rd('miniprogram/pages/mine/index.wxml')), 'm7c 入口在运维修数据区，只 isAdmin');
  ok(/'\/pages\/opsfix\/health'/.test(rd('miniprogram/utils/route.js')), 'm7d 中央路由放行运维健康页');
  const wx = rd('miniprogram/pages/opsfix/health.wxml'), ws = rd('miniprogram/pages/opsfix/health.wxss');
  ok(/class="grid"/.test(wx) && !/·/.test(wx) && /\.lite /.test(ws), 'm7e 页面用数格不用「·」串，带 lite 降级');
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
