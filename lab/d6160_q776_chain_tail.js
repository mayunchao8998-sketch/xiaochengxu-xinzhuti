// -*- coding: utf-8 -*-
// d6160 · 问776：计划详情七节点后三步（库房出库单／库管确认／销售结算）能亮；at 取法补到 7 节点
// 口径：订单侧事实定走到哪（传齐／wbConfirmTime／saleSettleDate），多车全到才亮，撤销结算回退，completed 落 7；
// 时间取最近一次（锁价路径「锁货锁价批准」、批后核库存退回再批准）；客户只多状态数 tailProg，不开 logs、不加人名。
// 每条都带红绿反证：脚本把 pages/detail/index.js、cloudfunctions/api/index.js 里对应改动还原后重跑本脚本的断言，必须变红。
const path = require('path'), fs = require('fs'), cp = require('child_process');
if (process.argv[2] !== '--inner') {
  const run = (env, tag) => { const r = cp.spawnSync('node', [__filename, '--inner'], { env: Object.assign({}, process.env, env), encoding: 'utf8' }); return r; };
  const green = run({}, '绿');
  process.stdout.write(green.stdout);
  let bad = green.status === 0 ? 0 : 1;
  const ROOT = path.join(__dirname, '..');
  const files = ['miniprogram/pages/detail/index.js', 'cloudfunctions/api/index.js'];
  const bak = {}; files.forEach(f => { bak[f] = fs.readFileSync(path.join(ROOT, f), 'utf8'); });
  const muts = [
    ['miniprogram/pages/detail/index.js', "approved: 4 + tail, completed: 7,", "approved: 4,", '撤修一：at 回到只到 4、无 completed'],
    ['cloudfunctions/api/index.js', "n = Math.min(n, st ? 3 : (wc ? 2 : (up ? 1 : 0)));", "n = Math.max(n === 3 ? 0 : n, st ? 3 : (wc ? 2 : (up ? 1 : 0)));", '撤修二：多车改成有一车到就亮'],
    ['cloudfunctions/api/index.js', "st = wc && o.saleSettleStatus === 'settled' && !!o.saleSettleDate;", "st = wc && !!o.saleSettleNoLog;", '撤修三：结算不看订单侧字段（撤销结算不回退）'],
    ['cloudfunctions/api/index.js', "'批准计划', '锁货锁价批准', '外部", "'批准计划', '外部", '撤修四：锁价 act 不认'],
    ['cloudfunctions/api/index.js', "(hit === null || ms(x) >= ms(hit))", "(hit === null)", '撤修五：时间改成取第一次']
  ];
  muts.forEach(m => {
    const [f, a, b, nm] = m; const cur = bak[f];
    if (cur.split(a).length !== 2) { console.log('  ❌ 撤修锚点没对上：' + nm); bad++; return; }
    fs.writeFileSync(path.join(ROOT, f), cur.replace(a, b));
    let r; try { r = run({}); } finally { files.forEach(x => fs.writeFileSync(path.join(ROOT, x), bak[x])); }
    if (r.status === 0) { console.log('  ❌ ' + nm + ' 后本演练仍全绿（反证失败）'); bad++; } else console.log('  ✅ ' + nm + ' → 变红（' + (r.stdout.match(/❌/g) || []).length + ' 处）');
  });
  console.log(bad ? '\n❌ d6160 未过 ' + bad + ' 项' : '\n✓ d6160 全过（含撤修反证）');
  process.exit(bad ? 1 : 0);
}

