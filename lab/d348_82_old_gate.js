// d348 · 2026-09-27 代码：第 82 条②旧前端白名单（审核 5ev，规格-82）
// 开关关 / 开 × 旧前端（_fv 显式缺省、不带编号）：没入口的一律「请更新」；写钱写库存的窗口期停「系统维护中」；现场事实、入库登记、OLD_OK 照办；新前端不受影响；settle 四个写动作同理
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const settle = load('cloudfunctions/settle/index.js');
let bad = 0, good = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (c) good++; else bad++; };
const OLD = ev => Object.assign({ _fv: undefined, reqId: undefined }, ev);
const UP = '请更新小程序后再试', MAINT = '系统维护中，稍后再试';
const msgOf = r => r ? (r.ok ? 'ok' : r.msg) : 'undefined';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
function seed(gate) {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('boss', 'boss', { orgUnit: '公司领导' }), U('k', 'keeper'), U('s', 'sales', { orgUnit: '公司领导' }), U('p', 'purchase'), U('np', 'keeper', { status: 'pending' })];
  S.orders = [{ _id: 'IN1', code: 'RK-1', mode: 'in', date: '2026-09-24', voided: false, verified: false, truck: '晋A00001', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 10, pieces: 5 }], totalWeight: 10, photos: [], logs: [] }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = []; S.reqResults = []; S.customer_stock_jobs = []; S.inbound_holds = [];
  S.prices = [{ _id: 'PR', date: '2026-09-24', spread: 100, items: [{ diameter: 16, category: '螺纹钢', mill: 3300 }] }];
  S.switches = [{ _id: 'newGate', open: gate === 'on' }];
}
const call = (who, ev) => { as(who); return api.main(ev); };
const ORD = n => S.orders.length === n;

