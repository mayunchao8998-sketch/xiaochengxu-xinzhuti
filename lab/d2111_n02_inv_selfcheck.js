// d2111 · 2026-10-16 N02 库存每日自检：自营寄存分池、期初＋入－出对期末、差异单号、差异卡只进运维任务中心）
//   反证：D2111_REVERT=1 把任务中心的「只运维」闸撤掉，非运维岗立刻看到超期卡，m5 必须红
const fs = require('fs');
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
if (process.env.D2111_REVERT === '1') {
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !/cloudfunctions\/api\/index\.js$/.test(String(f))) return t;
    const a = "if (me.role === 'admin') sources.push({ name: 'inv_selfcheck'";
    if (t.indexOf(a) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
    return t.replace(a, "if (true) sources.push({ name: 'inv_selfcheck'");
  };
}
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const IC = require('../cloudfunctions/api/invcheck.js');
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


const BJ = 8 * H;
const dayOf = ms => new Date(ms + BJ).toISOString().slice(0, 10);
const NOW = Date.parse('2026-10-16T03:10:00+08:00');   // 北京 10-16 03:10：核的是 10-15
const D = '2026-10-15', D1 = '2026-10-14', D2 = '2026-10-13';
const ord = (code, mode, date, w, extra) => Object.assign({ _id: code, code: code, mode: mode, date: date, voided: false, items: [{ spec: 'Φ16×9000', weight: w, pieces: 1 }], totalWeight: w, createTime: new Date(NOW - 30 * H) }, extra || {});
function seedOrders(late) {
  S.orders = [
    ord('FAKE_RK-1013', 'in', D2, 100), ord('FAKE_CK-1014', 'out', D1, 20),
    ord('FAKE_RK-1015', 'in', D, 10), ord('FAKE_CK-1015', 'out', D, 5),
    ord('FAKE_DEP-RK', 'in', D2, 50, { stockOwner: '集采分公司' }), ord('FAKE_DEP-CK', 'out', D, 20, { stockOwner: '集采分公司', wbConfirmed: true }),
    ord('FAKE_VOID', 'in', D, 999, { voided: true })
  ];
  if (late) S.orders.push(ord('FAKE_RK-LATE', 'in', D1, 3, { createTime: new Date(NOW - 5 * H) }));   // 上次自检之后才补录进 10-14 的入库
}