process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const Z = s => new Date(s);
async function openPlan(who, role, planId) {
  global.wx.setStorageSync('user_role', role);
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  const pg = mkPage('pages/detail/index.js', { me: me, modal() {}, alert() {},
    call: async (action, data) => { as(who); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  global.wx.navigateTo = () => {}; global.wx.redirectTo = () => {};
  pg.onLoad({ plan: planId }); pg.onShow(); await flush(); await flush(); await flush();
  return pg;
}
const lg = (act, t, by, role, note) => ({ t: Z(t), by: by || '杨晓锋', byRole: role || 'sales', act: act, note: note || '' });
const baseLogs = () => [lg('提交需用计划', '2026-11-03T01:00:00Z'), lg('业务经理确认客户计划', '2026-11-03T02:00:00Z'),
  lg('批准计划', '2026-11-04T06:00:00Z', '马超', 'boss'), lg('导出提货申请单发库房', '2026-11-04T06:10:00Z', '姚旭升', 'keeper')];
const mkPlan = (id, status, logs, extra) => Object.assign({ _id: id, _openid: 'o-g', customerOpenid: 'o-g', status: status, schemeCode: 'JH-' + id,
  customerName: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', projectName: '项目', address: '山西省运城市闻喜县', planDate: '2026-11-03',
  salesOpenid: 'o-s', salesManager: '杨晓锋', truckNo: '晋LA0446 等 2 车', driver: '袁艳',
  rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 18, weight: 46.854 }], totalWeight: 46.854, logs: logs, createTime: new Date(), exported: true,
  orderIds: [id + 'a', id + 'b'] }, extra || {});
const BILL = tk => ({ truck: tk, at: Z('2026-11-05T01:00:00Z'), by: '姚旭升', byRole: 'keeper', files: ['x'], rows: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9 }] });
// 每张出库单一辆车；stage：0 没传 1 传齐 2 库管确认 3 已结算
const mkOrder = (id, tk, stage) => ({ _id: id, code: 'CK-' + id, mode: 'out', truck: tk, party: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司',
  items: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427, truck: tk }],
  warehouseBills: stage >= 1 ? [BILL(tk)] : [], wbConfirmed: stage >= 2, wbConfirmTime: stage >= 2 ? Z('2026-11-05T03:00:00Z') : null,
  saleSettleStatus: stage >= 3 ? 'settled' : 'none', saleSettleDate: stage >= 3 ? '2026-11-06' : '', createTime: new Date(), logs: [] });