(async () => {
  console.log('\n【d348】第 82 条② 旧前端白名单');
  const SRC = require('fs').readFileSync(path.join(__dirname, '../cloudfunctions/api/index.js'), 'utf8');
  const list = name => (((new RegExp('\\nconst ' + name + ' = \\[([^\\]]*)\\]').exec(SRC) || [])[1] || '').match(/'(\w+)'/g) || []).map(x => x.slice(1, -1));
  const NO = list('OLD_NO_ENTRY');
  const T2 = ['submitCustStock', 'reviewCustStock', 'applyCustChange', 'requestCustChange', 'requestCustCancel', 'requestCustPause', 'fixBatchUnknown', 'resolveDiff', 'reviewDiff', 'repairCustLedger', 'handoverUser', 'endRetake', 'acceptGap', 'forceRetire', 'retryReassign', 'cannotFixSales', 'fixJH003', 'reassignOne'];
  // 2026-10-04 C21：reviewDiff 动作整个删了（调用回「未知操作」），在不在 OLD_NO_ENTRY 都不影响，不再要求
  const GONE = ['reviewDiff'];
  ok(T2.every(a => GONE.indexOf(a) >= 0 || NO.indexOf(a) >= 0), '82-G0 规格表二那 18 个（C21 删掉的 reviewDiff 除外）都在 OLD_NO_ENTRY（' + NO.length + ' 个）');

  console.log('\n① 没入口的：不看开关一律「请更新」，不留编号占位');
  for (const g of ['off', 'on']) {
    seed(g);
    const rs = [];
    for (const a of T2) rs.push([a, await call('o-a', OLD({ action: a, id: 'X' }))]);
    // 2026-10-04 C21：reviewDiff 已删——旧前端调也回「未知操作」（拒、不留编号），其余 17 个照旧「请更新」
    const badOnes = rs.filter(x => !(x[1] && !x[1].ok && (GONE.indexOf(x[0]) >= 0 ? /^未知操作/.test(x[1].msg) : x[1].msg === UP))).map(x => x[0] + ':' + msgOf(x[1]));
    ok(!badOnes.length && S.reqResults.length === 0, '82-G1' + (g === 'off' ? 'a 开关关' : 'b 开关开') + '：表二 18 个旧前端全拒（17 个「请更新」、已删的 reviewDiff「未知操作」），reqResults 0 条（' + (badOnes.join('、') || '全对') + '）');
  }

  console.log('\n② 写钱写库存、不是现场事实、不在白名单：开关关窗口期停，开着请更新');
  const STOP = [['o-a', { action: 'addFundBatch', amount: 100000, date: '2026-09-24' }], ['o-a', { action: 'setFundLimit', limit: 1 }], ['o-k', { action: 'saveMillStock', rows: [] }],
    ['o-s', { action: 'addOrder', order: { mode: 'out', date: '2026-09-24', party: '甲', truck: '晋A2', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 12, pieces: 6, salePrice: 3000 }] } }],
    ['o-s', { action: 'settleSale', id: 'IN1' }], ['o-k', { action: 'issuePickup', id: 'P1' }], ['o-a', { action: 'applyRetake', id: 'IN1', truck: 'x', reason: 'yy' }], ['o-boss', { action: 'waiveWb', id: 'IN1', why: 'yy' }]];
  for (const g of ['off', 'on']) {
    seed(g);
    const rs = [];
    for (const [w, ev] of STOP) rs.push([ev.action, await call(w, OLD(ev))]);
    const want = g === 'off' ? MAINT : UP;
    const badOnes = rs.filter(x => !(x[1] && !x[1].ok && x[1].msg === want)).map(x => x[0] + ':' + msgOf(x[1]));
    ok(!badOnes.length && ORD(1), '82-G2' + (g === 'off' ? 'a 开关关：回「' + MAINT + '」' : 'b 开关开：回「' + UP + '」') + '，库不动（' + (badOnes.join('、') || '全对') + '）');
  }

  console.log('\n③ 开关关照办的');
  seed('off');
  const rv = await call('o-k', OLD({ action: 'verifyOrder', id: 'IN1', photo: 'cloud://verify/in1.jpg' }));
  ok(rv.ok && S.orders[0].verified === true, '82-G3 现场事实（核实到货）照办（' + msgOf(rv) + '）');
  const ri = await call('o-k', OLD({ action: 'addOrder', order: { mode: 'in', stockOwner: '', date: '2026-09-24', party: '建龙', truck: '晋A00009', photos: ['cloud://in/p1.jpg'], items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 30, pieces: 15 }] } }));
  ok(ri.ok && ORD(2), '82-G4 入库登记照办（' + msgOf(ri) + '）');
  const ru = await call('o-a', OLD({ action: 'reviewUser', id: 'u-np', pass: true }));
  ok(ru.ok && S.users.find(u => u._id === 'u-np').status === 'active', '82-G5 白名单里的（审批注册）照办（' + msgOf(ru) + '）');

  console.log('\n④ 新前端不受影响');
  seed('off');
  const rn = await call('o-s', { action: 'addOrder', order: { mode: 'out', date: '2026-09-24', party: '甲', truck: '晋A2', items: [{ spec: 'Φ16×9000', cat: '螺纹钢', weight: 12, pieces: 6, salePrice: 3000 }] } });
  ok(rn.ok && ORD(2), '82-G6 新前端（带 _fv 2、编号）开关关着登记出库照办（' + msgOf(rn) + '）');

  console.log('\n⑤ settle 四个写动作');
  for (const g of ['off', 'on']) {
    seed(g);
    const rs = [];
    for (const a of ['shipImport', 'apply', 'invoiceApply', 'invoiceUnapply']) { as('o-p'); rs.push([a, await settle.main(OLD({ action: a, fileID: 'cloud://x/a.xlsx' }))]); }
    const want = g === 'off' ? MAINT : UP;
    const badOnes = rs.filter(x => !(x[1] && !x[1].ok && x[1].msg === want)).map(x => x[0] + ':' + msgOf(x[1]));
    ok(!badOnes.length, '82-G7' + (g === 'off' ? 'a 开关关旧前端回「' + MAINT + '」' : 'b 开关开旧前端回「' + UP + '」') + '（' + (badOnes.join('、') || '全对') + '）');
  }
  seed('off');
  as('o-p'); const rsn = await settle.main({ action: 'apply', fileID: 'cloud://x/a.xlsx', _fv: 2 });
  ok(!(rsn && (rsn.msg === MAINT || rsn.msg === UP)), '82-G8 settle 新前端（带 _fv 2）不被这道闸拦（' + msgOf(rsn) + '）');

  console.log('\n' + (bad ? '❌ d348 有 ' + bad + ' 处不对（' + good + ' 过）' : '✅ d348 全部通过（' + good + ' 条）'));
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