(async () => {
  console.log('\n【d2111】N02 库存自检差异');
  // n1 对得上：无上次记录，期初按前一日截止重算；自营、寄存各自一池
  seed(); seedOrders(false); S.inv_selfcheck = [];
  as(''); const t1 = await api.main({ Type: 'Timer', now: NOW });
  const r1 = (S.inv_selfcheck || []).find(x => x._id === D);
  ok(t1 && t1.ok && r1, 'n1a 北京 3 点的小时触发写了 ' + D + ' 的自检记录');
  const p1 = r1 && r1.pools;
  ok(p1 && p1.self.open === 80 && p1.self.inW === 10 && p1.self.outW === 5 && p1.self.close === 85 && p1.self.should === 85 && p1.self.diff === 0, 'n1b 自营：期初 80＋入 10－出 5＝应为 85＝期末，作废单不算：' + JSON.stringify(p1 && p1.self));
  ok(p1 && p1.consign1.open === 50 && p1.consign1.outW === 20 && p1.consign1.close === 30 && p1.consign1.diff === 0, 'n1c 寄存池单独核，不混进自营：' + JSON.stringify(p1 && p1.consign1));
  ok(r1 && r1.status === 'ok' && r1.refs.length === 0, 'n1d 对得上＝状态 ok、没有差异单');
  ok((S.ops_job_runs || []).some(x => x._id === 'invSelfCheck' && x.lastOkAt > 0), 'n1e 同时记了 invSelfCheck 运行记录（运维健康页读它）');
  const ad1 = await q('admin', 'qTaskIndex', { limit: 50 });
  ok(ad1.ok && !rowsOf(ad1).some(x => x.taskType === 'inv_selfcheck'), 'n1f 对得上不出卡');

  // n2 差异：有上次记录，上次之后补录进更早日期的单，进了期末却不在入出里
  seed(); seedOrders(true);
  S.inv_selfcheck = [{ _id: D1, day: D1, status: 'ok', createdAt: NOW - 24 * H, pools: { self: { close: 80 }, consign1: { close: 50 } } }];
  as(''); await api.main({ Type: 'Timer', now: NOW });
  const r2 = S.inv_selfcheck.find(x => x._id === D);
  ok(r2 && r2.status === 'diff' && r2.pools.self.close === 88 && r2.pools.self.should === 85 && r2.pools.self.diff === 3 && r2.pools.self.bad === true, 'n2a 自营差 +3.00（期末 88、应为 85）：' + JSON.stringify(r2 && r2.pools.self));
  ok(r2 && r2.pools.consign1.diff === 0 && !r2.pools.consign1.bad, 'n2b 寄存池照样对得上');
  ok(r2 && r2.refs.length === 1 && r2.refs[0].code === 'FAKE_RK-LATE' && r2.refs[0].tons === 3 && r2.refs[0].pool === 'self', 'n2c 差异单号只带出补录的那张（只列有差的池）：' + JSON.stringify(r2 && r2.refs.map(x => x.code + ':' + x.tons)));
  const before = JSON.stringify(S.orders);
  as(''); await api.main({ Type: 'Timer', now: NOW + 3600e3 });
  ok(JSON.stringify(S.orders) === before, 'n2d 自检只读订单，一张都没改');
  ok(S.inv_selfcheck.filter(x => x._id === D).length === 1 && S.inv_selfcheck.find(x => x._id === D).createdAt === NOW, 'n2e 同一天不重跑（再过一小时记录不变）');

  // n3 时间：北京 2 点前不跑
  seed(); seedOrders(false); S.inv_selfcheck = [];
  as(''); await api.main({ Type: 'Timer', now: Date.parse('2026-10-16T01:10:00+08:00') });
  ok(!(S.inv_selfcheck || []).length, 'n3 北京 1 点不跑（要等 2 点以后）');

  // n4 任务中心：差异卡只给运维
  seed(); seedOrders(true);
  S.inv_selfcheck = [{ _id: D1, day: D1, status: 'ok', createdAt: NOW - 24 * H, pools: { self: { close: 80 }, consign1: { close: 50 } } }];
  as(''); await api.main({ Type: 'Timer', now: NOW });
  const realNow = Date.now;
  Date.now = () => NOW + 60e3;
  try {
    const ad = await q('admin', 'qTaskIndex', { limit: 50 });
    const cr = rowsOf(ad).filter(x => x.taskType === 'inv_selfcheck');
    ok(ad.ok && cr.length === 1 && cr[0].objectId === D && cr[0].parent === '/pages/opsfix/invcheck?day=' + D, 'n4a 运维任务中心一张差异卡，落点差异页：' + cr.map(x => x.parent));
    const c = cr[0] || {};
    ok(/^差\|\+3\.00 吨;差异单\|1$/.test(c.spec) && /^FAKE_RK-LATE$/.test(c.party) && /自营池差异/.test(c.title) && c.status === 'red' && c.ownerRole === 'admin', 'n4b 卡面：' + c.title + ' ／ ' + c.spec + ' ／ ' + c.party);
    ok(ad.data.groups.mine.rows.some(x => x.taskType === 'inv_selfcheck'), 'n4c 在「该我办」');
    let leak = 0;
    for (const r of ['boss', 'keeper', 'sales', 'purchase', 'guest']) { const x = await q(r, 'qTaskIndex', { limit: 50 }); if (x.ok && rowsOf(x).some(y => y.taskType === 'inv_selfcheck')) leak++; }
    ok(leak === 0, 'n4d 其他五个岗位的任务中心没有差异卡（泄漏 ' + leak + ' 个岗）');
    // n5 差异页接口
    const d = await q('admin', 'qInvCheck', { day: D });
    ok(d.ok && d.data.pools.length === 3 && d.data.pools[0].key === 'self' && d.data.pools[0].bad === true && d.data.refs.length >= 1 && d.data.at === '10-16 03:10', 'n5a qInvCheck 回三池（自营、集采、本部各一池）和差异单：' + JSON.stringify(d.data && d.data.pools.map(p => p.name + p.diff)));
    ok(!JSON.stringify(d.data).match(/price|party|customer/), 'n5b 差异页数据里没有客户、价格');
    for (const r of ['boss', 'keeper', 'sales', 'purchase', 'guest']) ok(!(await q(r, 'qInvCheck', { day: D })).ok, 'n5c ' + r + ' 调 qInvCheck 被拒');
    ok(!(await q('admin', 'qInvCheck', { day: '不是日期' })).ok && !(await q('admin', 'qInvCheck', { day: '2020-01-01' })).ok, 'n5d 日期不对、没有记录都回失败');
  } finally { Date.now = realNow; }
  // n6 三天前的差异不再出卡
  Date.now = () => NOW + 5 * 24 * H;
  try { const old = await q('admin', 'qTaskIndex', { limit: 50 }); ok(old.ok && !rowsOf(old).some(x => x.taskType === 'inv_selfcheck'), 'n6 差异记录过了三天不再出卡'); } finally { Date.now = realNow; }

  // n7 接线
  const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const app = JSON.parse(rd('miniprogram/app.json')), sub = app.subpackages.find(s => s.root === 'pages/opsfix');
  ok(sub.pages.indexOf('invcheck') >= 0 && fs.existsSync(path.join(__dirname, '../miniprogram/pages/opsfix/invcheck.wxml')) && /'\/pages\/opsfix\/invcheck'/.test(rd('miniprogram/utils/route.js')), 'n7a 差异页登记在分包、中央路由放行');
  const wx = rd('miniprogram/pages/opsfix/invcheck.wxml'), ws = rd('miniprogram/pages/opsfix/invcheck.wxss');
  ok(/class="grid g4"/.test(wx) && !/·/.test(wx) && /\.lite /.test(ws), 'n7b 页面用数格不用「·」串，带 lite 降级');
  ok(!/pages\/stock|pages\/custstock|pages\/unitstock/.test(rd('cloudfunctions/api/invcheck.js')), 'n7c 自检模块不碰库存页');
  console.log(bad ? '\n有失败 ' + bad : '\n全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