const states = pg => (pg.data.chain || []).map(c => c.s === 'done' ? 'D' : (c.s === 'now' ? 'N' : '-')).join('');
const setStage = (pid, sa, sb) => { S.orders = [mkOrder(pid + 'a', '晋LA0446', sa), mkOrder(pid + 'b', '晋LA0447', sb)]; };

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' }
  ];
  S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  S.plans = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'].map(id => mkPlan(id, 'approved', baseLogs()));
  console.log('\n【d6160】计划七节点后三步');

  console.log('\n① 全走完：两车都结算 → 七节点全亮到 7，没有「当前」点');
  setStage('p1', 3, 3);
  let pg = await openPlan('o-b', 'boss', 'p1');
  ok(states(pg) === 'DDDDDDD', '七节点全 done（实 ' + states(pg) + '）');

  console.log('\n② 走到结算：两车传齐且库管确认、没开结算 → 前六亮，销售结算是当前');
  setStage('p2', 2, 2);
  pg = await openPlan('o-b', 'boss', 'p2');
  ok(states(pg) === 'DDDDDDN', '前六 done、销售结算 now（实 ' + states(pg) + '）');
  setStage('p2', 1, 1);
  pg = await openPlan('o-b', 'boss', 'p2');
  ok(states(pg) === 'DDDDDN-', '只传齐：库管确认是当前（实 ' + states(pg) + '）');
  setStage('p2', 0, 0);
  pg = await openPlan('o-b', 'boss', 'p2');
  ok(states(pg) === 'DDDDN--', '都没传：库房出库单是当前（实 ' + states(pg) + '）');

  console.log('\n③ 多车：一车没到就停在前一步');
  setStage('p3', 3, 2);
  pg = await openPlan('o-b', 'boss', 'p3');
  ok(states(pg) === 'DDDDDDN', '一车结算、一车只确认 → 销售结算不亮（实 ' + states(pg) + '）');
  setStage('p3', 2, 1);
  pg = await openPlan('o-b', 'boss', 'p3');
  ok(states(pg) === 'DDDDDN-', '一车确认、一车只传齐 → 库管确认不亮（实 ' + states(pg) + '）');
  setStage('p3', 1, 0);
  pg = await openPlan('o-b', 'boss', 'p3');
  ok(states(pg) === 'DDDDN--', '一车传齐、一车没传 → 库房出库单不亮（实 ' + states(pg) + '）');

  console.log('\n④ 撤销结算／改单清字段后回退');
  setStage('p4', 3, 3);
  pg = await openPlan('o-b', 'boss', 'p4');
  ok(states(pg) === 'DDDDDDD', '先全走完');
  S.orders[1].saleSettleStatus = 'none'; S.orders[1].saleSettleDate = '';
  pg = await openPlan('o-b', 'boss', 'p4');
  ok(states(pg) === 'DDDDDDN', '撤销一车结算 → 回到销售结算当前（实 ' + states(pg) + '）');
  S.orders[0].warehouseBills = []; S.orders[0].wbConfirmed = false; S.orders[0].wbConfirmTime = null; S.orders[0].saleSettleStatus = 'none'; S.orders[0].saleSettleDate = '';
  pg = await openPlan('o-b', 'boss', 'p4');
  ok(states(pg) === 'DDDDN--', '改单清空一车盖章单 → 回到库房出库单当前（实 ' + states(pg) + '）');
  setStage('p4', 2, 2); S.orders[0].wbConfirmed = false; S.orders[0].wbConfirmTime = null;
  pg = await openPlan('o-b', 'boss', 'p4');
  ok(states(pg) === 'DDDDDN-', '撤销一车库管确认 → 回到库管确认当前（实 ' + states(pg) + '）');

  console.log('\n⑤ completed 落点：状态 completed 的计划进度条全亮到 7；其它状态不受影响');
  S.plans.push(mkPlan('p5', 'completed', baseLogs().concat([lg('开销售结算单', '2026-11-06T08:00:00Z')])));
  setStage('p5', 3, 3);
  pg = await openPlan('o-b', 'boss', 'p5');
  ok(states(pg) === 'DDDDDDD', 'completed → 七节点全 done（实 ' + states(pg) + '）');
  S.plans.push(mkPlan('p5c', 'canceled', baseLogs(), { orderIds: [] }));
  pg = await openPlan('o-b', 'boss', 'p5c');
  ok(states(pg).indexOf('N') < 0 && !/DDDDD/.test(states(pg)), '已取消不被后三步带亮（实 ' + states(pg) + '）');

  console.log('\n⑥ 客户视角：同样亮，只多一个状态数，不开 logs、没有人名');
  setStage('p6', 2, 2);
  pg = await openPlan('o-g', 'guest', 'p6');
  ok(states(pg) === 'DDDDDDN', '客户页面也走到销售结算（实 ' + states(pg) + '）');
  as('o-g'); const raw = (await api.main({ action: 'qPlanDoc', id: 'p6' })).data.plan;
  ok(raw.tailProg === 2 && raw.logs === undefined, '客户那份 tailProg＝2，没有 logs');
  ok(!/姚旭升|马超/.test(JSON.stringify(raw)), '客户整份没有人名');

  console.log('\n⑦ 时间取最近一次——锁价路径：act 名是「锁货锁价批准」，领导审批（第 3 节点）有时间');
  S.plans.push(mkPlan('p7', 'locked', [lg('提交需用计划', '2026-11-03T01:00:00Z'), lg('业务经理确认客户计划', '2026-11-03T02:00:00Z'),
    lg('锁货锁价批准', '2026-11-04T06:00:00Z', '马超', 'boss', '已锁货锁价　合计 23.427 吨')], { orderIds: [], lockMode: true, exported: false }));
  S.orders = [];
  pg = await openPlan('o-b', 'boss', 'p7');
  ok(pg.data.chain[2].s === 'done' && pg.data.chain[2].t === '11-04 14:00', '锁价计划领导审批 done 且写 11-04 14:00（实 ' + states(pg) + ' / ' + pg.data.chain[2].t + '）');

  console.log('\n⑧ 时间取最近一次——批后核库存退回后再批准');
  S.plans.push(mkPlan('p8x', 'approved', [lg('提交需用计划', '2026-11-03T01:00:00Z'), lg('业务经理确认客户计划', '2026-11-03T02:00:00Z'),
    lg('批准计划', '2026-11-04T06:00:00Z', '马超', 'boss'), lg('批准计划', '2026-11-04T06:00:30Z', '马超', 'boss', '批后核库存不够，提货单 CK-1 作废，退回待审批'),
    lg('批准计划', '2026-11-05T02:30:00Z', '马超', 'boss'), lg('导出提货申请单发库房', '2026-11-05T02:40:00Z', '姚旭升', 'keeper')], { orderIds: [] }));
  pg = await openPlan('o-b', 'boss', 'p8x');
  ok(pg.data.chain[2].t === '11-05 10:30', '再批准后领导审批取最近一次 11-05 10:30（实 ' + pg.data.chain[2].t + '）');
  S.plans.push(mkPlan('p8y', 'approved', [lg('提交需用计划', '2026-11-03T01:00:00Z'), lg('锁货锁价批准', '2026-11-04T06:00:00Z', '马超', 'boss', '批后核库存不够，退回待审批'),
    lg('锁货锁价批准', '2026-11-06T02:00:00Z', '马超', 'boss', '已锁货锁价　合计 1 吨')], { orderIds: [], exported: false }));
  const nt = (await (async () => { as('o-b'); return (await api.main({ action: 'qPlanDoc', id: 'p8y' })).data.plan.nodeT; })());
  ok(new Date(nt.rv).getTime() === Z('2026-11-06T02:00:00Z').getTime(), '锁价退回后再批准 nodeT.rv 取最近一次 11-06（实 ' + nt.rv + '）');

  console.log(bad ? '\n❌ 未过 ' + bad + ' 项' : '\n✓ 绿');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
