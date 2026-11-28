// d232 · 2026-09-24 C2 批：C9 客户存货现场照片 / C10 申请类进权限表 / C11 车辆提醒（演练断言-C2批 §四～§六）
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
const A = '山西测试甲钢铁有限公司', B = '山西测试乙路桥有限公司';
const U = (id, role, x) => Object.assign({ _id: 'u-' + id, _openid: 'o-' + id, name: id, role: role, status: 'active', phoneVerified: true }, x || {});
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const BILL = (tag, x) => Object.assign({ truck: '晋A1', rows: [], by: '承岳库房', byOpenid: 'o-w', at: new Date(), bill: ['cloud://bill-' + tag], stamp: ['cloud://stamp-' + tag], head: ['cloud://head-' + tag], tail: ['cloud://tail-' + tag] }, x || {});
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [U('ga', 'guest', { company: A, companyKey: A, companyRole: 'owner' }), U('gb', 'guest', { company: B, companyKey: B, companyRole: 'owner' }),
    U('k', 'keeper'), U('b', 'boss', { orgUnit: '公司领导' }), U('a', 'admin'),
    U('sA', 'sales', { orgUnit: '公司领导' }), U('sB', 'sales', { orgUnit: '公司领导' })];
  S.customer_stock_jobs = [{ _id: 'cs_1', code: 'KC-1', direction: 'in', status: 'keeper_confirm', customerOpenid: 'o-ga', companyKey: A, company: A, truck: '晋A1', driver: '老王', driverPhone: '13811112222',
    rows: [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }], currentRole: 'keeper', nextNode: '库管确认', wenxiBills: [BILL('v1')], logs: [], createTime: new Date() }];
  S.plans = []; S.orders = []; S.requests = []; S.counters = []; S.oplogs = []; S.customer_stock_ledger = []; S.reqResults = [];
}
(async () => {
  console.log('\n【d232】C9 / C10 / C11');
  console.log('\n四、C9 客户只见车头车尾');
  seed();
  as('o-k'); let r = await api.main({ action: 'qCustStockDoc', id: 'cs_1' });
  const kj = (r.data && (r.data.job || r.data)) || {};
  const kb = (kj.wenxiBills || [])[0] || {};
  ok(r.ok && kb.bill && kb.stamp && kb.head && kb.tail, '9-1 库管：单据、章面、车头、车尾四组都在');
  // 2026-09-24 隔离返修单 6（D9）：公司领导直查只放行待审批入库和他审批过的——这张记他批过
  S.customer_stock_jobs[0].reviewByOpenid = 'o-b';
  as('o-b'); r = await api.main({ action: 'qCustStockDoc', id: 'cs_1' });
  ok(r.ok && (((r.data.job || r.data).wenxiBills || [])[0] || {}).stamp, '9-3 领导（他批过的这张）：四组（内部）');
  as('o-ga'); r = await api.main({ action: 'qCustStockDoc', id: 'cs_1' });
  const gj = (r.data && (r.data.job || r.data)) || {};
  const raw = JSON.stringify(r.data || {});
  ok(r.ok && gj.photos && gj.photos.head[0] === 'cloud://head-v1' && gj.photos.tail[0] === 'cloud://tail-v1', '9-2 客户：photos 只有车头、车尾');
  ok(raw.indexOf('cloud://bill-') < 0 && raw.indexOf('cloud://stamp-') < 0 && raw.indexOf('承岳库房') < 0 && raw.indexOf('o-w') < 0 && !('wenxiBills' in gj), '★ 　没有单据、章面的 fileID，没有上传人（by / byOpenid）');
  ok(!('currentRole' in gj) && !('nextNode' in gj), '★ 设计预审 ①：客户不再下发 currentRole、nextNode');
  as('o-ga'); r = await api.main({ action: 'custStockList' });
  const lj = ((r.data && r.data.jobs) || []).find(j => j._id === 'cs_1') || {};
  ok(r.ok && !('currentRole' in lj) && !('nextNode' in lj) && lj.photos && JSON.stringify(lj).indexOf('cloud://stamp-') < 0, '　列表同一份白名单');
  // 当前有效版
  S.customer_stock_jobs[0].wenxiBills = [BILL('v1', { superseded: true }), BILL('v2')];
  as('o-ga'); r = await api.main({ action: 'qCustStockDoc', id: 'cs_1' });
  const gj2 = (r.data && (r.data.job || r.data)) || {};
  ok(gj2.photos && gj2.photos.head[0] === 'cloud://head-v2', '设计预审补：重传后客户看的是当前有效版（v2），不是旧的 [0]');
  S.users.push(U('w', 'wenxi')); Object.assign(S.customer_stock_jobs[0], { exported: true, exportTime: new Date() });
  as('o-w'); r = await api.main({ action: 'qWenxiTasks' });
  const wt = JSON.stringify(r.data || {});
  ok(r.ok && wt.indexOf('cloud://head-v2') >= 0 && wt.indexOf('cloud://head-v1') < 0, '设计预审补 ①：闻喜库任务（custWxTaskOf）也取当前有效版 v2');
  // 越权
  as('o-gb'); r = await api.main({ action: 'qCustStockDoc', id: 'cs_1' });
  ok(!r.ok && /无权限或不存在/.test(r.msg), '9-b 测试乙按 id 取测试甲这张：「' + r.msg + '」');
  // 详情页：客户两格、内部四格，没传写「未上传」
  S.customer_stock_jobs[0].wenxiBills = [BILL('v1', { tail: [] })];
  const H = async who => { as(who); const me = (await api.main({ action: 'me' })).data.user;
    return { me: me, modal() {}, alert() {}, call: async (a, d) => { as(who); const x = await api.main(Object.assign({ action: a }, d || {})); if (!x.ok) throw new Error(x.msg); return x.data; } }; };
  global.wx.setStorageSync('user_role', 'guest');
  const pg = mkPage('pages/detail/index.js', await H('o-ga'));
  pg.onLoad({ cs: 'cs_1' }); pg.onShow(); await flush(); await flush(); await flush();
  const groups = ((pg.data.cs || {}).photoGroups || []);
  ok(groups.map(g => g.k).join('、') === '车头、车尾' && groups[1].urls.length === 0, '9-4 客户详情「现场凭证」两格（车头、车尾）；车尾没传 → 空（wxml 写「未上传」）（' + groups.map(g => g.k + g.urls.length).join(' ') + '）');
  global.wx.setStorageSync('user_role', 'keeper');
  const pk = mkPage('pages/detail/index.js', await H('o-k'));
  pk.onLoad({ cs: 'cs_1' }); pk.onShow(); await flush(); await flush(); await flush();
  ok(((pk.data.cs || {}).photoGroups || []).map(g => g.k).join('、') === '单据、章面、车头、车尾', '　库管详情四格');
  const DW = R('pages/detail/index.wxml');
  ok(/wx:if="\{\{cs\.photoGroups\.length\}\}"/.test(DW) && /<view class="miss-box" wx:else>未上传<\/view>/.test(DW) && /bindtap="previewCs"/.test(DW), '　wxml：现场凭证块、「未上传」、点开大图');

  console.log('\n九、闻喜库上传追加不覆盖');
  seed();
  S.users.push(U('w', 'wenxi'));
  Object.assign(S.customer_stock_jobs[0], { status: 'wenxi_pending', exported: true, exportTime: new Date(), wenxiBills: [] });
  const up = async v => { as('o-w'); return api.main({ action: 'uploadWenxiBill', id: 'cs_cs_1', truck: '晋A1', bill: ['cloud://bill-' + v], stamp: ['cloud://stamp-' + v], head: ['cloud://head-' + v], tail: ['cloud://tail-' + v], pieces: [{ spec: 'Φ16×9000', pieces: 5 }] }); };
  const J = () => S.customer_stock_jobs[0];
  r = await up('v1'); ok(r.ok, '　第 1 版传上');
  J().status = 'wenxi_pending'; r = await up('v2'); ok(r.ok, '　库管退回重传 → 第 2 版');
  J().status = 'wenxi_pending'; r = await up('v3'); ok(r.ok, '　再重传 → 第 3 版');
  const wb = J().wenxiBills || [];
  const cur = wb.filter(b => !b.superseded);
  // 2026-09-25 审核 5f：新拍的照片由 load.js 补成本单路径 wenxi/<单号>/…，下面三条按文件名结尾比（「原样保留」的意思不变）
  ok(wb.length === 3 && cur.length === 1 && cur[0].ver === 3 && wb.slice(0, 2).every(b => b.superseded && b.supersededAt && b.supersededBy && /重传/.test(b.supersededWhy)), '★ 9-1 三版都在；前两版标作废（时间、谁、原因），只有第 3 版当前有效');
  ok(/\/head-v1$/.test(wb[0].head[0]) && /\/head-v2$/.test(wb[1].head[0]), '9-2 第 1、2 版 fileID 原样保留');
  as('o-ga'); r = await api.main({ action: 'qCustStockDoc', id: 'cs_1' });
  const g9 = JSON.stringify(r.data || {});
  ok(r.ok && g9.indexOf('cloud://head-v3') >= 0 && g9.indexOf('head-v1') < 0 && g9.indexOf('head-v2') < 0 && g9.indexOf('tail-v2') < 0, '★ 9-3 / 9-d 客户：只有第 3 版车头车尾，作废版 fileID 从不下发');
  as('o-w'); r = await api.main({ action: 'qWenxiTasks' });
  const t9 = ((r.data || []).find(x => x._id === 'cs_cs_1') || {}).trucks || [];
  ok(r.ok && t9[0] && /\/head-v3$/.test(t9[0].head[0]) && t9[0].done === true, '9-4 闻喜库任务：第 3 版，done 按当前有效版');
  as('o-k'); r = await api.main({ action: 'confirmCustStock', id: 'cs_1', zone: 'A1' });
  ok(r.ok && J().confirmedOnVer === 3, '9-6 库管确认记下依据的是第 ' + J().confirmedOnVer + ' 版');
  global.wx.setStorageSync('user_role', 'keeper');
  const pk9 = mkPage('pages/detail/index.js', await H('o-k'));
  pk9.onLoad({ cs: 'cs_1' }); pk9.onShow(); await flush(); await flush(); await flush();
  ok(((pk9.data.cs || {}).photoHist || []).map(h => h.ver).join(',') === '1,2' && (/\/head-v3$/.test(pk9.data.cs.photoGroups[2].urls[0])), '9-5 库管详情：当前第 3 版四组；第 1、2 版在「历史版本」');
  // 9-7 老数据没有标记字段：最后一条 = 当前有效
  S.customer_stock_jobs[0].wenxiBills = [BILL('old1'), BILL('old2')];
  as('o-ga'); r = await api.main({ action: 'qCustStockDoc', id: 'cs_1' });
  ok(JSON.stringify(r.data).indexOf('head-old2') >= 0 && JSON.stringify(r.data).indexOf('head-old1') < 0, '9-7 老数据没标记：按最后一条读');
  // 9-8 两次同时到
  Object.assign(J(), { status: 'wenxi_pending', wenxiBills: [] });
  const [a1, a2] = await Promise.all([up('c1'), up('c2')]);
  ok([a1, a2].filter(x => x.ok).length === 1 && (J().wenxiBills || []).filter(b => !b.superseded).length === 1, '9-8 两次同时到：只成一次，仍只有 1 条当前有效');

  console.log('\n审核插件 · D9 领导只列待审批入库（1.7 U9）');
  seed();
  S.users.push(U('bb', 'boss', { orgUnit: '电商分公司' }));
  S.customer_stock_jobs = [
    { _id: 'j1', code: 'KC-1', direction: 'in', status: 'pending_approval', customerOpenid: 'o-ga', companyKey: A, company: A, rows: [], logs: [], createTime: new Date() },
    { _id: 'j2', code: 'KC-2', direction: 'out', status: 'keeper_export', customerOpenid: 'o-ga', companyKey: A, company: A, rows: [], logs: [], createTime: new Date() },
    { _id: 'j3', code: 'KC-3', direction: 'in', status: 'completed', customerOpenid: 'o-ga', companyKey: A, company: A, rows: [], logs: [], createTime: new Date() },
    { _id: 'j4', code: 'KC-4', direction: 'in', status: 'pending_approval', customerOpenid: 'o-ga', companyKey: A, company: A, orgUnit: '电商分公司', rows: [], logs: [], createTime: new Date() }];
  as('o-b'); r = await api.main({ action: 'custStockList' });
  ok(r.ok && (r.data.jobs || []).map(j => j._id).sort().join(',') === 'j1,j4', '★ 公司领导：只列待审批的入库（' + (r.data.jobs || []).map(j => j._id).join(',') + '），出库、已完成都不列');
  as('o-bb'); r = await api.main({ action: 'custStockList' });
  ok(r.ok && (r.data.jobs || []).length === 0, '★ 分公司领导：一张不给（哪怕单上写了本单位 电商分公司）');
  as('o-bb'); r = await api.main({ action: 'qCustStockDoc', id: 'j4' });
  ok(!r.ok && r.msg === '无权限或不存在', '★ 分公司领导按单号直查：「' + r.msg + '」');
  as('o-bb'); r = await api.main({ action: 'qCustStockDoc', id: 'nope' });
  ok(!r.ok && r.msg === '无权限或不存在', '　查不存在的：同一句');
  as('o-k'); r = await api.main({ action: 'custStockList' });
  ok(r.ok && (r.data.jobs || []).length === 4, '　库管照旧看全部');

  console.log('\n五、C10（部分）计划「申请作废」并进「申请撤回」；跳转栈满清栈');
  {
    const PJ = R('pages/plan/index.js');
    ok(/itemList: \['申请修改', '申请撤回'\]/.test(PJ) && /PA\.applyWithdraw\(p, this\._actHost\(\)\)/.test(PJ) && !/申请作废|askVoid/.test(PJ.replace(/\/\/[^\n]*/g, '')), '★ 10-5 / 10-6 计划 ActionSheet：「申请修改」「申请撤回」，没有「申请作废」（撤回走 applyPlanWithdraw 同一个函数）');
    const G = require('../miniprogram/utils/go.js');
    const calls = []; const sv = { nt: global.wx.navigateTo, rt: global.wx.redirectTo };
    global.wx.navigateTo = o2 => { calls.push('nav'); o2.fail && o2.fail({ errMsg: 'navigateTo:fail webview count limit exceed' }); };
    global.wx.redirectTo = o2 => { calls.push('redirectTo:' + o2.url); };
    G.go('navigateTo', '/pages/detail/index?plan=P1', { what: '单据详情', hard: true });
    global.wx.navigateTo = sv.nt; global.wx.redirectTo = sv.rt;
    ok(calls.join(',') === 'nav,redirectTo:/pages/detail/index?plan=P1', '页面栈满 navigateTo 失败：redirectTo 同一页（审核定，不用 reLaunch，和 R10 冲突）（' + calls.join(',') + '）');
    const MJ = R('pages/myplan/index.js');
    ok(!/wx\.navigateTo\(|wx\.reLaunch\(/.test(MJ.replace(/\/\/[^\n]*/g, '')), 'myplan 不再直接 navigateTo / reLaunch，一律走 go.js');
  }

  console.log(bad ? ('\n❌ d232 有 ' + bad + ' 处不对') : '\n✅ d232 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
