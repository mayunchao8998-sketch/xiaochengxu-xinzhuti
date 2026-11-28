// d285 · 2026-09-24 云会话代码：第 3-4 批 F10 页面（approve 人员行「交接 ›」半屏，预览 20260924-预览-F10交接与强制停用.png）实跑
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(res => setTimeout(res, 40));
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: '人' + id, role, status: 'active', phoneVerified: true }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('a', 'admin'), U('bTop', 'boss', { orgUnit: '公司领导', name: '马超' }), U('bBr', 'boss', { orgUnit: '集采分公司' }),
    U('sA', 'sales', { orgUnit: '集采分公司', name: '王磊' }), U('sB', 'sales', { orgUnit: '集采分公司', name: '杨晓锋' }), U('sC', 'sales', { orgUnit: '运城分公司', name: '李四' })];
  S.plans = [{ _id: 'P1', schemeCode: 'JH-1', _openid: 'o-sA', salesOpenid: 'o-sA', orgUnit: '集采分公司', status: 'pending', rows: [], logs: [] },
    { _id: 'P2', schemeCode: 'JH-2', _openid: 'o-sA', salesOpenid: 'o-sA', orgUnit: '集采分公司', status: 'approved', exported: false, rows: [], logs: [] }];
  S.orders = [{ _id: 'O1', mode: 'out', code: 'SJTH-1', salesOpenid: 'o-sA', orgUnit: '集采分公司', voided: false, saleSettleStatus: 'none', items: [], logs: [] }];
  S.requests = [{ _id: 'R1', _openid: 'o-sA', status: 'pending', kind: 'order', logs: [] }, { _id: 'R2', _openid: 'o-sA', status: 'pending', kind: 'profile', logs: [] }];
  S.customer_stock_jobs = []; S.counters = []; S.oplogs = []; S.diff_cases = []; S.pendingReassign = []; S.reqResults = [];
  // 问091-1：被取消的科室账号登录会并入「建投物贸用户」降为客户；seed 里的内部岗位必须落在保留单位上，否则整套页面拿不到领导身份
  const OUX = require('../cloudfunctions/api/orgunits.js');
  S.users.forEach(u => { if (OUX.isCancelledUnit(u.orgUnit)) throw new Error('演练 seed 用了已取消的单位：' + u.orgUnit); });
}
async function open(who, role) {
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  global.wx.setStorageSync('user_role', role);
  const modals = [];
  const pg = mkPage('pages/approve/index.js', { me: me, modal: o => { modals.push(o); if (pg._yes) o.success && o.success({ confirm: true }); }, alert() {},
    call: async (a, d) => { as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  pg._modals = modals;
  // 页面的 fetchMe 直接走 wx.cloud.callFunction（不经 call），这里也转给 api
  global.wx.cloud = Object.assign({}, global.wx.cloud, { callFunction: async o => { as(who); return { result: await api.main(Object.assign({}, o.data || {})) }; } });
  pg.onLoad({}); pg.onShow(); await flush(); await flush(); await flush();
  return pg;
}
const iOf = (pg, name) => (pg.data.actives || []).findIndex(u => u.name === name);

(async () => {
  console.log('\n【d285】人员与改单审批 · 交接半屏');
  seed();
  let pg = await open('o-bTop', 'boss');
  const ia = iOf(pg, '王磊');
  ok(ia >= 0 && pg.data.actives[ia].canHand, '在册人员：王磊一行有「交接 ›」');
  pg.handOpen({ currentTarget: { dataset: { i: ia } } }); await flush(); await flush();
  const ho = pg.data.ho || {};
  ok(pg.data.hoOpen && ho.plans === 2 && ho.orders === 1 && ho.reqBiz === 1 && ho.reqProfile === 1 && ho.total === 4 && /王磊/.test(ho.who), '半屏：名下在途 计划 2、出库单 1、改单申请 1、资料申请 1，共 4 项（' + JSON.stringify([ho.plans, ho.orders, ho.reqBiz, ho.reqProfile, ho.total]) + '）');
  ok(ho.canForce && pg.data.hoKind === 'leave' && (ho.cands || []).map(c => c.who).join() === '集采分公司 · 杨晓锋', '公司领导：多「强制停用」；默认离职；接手人同岗在职、只本单位（问1004-33，不跨单位）（' + (ho.cands || []).map(c => c.who).join() + '）');
  pg.hoSubmit(); await flush();
  ok(S.users.find(u => u._id === 'u-sA').status === 'active', '没选接手人、没写原因：点了不发');
  pg.hoPickTo({ detail: { value: 0 } }); pg.onHoWhy({ detail: { value: '9 月 30 日离职' } });
  pg.hoSubmit(); await flush(); await flush(); await flush();
  ok(S.users.find(u => u._id === 'u-sA').status === 'retired' && S.plans.every(p => p.salesOpenid === 'o-sB'), '「交接 4 项并停用」：转给杨晓锋、王磊停用');

  seed();
  pg = await open('o-bBr', 'boss');
  pg.handOpen({ currentTarget: { dataset: { i: iOf(pg, '王磊') } } }); await flush(); await flush();
  ok(!pg.data.ho.canForce && pg.data.ho.cands.map(c => c.who).join() === '集采分公司 · 杨晓锋', '分公司领导：没有强制停用；接手人只本单位');
  pg.hoSeg({ currentTarget: { dataset: { k: 'away' } } }); pg.hoPickTo({ detail: { value: 0 } }); pg.onHoWhy({ detail: { value: '年假' } });
  pg.hoSubmit(); await flush(); await flush(); await flush();
  const aw = S.users.find(u => u._id === 'u-sA').away;
  ok(!pg.data.ho.canAway && !aw && S.users.find(u => u._id === 'u-sA').status === 'active', '问1004-61：分公司领导没有休假段、设不成代办，人仍在职');

  seed();
  pg = await open('o-bTop', 'boss');
  pg.handOpen({ currentTarget: { dataset: { i: iOf(pg, '王磊') } } }); await flush(); await flush();
  pg.hoSeg({ currentTarget: { dataset: { k: 'force' } } }); pg.onHoWhy({ detail: { value: '失联' } });
  pg.hoSubmit(); await flush();
  const m = pg._modals.slice(-1)[0] || {};
  ok(/强制停用 集采分公司 · 王磊？/.test(m.title || '') && /立刻不能登录/.test(m.content || '') && /4 项在途/.test(m.content || '') && S.users.find(u => u._id === 'u-sA').status === 'active', '强制停用先弹二次确认，写明后果（' + m.title + '）');
  pg._yes = true; pg.hoSubmit(); await flush(); await flush(); await flush();
  ok(S.users.find(u => u._id === 'u-sA').status === 'retired' && S.plans[0].tempGrant && S.plans[0].tempGrant.to === 'o-bBr', '确认后：停用，在途给本单位领导临时接管');

  console.log(bad ? '\n❌ d285 有 ' + bad + ' 处不对' : '\n✅ d285 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
