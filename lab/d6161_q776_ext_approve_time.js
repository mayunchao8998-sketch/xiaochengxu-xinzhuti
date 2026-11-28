// -*- coding: utf-8 -*-
// d6161 · 问776 裁定①：外部领导受理批准、运维代办批准计入领导审批时间，驳回不算，取最后一次批准
// 红绿反证：脚本把 cloudfunctions/api/index.js 里对应修法还原后重跑断言，必须变红。
const path = require('path'), fs = require('fs'), cp = require('child_process');
if (process.argv[2] !== '--inner') {
  const run = () => cp.spawnSync('node', [__filename, '--inner'], { env: process.env, encoding: 'utf8' });
  const green = run(); process.stdout.write(green.stdout); let bad = green.status === 0 ? 0 : 1;
  const F = path.join(__dirname, '..', 'cloudfunctions/api/index.js'); const bak = fs.readFileSync(F, 'utf8');
  const muts = [
    ["'外部领导受理（批准）', '运维代办（外部领导受理批准）']), from)", "]), from)", '撤修一：不认外部领导／运维代办批准'],
    ["'外部领导受理（批准）', '运维代办（外部领导受理批准）']), from)", "'外部领导受理（批准）', '运维代办（外部领导受理批准）', '外部领导受理（驳回）']), from)", '撤修二：驳回也算'],
    ["(hit === null || ms(x) >= ms(hit))", "(hit === null)", '撤修三：取第一次']
  ];
  muts.forEach(([a, b, nm]) => {
    if (bak.split(a).length !== 2) { console.log('  ❌ 撤修锚点没对上：' + nm); bad++; return; }
    fs.writeFileSync(F, bak.replace(a, b)); let r; try { r = run(); } finally { fs.writeFileSync(F, bak); }
    if (r.status === 0) { console.log('  ❌ ' + nm + ' 后仍全绿（反证失败）'); bad++; } else console.log('  ✅ ' + nm + ' → 变红（' + (r.stdout.match(/❌/g) || []).length + ' 处）');
  });
  console.log(bad ? '\n❌ d6161 未过 ' + bad + ' 项' : '\n✓ d6161 全过（含撤修反证）'); process.exit(bad ? 1 : 0);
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
  S.requests = []; S.oplogs = []; S.counters = []; S.prices = []; S.orders = [];
  const base = () => [lg('提交需用计划', '2026-11-03T01:00:00Z'), lg('业务经理确认客户计划', '2026-11-03T02:00:00Z')];
  const nodeT = async id => { as('o-b'); return (await api.main({ action: 'qPlanDoc', id })).data.plan.nodeT; };
  const ms = x => x ? new Date(x).getTime() : null;
  S.plans = [
    mkPlan('e1', 'approved', base().concat([lg('外部领导受理（批准）', '2026-11-04T03:00:00Z', '货主', 'guest')]), { orderIds: [] }),
    mkPlan('e2', 'approved', base().concat([lg('运维代办（外部领导受理批准）', '2026-11-04T04:00:00Z', '运维', 'admin')]), { orderIds: [] }),
    mkPlan('e3', 'approved', base().concat([lg('外部领导受理（驳回）', '2026-11-04T05:00:00Z', '货主', 'guest'), lg('运维代办（外部领导受理驳回）', '2026-11-04T05:30:00Z', '运维', 'admin')]), { orderIds: [] }),
    mkPlan('e4', 'approved', base().concat([lg('外部领导受理（批准）', '2026-11-04T03:00:00Z', '货主', 'guest'), lg('运维代办（外部领导受理批准）', '2026-11-04T06:00:00Z', '运维', 'admin'), lg('外部领导受理（驳回）', '2026-11-04T08:00:00Z', '货主', 'guest')]), { orderIds: [] })
  ];
  console.log('\n【d6161】外部领导受理／运维代办的批准计入领导审批时间，驳回不算，取最后一次批准');
  let pg = await openPlan('o-b', 'boss', 'e1');
  ok(pg.data.chain[2].t === '11-04 11:00', '外部领导受理（批准）→ 领导审批 11-04 11:00（实 ' + pg.data.chain[2].t + '）');
  pg = await openPlan('o-b', 'boss', 'e2');
  ok(pg.data.chain[2].t === '11-04 12:00', '运维代办批准 → 领导审批 11-04 12:00（实 ' + pg.data.chain[2].t + '）');
  pg = await openPlan('o-b', 'boss', 'e3');
  ok(!pg.data.chain[2].t && (await nodeT('e3')).rv === null, '只有驳回（外部／代办）→ 领导审批不写时间（nodeT.rv＝' + JSON.stringify((await nodeT('e3')).rv) + '）');
  pg = await openPlan('o-b', 'boss', 'e4');
  ok(pg.data.chain[2].t === '11-04 14:00' && ms((await nodeT('e4')).rv) === ms('2026-11-04T06:00:00Z'), '先后两次批准取最后一次 11-04 14:00，之后的驳回不顶替（实 ' + pg.data.chain[2].t + '）');
  console.log(bad ? '\n❌ 未过 ' + bad + ' 项' : '\n✓ 绿'); process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
