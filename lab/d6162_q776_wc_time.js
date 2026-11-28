// -*- coding: utf-8 -*-
// d6162 · 问776 裁定②：库管确认时间先 wbConfirmTime，再 logs 库管确认出库单，都没有节点亮、时间空，不编数
// 红绿反证：脚本把 cloudfunctions/api/index.js 里对应修法还原后重跑断言，必须变红。
const path = require('path'), fs = require('fs'), cp = require('child_process');
if (process.argv[2] !== '--inner') {
  const run = () => cp.spawnSync('node', [__filename, '--inner'], { env: process.env, encoding: 'utf8' });
  const green = run(); process.stdout.write(green.stdout); let bad = green.status === 0 ? 0 : 1;
  const F = path.join(__dirname, '..', 'cloudfunctions/api/index.js'); const bak = fs.readFileSync(F, 'utf8');
  const muts = [
    ["if (wcMs !== null) nodeT.wc = new Date(wcMs);", "if (false) nodeT.wc = new Date(wcMs);", '撤修一：不取订单 wbConfirmTime'],
    ["wc: last(is(['库管确认出库单']), from)", "wc: last(is(['库管确认出库单X']), from)", '撤修二：没有 wbConfirmTime 不退回 logs'],
    ["if (wcMs !== null) nodeT.wc = new Date(wcMs);", "if (wcMs !== null) nodeT.wc = new Date(wcMs); else if (!nodeT.wc) nodeT.wc = nodeT.up;", '撤修三：两样都没有时拿出库单时间顶']
  ];
  muts.forEach(([a, b, nm]) => {
    if (bak.split(a).length !== 2) { console.log('  ❌ 撤修锚点没对上：' + nm); bad++; return; }
    fs.writeFileSync(F, bak.replace(a, b)); let r; try { r = run(); } finally { fs.writeFileSync(F, bak); }
    if (r.status === 0) { console.log('  ❌ ' + nm + ' 后仍全绿（反证失败）'); bad++; } else console.log('  ✅ ' + nm + ' → 变红（' + (r.stdout.match(/❌/g) || []).length + ' 处）');
  });
  console.log(bad ? '\n❌ d6162 未过 ' + bad + ' 项' : '\n✓ d6162 全过（含撤修反证）'); process.exit(bad ? 1 : 0);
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
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' }
  ];
  S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  const L = (wcLog) => baseLogs().concat([lg('上传库房出库单', '2026-11-05T01:00:00Z', '姚旭升', 'keeper')], wcLog ? [lg('库管确认出库单', wcLog, '姚旭升', 'keeper')] : []);
  S.plans = [mkPlan('w1', 'approved', L('2026-11-05T09:00:00Z')), mkPlan('w2', 'approved', L('2026-11-05T09:00:00Z')),
    mkPlan('w3', 'approved', L(null)), mkPlan('w4', 'approved', L('2026-11-05T09:00:00Z'))];
  const ordsAt = (pid, timeA, timeB) => { const a = mkOrder(pid + 'a', '晋LA0446', 2), b = mkOrder(pid + 'b', '晋LA0447', 2); a.wbConfirmTime = timeA; b.wbConfirmTime = timeB; return [a, b]; };
  const put = (...o) => { S.orders = (S.orders || []).concat(o); };
  S.orders = [];
  put(...ordsAt('w1', Z('2026-11-05T03:00:00Z'), Z('2026-11-05T04:30:00Z')));   // 订单侧有时间：取最近一次 12:30（北京）
  put(...ordsAt('w2', Z('2026-11-05T03:00:00Z'), Z('2026-11-05T04:30:00Z')));
  S.orders.filter(o => /^w2/.test(o._id)).forEach(o => { o.wbConfirmTime = null; o.wbConfirmed = true; });   // 没有 wbConfirmTime：退回 logs 那条
  put(...ordsAt('w3', null, null)); S.orders.filter(o => /^w3/.test(o._id)).forEach(o => { o.wbConfirmed = true; });   // 两样都没有（日志也没有）
  put(...ordsAt('w4', Z('2026-11-05T05:00:00Z'), Z('2026-11-05T05:00:00Z')));
  console.log('\n【d6162】库管确认时间：先 wbConfirmTime，再 logs，再没有就空，不拿别的时间顶');
  let pg = await openPlan('o-b', 'boss', 'w1');
  ok(pg.data.chain[5].s === 'done' && pg.data.chain[5].t === '11-05 12:30', '有 wbConfirmTime（多车取最近）→ 11-05 12:30，不用 logs 的 17:00（实 ' + pg.data.chain[5].t + '）');
  pg = await openPlan('o-b', 'boss', 'w2');
  ok(pg.data.chain[5].s === 'done' && pg.data.chain[5].t === '11-05 17:00', '没有 wbConfirmTime → 用 logs「库管确认出库单」11-05 17:00（实 ' + pg.data.chain[5].t + '）');
  pg = await openPlan('o-b', 'boss', 'w3');
  ok(states(pg) === 'DDDDDDN' || pg.data.chain[5].s === 'done', '两样都没有：库管确认节点照样亮（' + states(pg) + '）');
  ok(!pg.data.chain[5].t, '两样都没有：时间留空，不拿出库单时间（上传库房出库单 09:00）或别的时间顶（实 ' + JSON.stringify(pg.data.chain[5].t) + '）');
  pg = await openPlan('o-b', 'boss', 'w4');
  ok(pg.data.chain[5].t === '11-05 13:00', '订单侧时间与 logs 不同以订单侧为准（实 ' + pg.data.chain[5].t + '）');
  console.log(bad ? '\n❌ 未过 ' + bad + ' 项' : '\n✓ 绿'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
