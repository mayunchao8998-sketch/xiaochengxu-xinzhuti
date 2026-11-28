// d164 · 客户看「计划版」详情（2026-09-23 待办 3.3，审核定 A + 规格-统一详情页模板 §六之三）
// 审核三条断言：客户开别家公司计划被拒；客户开 detail?id=出库单被拒（页面不调 qOrderDoc、服务端照旧拒）；
// 客户计划版页面字段里查不到单价 / 成本 / 内部人名。另：已出单也不跳出库单、计划 vs 实发件数、等谁只写岗位、无操作区。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(res => setTimeout(res, 40));
const R = p => fs.readFileSync(path.join(__dirname, '..', 'miniprogram', p), 'utf8');
const INTERNAL = ['马超', '姚旭升', '承岳库房'];   // 业务经理姓名单独看（他是客户的对接人，§六之三 允许出现在⑤）

async function openDetail(who, q) {
  const calls = [];
  global.wx.setStorageSync('user_role', 'guest');
  as(who); const me = (await api.main({ action: 'me' })).data.user;
  const pg = mkPage('pages/detail/index.js', { me: me, modal() {}, alert() {},
    call: async (action, data) => { calls.push(action); as(who); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  global.wx.navigateTo = () => {}; global.wx.redirectTo = () => {};
  pg.onLoad(q); pg.onShow(); await flush(); await flush(); await flush();
  pg._calls = calls;
  return pg;
}

(async () => {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'u-k', _openid: 'o-k', name: '姚旭升', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '杨晓锋', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-b', _openid: 'o-b', name: '马超', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'u-w', _openid: 'o-w', name: '承岳库房', role: 'wenxi', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '张客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司', companyRole: 'owner' },
    { _id: 'u-g2', _openid: 'o-g2', name: '李别家', role: 'guest', status: 'active', phoneVerified: true, company: '运城别家建材有限公司', companyKey: '运城别家建材有限公司', companyRole: 'owner' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none', items: [{ spec: 'Φ14×9000', pieces: 28, weight: 72.884, costPrice: 3050 }], totalWeight: 72.884, logs: [] }];
  S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  // 客户提的计划，业务经理已确认报领导（带内部报价）
  S.plans = [{ _id: 'pA', _openid: 'o-g', customerOpenid: 'o-g', status: 'pending', schemeCode: 'JH-A-1', customerName: '山西立昂钢铁有限公司',
    companyKey: '山西立昂钢铁有限公司', projectName: '项目', address: '山西省运城市闻喜县', planDate: '2026-09-22', salesOpenid: 'o-s', salesManager: '杨晓锋',
    truckNo: '晋LA0446', driver: '袁艳', driverPhone: '13850000011', driverIdNo: '142522199001010011',
    rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }], totalWeight: 23.427,
    reviewBy: '马超', logs: [{ t: new Date(), by: '杨晓锋', byRole: 'sales', act: '确认报领导', note: '内部：这家账期紧' }], createTime: new Date() }];
  console.log('\n【d164】客户看计划版详情');

  console.log('\n① 页面闸：客户能进 detail；app.js 放行');
  ok(/GUEST_SUB = \[[^\]]*'pages\/detail\/index'/.test(R('app.js')), 'app.js GUEST_SUB 放 detail');
  ok(/class="fulldoc"[^>]*catchtap="openFullDoc"/.test(R('pages/myplan/index.wxml')) && /detail\/index\?plan=' \+ id \+ '&from=myplan'/.test(R('pages/myplan/index.js')), 'myplan 展开区最底「查看完整单据 ›」进 detail?plan=');

  console.log('\n② 审核断言一：客户开别家公司计划被拒');
  const other = await call('o-g2', { action: 'qPlanDoc', id: 'pA' });
  ok(!other.ok, '别家公司客户 qPlanDoc：拒（' + (other.msg || '') + '）');

  console.log('\n③ 审核断言二：客户开 detail?id=出库单被拒');
  await call('o-b', { action: 'reviewPlan', id: 'pA', pass: true });
  await call('o-k', { action: 'markPlanExported', id: 'pA', truck: '晋LA0446', driver: '袁艳' });
  const O = S.orders.find(o => o.mode === 'out');
  await call('o-w', { action: 'uploadWenxiBill', id: O._id, bill: ['f1'], stamp: ['f2'], head: ['f3'], tail: ['f4'], pieces: [{ spec: 'Φ14×9000', pieces: 8 }] });
  const srv = await call('o-g', { action: 'qOrderDoc', id: O._id });
  ok(!srv.ok, '服务端 qOrderDoc 对客户照旧拒（' + (srv.msg || '') + '）');
  const pid = await openDetail('o-g', { id: O._id });
  ok(pid._calls.indexOf('qOrderDoc') < 0 && !pid.data.o && pid.data.denied === true && !pid.data.expired && pid.data.deniedParent === '/pages/myplan/index', '页面：客户带 ?id= 落无权块（不是过期），父页我的计划，不调 qOrderDoc、没有 o');   // 2026-09-27 审核 5ha

  console.log('\n④ 已出单：客户 ?plan= 仍是计划版，不跳出库单');
  const pg = await openDetail('o-g', { plan: 'pA' });
  ok(pg._calls.indexOf('qOrderDoc') < 0 && pg.data.plan && !pg.data.o && pg.data.id === '', '只调 qPlanDoc，停在计划版（不跳出库单）');
  ok(pg.data.planTrucks[0].rows[0].pieces === 9 && pg.data.planTrucks[0].rows[0].act === '8', '⑥ 计划 9 件 vs 实发 8 件');
  ok((!pg.data.stRow.wait || /^待.+处理$/.test(pg.data.stRow.wait)) && INTERNAL.concat(['杨晓锋']).every(n => (pg.data.stRow.wait || '').indexOf(n) < 0), '② 等谁只写岗位（' + (pg.data.stRow.wait || '无') + '）');
  ok(pg.data.logs.length > 0 && pg.data.logs.every(l => /^状态 /.test(l.act)), '⑧ 只列状态变化');
  ok(pg.data.logs.every(l => INTERNAL.indexOf(l.by) < 0 && l.by !== '杨晓锋'), '⑧ 经办写岗位不写人名（' + pg.data.logs.map(l => l.by).join('、') + '）');

  console.log('\n⑤ 审核断言三：字段里查不到单价 / 成本 / 内部人名');
  const doc = await call('o-g', { action: 'qPlanDoc', id: 'pA' });
  const raw = JSON.stringify(doc.data.plan);
  ok(!/quotePrice|salePrice|costPrice|saleAmount|costAmount|3200|3050/.test(raw), '服务端下发：没有单价 / 金额 / 成本');
  ok(INTERNAL.every(n => raw.indexOf(n) < 0), '服务端下发：没有领导 / 库管 / 闻喜库人名');
  ok(!/orderIds|salesOpenid|logs|driverIdNo|driverPhone|这家账期紧/.test(raw), '服务端下发：没有出库单 id、归属账号、操作记录、司机证件电话、内部批注');
  const pageRaw = JSON.stringify(pg.data);
  ok(!/3200|3050|这家账期紧/.test(pageRaw) && INTERNAL.every(n => pageRaw.indexOf(n) < 0), '页面数据：没有单价 / 成本 / 内部人名 / 批注');
  ok(pg.data.plan.sales === '杨晓锋', '⑤ 业务经理姓名保留（他的对接人，审核已确认）');

  console.log('\n⑤-2 等谁只写岗位（有人在等的两种态）');
  S.plans.push({ _id: 'pB', _openid: 'o-g', customerOpenid: 'o-g', status: 'pending', schemeCode: 'JH-A-2', customerName: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司',
    salesOpenid: 'o-s', salesManager: '杨晓锋', rows: [{ spec: 'Φ14×9000', pieces: 3, weight: 7.809, quotePrice: 3200 }], totalWeight: 7.809,
    stCode: 'pending_approval', stPrev: 'to_submit', stAt: new Date(), stBy: '杨晓锋', stByRole: 'sales', stReason: '内部：先压一压',
    stHist: [{ from: 'to_submit', to: 'pending_approval', at: new Date(), by: '杨晓锋', role: 'sales', reason: '内部：先压一压' }], logs: [], createTime: new Date() });
  S.plans.push({ _id: 'pC', _openid: 'o-g', customerOpenid: 'o-g', status: 'customer_submitted', schemeCode: 'JH-A-3', customerName: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司',
    salesOpenid: 'o-s', salesManager: '杨晓锋', rows: [{ spec: 'Φ14×9000', pieces: 3, weight: 7.809, quotePrice: 3100 }], totalWeight: 7.809, logs: [], createTime: new Date() });
  const pb = await openDetail('o-g', { plan: 'pB' });
  ok(pb.data.stRow.wait === '待领导处理', '待审批：「待领导处理」（' + pb.data.stRow.wait + '）');
  ok(!/先压一压/.test(JSON.stringify(pb.data)) && pb.data.logs.every(l => l.by === '业务经理' && !l.note), '内部原因不给客户；经办写「业务经理」不写姓名');
  const pc = await openDetail('o-g', { plan: 'pC' });
  ok(pc.data.stRow.wait === '待业务经理处理', '待业务经理确认：「待业务经理处理」不带姓名（' + pc.data.stRow.wait + '）');
  ok(!/3100/.test(JSON.stringify(pc.data)), '客户自己待确认时填的单价，计划版也不出');
  // 同一份 stateView：客户存货列表的 st 对客户也只到岗位
  S.customer_stock_jobs = [{ _id: 'cs1', customerOpenid: 'o-g', status: 'keeper_confirm', currentRole: 'keeper', createTime: new Date(),
    stCode: 'keeper_confirm', stBy: '承岳库房', stByRole: 'wenxi', stAt: new Date(), stHist: [{ from: 'wenxi_pending', to: 'keeper_confirm', at: new Date(), by: '姚旭升', role: 'keeper', reason: '内部' }] }];
  const csl = await call('o-g', { action: 'custStockList' });
  const cst = JSON.stringify(csl.data.jobs.map(j => j.st));
  ok(csl.ok && INTERNAL.every(n => cst.indexOf(n) < 0) && cst.indexOf('内部') < 0, '客户存货列表 st：没有库管/闻喜库人名、没有内部原因（3.2 同源漏洞一并补）');
  // 审核定：custStockList 客户分支白名单——递归查返回里任何内部账号的姓名 / openid
  S.customer_stock_jobs[0] = Object.assign(S.customer_stock_jobs[0], { code: 'KC-1', direction: 'in', company: '山西立昂钢铁有限公司', truck: '晋LA0446',
    rows: [{ spec: 'Φ14×9000', pieces: 9, weight: 23.427, price: 3200 }], reviewBy: '马超', reviewByOpenid: 'o-b', exportBy: '姚旭升', confirmBy: '姚旭升',
    wxUploadBy: '承岳库房', wenxiBills: [{ by: '承岳库房', files: ['cloud://x'] }], note: '内部：这家要盯', logs: [{ by: '马超', act: '审批' }] });
  const csl2 = await call('o-g', { action: 'custStockList' });
  const bad2 = [];
  (function walk(v, at) {
    if (v === null || v === undefined) return;
    if (typeof v === 'string') { INTERNAL.concat(['o-k', 'o-b', 'o-s', 'o-w', '杨晓锋']).forEach(n => { if (v.indexOf(n) >= 0) bad2.push(at + '=' + v); }); return; }
    if (typeof v === 'object') Object.keys(v).forEach(k => walk(v[k], at + '.' + k));
  })(csl2.data, 'data');
  ok(csl2.ok && bad2.length === 0, '客户取 custStockList：递归查不到任何内部账号姓名 / openid' + (bad2.length ? '（' + bad2.join('；') + '）' : ''));
  ok(csl2.data.jobs[0].code === 'KC-1' && csl2.data.jobs[0].rows[0].pieces === 9 && !('price' in csl2.data.jobs[0].rows[0]) && !('wenxiBills' in csl2.data.jobs[0]), '白名单：页面要的在，价格和库房凭证不在');

  console.log('\n⑤-3 第三类·锁货锁价：④ 锁了几天，库存费不给客户');
  S.plans.push({ _id: 'pL', _openid: 'o-g', customerOpenid: 'o-g', status: 'locked', lockMode: true, schemeCode: 'JH-L-1', customerName: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司',
    salesOpenid: 'o-s', salesManager: '杨晓锋', truckNo: '晋LA0446', driver: '袁艳', rows: [{ spec: 'Φ14×9000', pieces: 4, weight: 10, quotePrice: 3200 }], totalWeight: 10,
    lockedTime: new Date(Date.now() - 4 * 86400000 - 3600000), logs: [], createTime: new Date() });
  const pl = await openDetail('o-g', { plan: 'pL' });
  // 2026-09-26 用户令（审核 5cs 第 72 条）：锁货锁价取消 3 天期限——锁满 4 天只写「已锁 4 天」，不再警示
  ok(pl.data.plan.lock && pl.data.plan.lockInfo && !pl.data.plan.lockInfo.overdue && pl.data.plan.lockInfo.text === '已锁 4 天' && !/3 天|自动退回/.test(JSON.stringify(pl.data.plan.lockInfo)), '客户：锁满 4 天 →「已锁 4 天」，不再说「满 3 天自动退回」（用户 09-26 令）');
  ok(pl.data.plan.lockInfo.fee === '' && !/库存费|18 元/.test(JSON.stringify(pl.data)), '客户：看不到库存费（钱）');
  const bm = (await (async () => { as('o-b'); return (await api.main({ action: 'me' })).data.user; })());
  const pgB = mkPage('pages/detail/index.js', { me: bm, modal() {}, alert() {},
    call: async (action, data) => { as('o-b'); const x = await api.main(Object.assign({ action }, data || {})); if (!x.ok) throw new Error(x.msg); return x.data; } });
  global.wx.setStorageSync('user_role', 'boss');
  pgB.onLoad({ plan: 'pL' }); pgB.onShow(); await flush(); await flush();
  ok(pgB.data.plan.lockInfo && pgB.data.plan.lockInfo.fee === '库存费已累计 18 元（按每吨每天 0.45 元计）', '领导：库存费 0.45×10 吨×4 天 = 18 元（同提货页算法）');
  pgB.openCar({ currentTarget: { dataset: { list: 'plan', ci: 0 } } });
  ok(pgB.data.carOpen && pgB.data.carSheet.planMode && pgB.data.carSheet.truck === '晋LA0446' && pgB.data.carSheet.rows[0].w === '10.000', '计划里的车：点车牌本页半屏看货（没有盖章单 / 核实那一行）');

  console.log('\n⑥ 无操作区');
  const W = R('pages/detail/index.wxml');
  // 2026-10-05 终版合并期望值改：wv4 V2 换皮给页面外层加了 v2 类（class="page v2"），按正则找计划版起点；找不到就报红（-1 不再静默切出整份）
  const pvAt = W.search(/<view class="(v12 )?page( v2)?( \{\{lite \? 'lite' : ''\}\})?" wx:if="\{\{ready && plan && !o\}\}">/);   // 10-05 修件 依据：详情 B 版根补 v12 标记类＋lite（派活三「B/C/D 根补 v12＋lite」），仍锚定同一 wx:if 条件
  ok(pvAt >= 0, '找到计划版外层');
  const pv0 = W.slice(pvAt);
  const pv = pv0.slice(0, pv0.indexOf('<view class="page"', 10) > 0 ? pv0.indexOf('<view class="page"', 10) : pv0.length);   // 只看计划版这一段（后面还有结算单版、客户存货版）
  // 2026-09-23 待办 C1（规格-C1 §2.2）：计划版补了钉底栏，但按钮只来自服务端 acts（planPri / planSub），没有出库单那套主按钮和「更多」
  const pvb = pv.slice(0, pv.indexOf('</view>\n\n') > 0 ? pv.indexOf('<sheet') : pv.length);
  ok(!/doPrimary"|tapMoreBtn|bindtap="(approve|reject|claim)"/.test(pvb) && /wx:if="\{\{planPri \|\| planSub\}\}"/.test(pvb), '计划版钉底栏只按 acts 出（planPri / planSub），没有出库单的主按钮、「更多」');
  ok(!pg.data.stPri && !pg.data.moreBtn, '客户：无主按钮、无「更多」');

  console.log(bad ? ('\n❌ d164 有 ' + bad + ' 处不对') : '\n✅ d164 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
