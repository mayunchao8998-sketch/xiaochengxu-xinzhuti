// d6127 · 问773：提货计划详情顶部七节点显示各节点发生时间（预览 A 版 r2）
// 口径：北京时间；取各 act 最后一条（驳回重提后只认新一轮）；未发生／未走到不显示；业务经理自提无确认一步不显示；
// 客户白名单只加时间，不加人名、不开放 logs。
const path = require('path'), fs = require('fs');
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
const mkPlan = (id, status, logs, extra) => Object.assign({ _id: id, _openid: 'o-g', customerOpenid: 'o-g', status: status, schemeCode: 'JH-' + id,
  customerName: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', projectName: '项目', address: '山西省运城市闻喜县', planDate: '2026-11-03',
  salesOpenid: 'o-s', salesManager: '杨晓锋', truckNo: '晋LA0446', driver: '袁艳',
  rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427 }], totalWeight: 23.427, logs: logs, createTime: new Date() }, extra || {});
const lg = (act, t, by, role) => ({ t: Z(t), by: by || '杨晓锋', byRole: role || 'sales', act: act, note: '' });

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' }
  ];
  S.orders = []; S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  S.plans = [
    // A 已批准、已导出提货单（走到库房出库单前）：四个节点都有时间
    mkPlan('pA', 'approved', [lg('提交需用计划', '2026-11-03T01:10:00Z'), lg('业务经理确认客户计划', '2026-11-03T02:32:00Z'),
      lg('批准计划', '2026-11-04T06:08:00Z', '马超', 'boss'), lg('导出提货申请单发库房', '2026-11-04T06:20:00Z', '姚旭升', 'keeper')], { exported: true }),
    // B UTC 边界：UTC 16:30 = 北京次日 00:30
    mkPlan('pB', 'pending', [lg('提交需用计划', '2026-11-03T16:30:00Z')]),
    // C 跨年：北京 2026-12-31 23:50 提交，2027-01-01 起后面的节点
    mkPlan('pC', 'approved', [lg('提交需用计划', '2026-12-31T15:50:00Z'), lg('业务经理确认客户计划', '2027-01-01T01:12:00Z'),
      lg('批准计划', '2027-01-02T02:03:00Z', '马超', 'boss'), lg('导出提货申请单发库房', '2027-01-02T02:15:00Z', '姚旭升', 'keeper')], { exported: true }),
    // D 业务经理自提：没有确认一步
    mkPlan('pD', 'pending', [lg('提交需用计划', '2026-11-07T08:42:00Z')]),
    // E 驳回重提：旧一轮的确认、批准不能算进新一轮
    mkPlan('pE', 'pending', [lg('提交需用计划', '2026-11-01T01:00:00Z'), lg('业务经理确认客户计划', '2026-11-01T02:00:00Z'),
      lg('批准计划', '2026-11-01T03:00:00Z', '马超', 'boss'), lg('驳回计划', '2026-11-01T04:00:00Z', '马超', 'boss'),
      lg('改后重新提交', '2026-11-02T05:00:00Z')]),
    // F 同一动作做过两次（重确认）：取最后一次
    mkPlan('pF', 'pending', [lg('提交需用计划', '2026-11-03T01:00:00Z'), lg('业务经理确认客户计划', '2026-11-03T02:00:00Z'),
      lg('业务经理确认客户计划', '2026-11-03T04:00:00Z')])
  ];
  console.log('\n【d6127】计划详情七节点发生时间');

  console.log('\n① 全走（到提货单）：北京时间、MM-DD HH:mm，未走到的不显示');
  let pg = await openPlan('o-b', 'boss', 'pA');
  let c = pg.data.chain || [];
  ok(c.length === 7, '七个节点（' + c.length + '）');
  ok(c[0].t === '11-03 09:10', '提交 11-03 09:10（实 ' + c[0].t + '）');
  ok(c[1].t === '11-03 10:32', '业务经理确认 11-03 10:32（实 ' + c[1].t + '）');
  ok(c[2].t === '11-04 14:08', '领导审批 11-04 14:08（实 ' + c[2].t + '）');
  ok(c[3].t === '11-04 14:20', '提货单 11-04 14:20（实 ' + c[3].t + '）');
  ok(!c[4].t && !c[5].t && !c[6].t, '库房出库单／库管确认／销售结算 没走到不显示');
  ok(c.every(x => !x.t || /^\d\d-\d\d \d\d:\d\d$/.test(x.t)), '没跨年不带年份');

  console.log('\n② 北京时间：UTC 16:30 显示次日 00:30');
  pg = await openPlan('o-b', 'boss', 'pB');
  ok(pg.data.chain[0].t === '11-04 00:30', 'UTC 11-03 16:30 → 11-04 00:30（实 ' + pg.data.chain[0].t + '）');

  console.log('\n③ 跨年：第一个有时间的节点带年份，其余不带');
  pg = await openPlan('o-b', 'boss', 'pC'); c = pg.data.chain;
  ok(c[0].t === '2026 12-31 23:50', '提交 2026 12-31 23:50（实 ' + c[0].t + '）');
  ok(c[1].t === '01-01 09:12' && c[2].t === '01-02 10:03' && c[3].t === '01-02 10:15', '后三个只写 MM-DD HH:mm（' + [c[1].t, c[2].t, c[3].t].join(' / ') + '）');

  console.log('\n④ 业务经理自提：没有确认一步，该节点不写时间（也不占位文案）');
  pg = await openPlan('o-b', 'boss', 'pD'); c = pg.data.chain;
  ok(c[0].t === '11-07 16:42', '提交 11-07 16:42（实 ' + c[0].t + '）');
  ok(!c[1].t, '业务经理确认不写时间（实 ' + JSON.stringify(c[1].t) + '）');
  ok(!c[2].t && !c[3].t, '领导审批、提货单没走到不写');

  console.log('\n⑤ 驳回重提：以最后一轮为准');
  pg = await openPlan('o-b', 'boss', 'pE'); c = pg.data.chain;
  ok(c[0].t === '11-02 13:00', '提交取「改后重新提交」11-02 13:00（实 ' + c[0].t + '）');
  ok(!c[1].t, '上一轮的业务经理确认不带过来（实 ' + JSON.stringify(c[1].t) + '）');
  ok(!c[2].t, '上一轮的批准不带过来');

  console.log('\n⑥ 同一动作多次：取最后一次');
  pg = await openPlan('o-b', 'boss', 'pF');
  ok(pg.data.chain[1].t === '11-03 12:00', '业务经理确认取最后一次 11-03 12:00（实 ' + pg.data.chain[1].t + '）');

  console.log('\n⑦ 客户：拿到时间，拿不到人名和 logs');
  as('o-g');
  const raw = await api.main({ action: 'qPlanDoc', id: 'pA' });
  const gp = raw.data.plan;
  ok(gp.logs === undefined, '客户那份没有 logs');
  ok(!!gp.nodeT && !!gp.nodeT.sub && !!gp.nodeT.rv && !!gp.nodeT.ex, '客户那份有七节点时间字段 nodeT');
  ok(Object.keys(gp.nodeT).sort().join() === 'cf,ex,rv,st,sub,up,wc', 'nodeT 只有七个时间键（' + Object.keys(gp.nodeT).join() + '）');
  ok(Object.keys(gp.nodeT).every(k => gp.nodeT[k] === null || gp.nodeT[k] instanceof Date || typeof gp.nodeT[k] === 'string'), 'nodeT 的值只有时间或空，没有人名对象');
  const gj = JSON.stringify(gp.nodeT);
  ok(!/马超|姚旭升|boss|keeper|byRole/.test(gj), 'nodeT 里没有人名／岗位');
  ok(!JSON.stringify(gp).includes('"by"') && !/"byRole"/.test(JSON.stringify(gp)), '客户整份里没有 by／byRole 字段');
  pg = await openPlan('o-g', 'guest', 'pA');
  ok(pg.data.chain[0].t === '11-03 09:10' && pg.data.chain[2].t === '11-04 14:08', '客户页面进度条同样有时间（' + pg.data.chain[0].t + ' / ' + pg.data.chain[2].t + '）');
  ok(Array.isArray(pg.data.logs) ? pg.data.logs.length === 0 : true, '客户页面操作记录里没有 logs 内容');

  console.log('\n⑧ 源码守门');
  const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  ok(!/pages\/detail\/docchain/.test('') && R('miniprogram/pages/detail/docchain/index.wxml').includes('wx:if="{{item.t}}"'), 'docchain 组件原样（照 item.t 显示）');
  ok(/c\.s === 'done' && nt\[ntKeys\[i\]\]/.test(R('miniprogram/pages/detail/index.js')), '只有走过（done）的节点写时间');

  console.log(bad ? '\n❌ 未过 ' + bad + ' 项' : '\n✓ d6127 全过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
