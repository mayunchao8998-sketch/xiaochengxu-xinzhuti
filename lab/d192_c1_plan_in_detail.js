// d192 · 2026-09-23 待办 C1（规格-C1-计划审批进详情）：一笔业务一个主上下文——计划在详情里办，列表卡只留一颗高频动作
// ① 服务端 qPlanDoc：acts 取自权限表；review（合计 / 金额 / 付款 / 盈亏）和 short（库存缺口）**只给能批的人**——
//    业务经理、库管、客户的接口返回里就没有（不靠前端藏）；盈亏和审批列表卡前端算的是同一个数（planpl 同一份）
// ② 详情钉底栏按 acts 出按钮：领导 批准｜驳回、库存不够 退回改吨数｜驳回、撤回申请 同意撤回｜不同意；
//    业务经理 确认报领导（缺报价 → 填报价再报）｜退回客户；客户 撤回 / 申请撤回 / 撤回申请 / 改了重提 / 去提货；别人不出
// ③ 办完留在详情：领导在详情批准 → 不 navigateBack、状态就地变（出了提货单就接着看那张单）；退回改吨数 2 下、原因服务端写差额
// ④ 审批列表：卡只留摘要 + 批准 + 看详情；批完卡不消失，就地变「已批准 · 待库管导出」；和详情调的是同一个 utils/planActs.js
// ⑤ 改单申请就地批：qPendingReq 给能批的领导 acts + 改前改后；详情钉底栏「驳回 ｜ 批准修改」，批完申请落地
// ⑥ 权限表新四行（cancelMyPlan / applyPlanWithdraw / resubmitPlan / issuePickup）的 co / mine 范围：别家公司、别的业务经理不出
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const fs = require('fs');
const { load, S, as } = require('./load');
const { mkPage } = require('./mpload');
const api = load('cloudfunctions/api/index.js');
const MP = path.join(__dirname, '..', 'miniprogram');
const PT = require(path.join(MP, 'utils/permtable.js'));
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const call = async (who, ev) => { as(who); return api.main(ev); };
const flush = () => new Promise(r => setTimeout(r, 30));
const SPEC = 'Φ20×12000';
const ITEMS = [{ diameter: 20, category: '螺纹钢', mill: 3205, net: 3580, label: 'Φ20' }];

function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  S.users = [
    { _id: 'b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '公司领导' },
    { _id: 'k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 's', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 's2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true, orgUnit: '贸易分公司' },
    { _id: 'g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '演练客户', companyKey: '演练客户' },
    { _id: 'g2', _openid: 'o-g2', name: '别家', role: 'guest', status: 'active', phoneVerified: true, company: '别家公司', companyKey: '别家公司' }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-09-01', voided: false, items: [{ spec: SPEC, weight: 40, pieces: 0 }], totalWeight: 40 }];
  S.prices = [{ _id: 'P', date: '2026-08-27', spread: 103, createTime: '2026-08-27T01:00:00Z', items: ITEMS }];
  S.plans = []; S.requests = []; S.counters = []; S.oplogs = [];
}
function plan(id, status, extra) {
  const rows = [{ cat: '螺纹钢', spec: SPEC, grade: 'HRB400E', pieces: 10, weight: 20, quotePrice: 3300 }];
  const p = Object.assign({ _id: id, schemeCode: 'FA-' + id, status: status, _openid: 'o-g', salesOpenid: 'o-s', salesManager: '业务甲',
    customerName: '演练客户', projectName: '项目', address: '山西省运城市', planDate: '2026-09-23', delivery: 'self', payMode: 'credit',
    rows: rows, trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: rows }],
    totalWeight: 20, logs: [], createTime: new Date() }, extra || {});
  S.plans.push(p); return p;
}
const doc = async (who, id) => { const r = await call(who, { action: 'qPlanDoc', id: id }); return r.ok ? r.data.plan : { err: r.msg }; };

// 详情页真本：页面的云调用直接打到服务端（身份 = who），弹窗一律点「确定」（editable 的带 content）
function detailAs(who, q, modalContent) {
  const nav = [];
  const shown = [];
  const me = S.users.find(u => u._openid === who);
  const pg = mkPage('pages/detail/index.js', {
    me: Object.assign({}, me),
    call: async (action, data) => { as(who); const r = await api.main(Object.assign({ action: action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
    modal: o => { shown.push(o); if (o.success) o.success({ confirm: true, content: modalContent === undefined ? '' : modalContent }); },
    alert: (t, e) => { shown.push({ title: t, content: String(e && e.message || e) }); }
  });
  global.wx.navigateBack = () => nav.push('back');
  global.wx.navigateTo = o => nav.push(o.url);
  global.wx.reLaunch = o => nav.push('reLaunch ' + o.url);
  pg.okSign = t => { pg._ok = t; };
  // 新版确认在详情半屏，不再调用 wx.showModal。真开层后点击确认，仍走页面原回调。
  const openConfirm = pg.openActConfirm.bind(pg);
  pg.openActConfirm = (opt, done) => {
    shown.push(opt);
    openConfirm(opt, done);
    if (opt.editable) pg.onActConfirmInput({ detail: { value: modalContent === undefined ? '' : modalContent } });
    pg.submitActConfirm();
  };
  pg._role = me.role;
  pg.onLoad(q);
  pg._guest = me.role === 'guest';
  return { pg, nav, shown };
}

(async () => {
  console.log('\n【d192】C1 计划审批进详情');

  console.log('\n① qPlanDoc：acts 取自权限表；review / short 只给能批的人');
  seed();
  plan('p1', 'pending');
  let d = await doc('o-b', 'p1');
  ok(d.acts && d.acts.indexOf('reviewPlan') >= 0, '领导：acts 有 reviewPlan');
  ok(d.review && d.review.payText === '先货后款' && d.review.credit === true && d.review.amt === '66,000', '领导：review 合计 / 金额 / 付款（' + JSON.stringify(d.review && { amt: d.review.amt, pay: d.review.payText }) + '）');
  ok(d.review && d.review.pl && d.review.pl.has === true, '领导：本单盈亏小票算出来了');
  // 和审批列表卡前端算的是同一个数（planpl 同一份、同一批价和库存）
  const PL = require(path.join(MP, 'utils/planpl.js')), PR = require(path.join(MP, 'utils/price.js'));
  const bj = new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10);
  const want = PL.calcPL(S.plans[0], PR.expandPrices(S.prices), bj, PR.holdDaysOf(S.orders));
  ok(d.review && d.review.pl.grossText === want.grossText && d.review.pl.capText === want.capText, '盈亏与列表卡同一算法：毛利 ' + (d.review && d.review.pl.grossText) + ' = ' + want.grossText + '，资金成本 ' + want.capText);
  ok(!d.short, '库存够：没有 short');
  for (const [who, name] of [['o-s', '业务经理（名下）'], ['o-k', '库管'], ['o-g', '客户']]) {
    const x = await doc(who, 'p1');
    ok(!x.err && x.review === undefined && x.short === undefined && (x.acts || []).indexOf('reviewPlan') < 0, name + '：接口里没有 review / short，acts 没有 reviewPlan');
  }
  const gk = Object.keys(await doc('o-g', 'p1'));
  const G0 = '_id,schemeCode,status,customerName,projectName,address,planDate,totalWeight,lockMode,reviewNote,salesManager,truckNo,driver,rows,withdrawPending,lockedTime,st,trucks'.split(',');
  // 2026-09-27 72b ④（审核 5dg）：客户白名单加 lockExpired（历史到期单详情显示「锁价已到期」），只是个布尔
  // 2026-09-27 U5（第十一轮落实单；Codex E8）：再加 mo / diffs（本计划出库单上的转人工件）；读失败另带 diffErr——精确集合，不是「至少包含」
  const GX = 'acts,diffs,lockExpired,mo,nodeT,priceState,rev,tailProg,wdReq';   // 问773：加 nodeT（七节点时间，只有时间）；问776：加 tailProg（后三步走到哪，0～3 的状态数）；   // 2026-11-07 问734：priceState（待定价／待确认价，只是个状态词）客户要看得见才知道该补价
  ok(gk.filter(k => G0.indexOf(k) < 0).sort().join(',') === GX && gk.length === G0.length + 9, '客户白名单只多了 acts / rev / wdReq / lockExpired / mo / diffs / priceState / nodeT / tailProg 九个键（F12 加 rev；72b 加 lockExpired；U5 加 mo、diffs；问734 加 priceState）（多出：' + gk.filter(k => G0.indexOf(k) < 0).join(',') + '）');
  {
    const TR = '晋A12345';
    plan('p9', 'locked', { orderIds: ['ox9'] });
    S.orders.push({ _id: 'ox9', code: 'SJTH-内部-9', mode: 'out', planId: 'p9', truck: TR, date: '2026-09-23', voided: false, items: [{ spec: SPEC, weight: 20, pieces: 10 }], totalWeight: 20, salesOpenid: 'o-s', _openid: 'o-k' });
    S.diff_cases = [{ _id: 'cy_d192x', code: 'CY-D192X', bizType: 'order', bizId: 'ox9', bizCode: 'SJTH-内部-9', kind: '转人工', spec: '其他', status: 'open', handlerRole: 'keeper', handlerOpenid: 'o-k',
      companyKey: '演练客户', customerOpenid: 'o-g', sources: {}, events: [{ t: '开件', role: 'keeper', at: new Date() }], resultNote: '内部依据', createTime: new Date() }];
    const g9 = await doc('o-g', 'p9');
    const k9 = Object.keys(g9);
    ok(k9.filter(k => G0.indexOf(k) < 0).sort().join(',') === GX && k9.length === G0.length + 9, 'U5 有件时：客户键集合照旧是这九个多出来的（' + k9.filter(k => G0.indexOf(k) < 0).join(',') + '）');
    ok(Array.isArray(g9.mo) && g9.mo.length === 1 && g9.mo.every(m => Object.keys(m).sort().join(',') === 'i,t') && g9.mo[0].t === TR && !/ox9|SJTH/.test(JSON.stringify(g9.mo)), 'U5 mo 每项只有 i、t 两个键，不带出库单 id（' + JSON.stringify(g9.mo) + '）');
    as('o-g'); const dv = await api.main({ action: 'qDiffCase', id: 'cy_d192x' });   // 客户按编号看 = diffGuestView 输出 + bizCode（车号）
    const want = Object.keys(Object.assign({}, dv.data || {}, { bizCode: '' })).sort().join(',');
    ok(dv.ok && Array.isArray(g9.diffs) && g9.diffs.length === 1 && g9.diffs.every(d => Object.keys(d).sort().join(',') === want) && g9.diffs[0].bizCode === TR && !/ox9|SJTH|内部依据|o-k|openid/.test(JSON.stringify(g9.diffs)),
      'U5 diffs 每项键集合 = diffGuestView 输出 + bizCode，bizCode 是车号不是内部单号（' + (g9.diffs && g9.diffs[0] ? Object.keys(g9.diffs[0]).join(',') + ' / ' + g9.diffs[0].bizCode : JSON.stringify(g9.diffs)) + '）');
    S.__throwOn = { diff_cases: 'database request timeout (模拟)' };
    const ge = await doc('o-g', 'p9');
    S.__throwOn = null;
    const ke = Object.keys(ge);
    ok(ke.filter(k => G0.indexOf(k) < 0).sort().join(',') === 'acts,diffErr,diffs,lockExpired,mo,nodeT,priceState,rev,tailProg,wdReq' && ke.length === G0.length + 10 && ge.diffErr === true && ge.diffs.length === 0, 'U5 差异读失败：只多一个 diffErr（' + ke.filter(k => G0.indexOf(k) < 0).join(',') + '）');
    S.plans = S.plans.filter(p => p._id !== 'p9'); S.orders = S.orders.filter(o => o._id !== 'ox9'); S.diff_cases = [];
  }

  console.log('\n② 库存不够：short 和 B4 退回同一个函数');
  S.plans.push({ _id: 'lk', schemeCode: 'LK', status: 'locked', rows: [{ spec: SPEC, weight: 25 }], totalWeight: 25, _openid: 'o-g' });   // 已锁 25，可用 15 < 20
  d = await doc('o-b', 'p1');
  ok(/^Φ20×12000 差 5\.000 吨（可用 15\.000 吨）$/.test(d.short || ''), '领导：short = ' + d.short);

  console.log('\n③ 详情钉底栏：领导　库存不够 → 「退回改吨数」2 下，留在本页');
  let t = detailAs('o-b', { plan: 'p1' }, '先提 15 吨');
  t.pg.load(); await flush();
  ok(t.pg.data.planPri && t.pg.data.planPri.label === '退回改吨数' && t.pg.data.planSub && t.pg.data.planSub.label === '驳回', '主按钮「退回改吨数」、次按钮「驳回」');
  ok(t.pg.data.plan && t.pg.data.plan.short && t.pg.data.plan.review && t.pg.data.plan.review.pl.has, '横幅 short、审批要看的 review 都在页面数据里');
  t.pg.doPlanPrimary(); await flush();
  const p1 = S.plans.find(p => p._id === 'p1');
  ok(p1.status === 'rejected' && /^库存不足：Φ20×12000 差 5\.000 吨（可用 15\.000 吨）。改吨数后重新提交　领导补充：先提 15 吨$/.test(p1.reviewNote), '一次确认就退回，原因服务端写差额：' + p1.reviewNote);
  ok(t.shown.length === 1 && t.nav.length === 0, '只弹了 1 个框（2 下），没跳走：弹框 ' + t.shown.length + '、跳转 ' + JSON.stringify(t.nav));
  ok(t.pg.data.planPri === null && t.pg.data.planSub === null && t.pg._ok === '已退回', '就地刷新：领导的按钮没了，对勾「' + t.pg._ok + '」');

  console.log('\n④ 客户　已退回 → 「改了重提」进提计划页（带 from=detail，改完回详情）');
  t = detailAs('o-g', { plan: 'p1' });
  t.pg.load(); await flush();
  ok(t.pg.data.planPri && t.pg.data.planPri.label === '改了重提' && !t.pg.data.planSub, '客户：主按钮「改了重提」');
  t.pg.doPlanPrimary();
  ok(t.nav[0] === '/pages/plan/index?edit=p1&mode=resubmit&from=detail', '跳 ' + t.nav[0]);
  t = detailAs('o-g2', { plan: 'p1' }); t.pg.load(); await flush();
  ok(t.pg.data.denied === true && !t.pg.data.plan && !t.pg.data.planPri && !t.pg.data.planSub, '别家公司客户：落无权块，plan / planPri / planSub 都没取到');   // 2026-09-27 审核 5ha

  console.log('\n⑤ 领导　库存够 → 批准：留在详情，接着看那张提货单');
  S.plans = S.plans.filter(p => p._id !== 'lk');
  plan('p2', 'pending', { payMode: 'prepay', trucks: undefined });
  t = detailAs('o-b', { plan: 'p2' });
  t.pg.load(); await flush();
  ok(t.pg.data.planPri && t.pg.data.planPri.label === '批准' && t.pg.data.planSub.label === '驳回', '主按钮「批准」、次按钮「驳回」');
  t.pg.doPlanPrimary(); await flush(); await flush();
  const p2 = S.plans.find(p => p._id === 'p2');
  ok(p2.status === 'approved' && p2.orderId, '批准落库，建了提货单 ' + p2.code);
  ok(t.shown[0] && /^批准 FA-p2　20\.000 吨？$/.test(t.shown[0].title) && (t.shown[0].content || '').split('\n').filter(Boolean).every(l => /^(本单 FIFO 毛利|批准后余预付) \S+ 元$/.test(l)), '确认弹窗标题「' + (t.shown[0] && t.shown[0].title) + '」，不写解释句');   // 2026-10-25 问108-10：内容只许是毛利／余预付两行数据，不许有解释句
  ok(t.nav.length === 0 && String(t.pg.data.id) === String(p2.orderId), '没跳走，同一页接着看这张计划出的提货单（一笔业务一页走到底）');
  ok(/^已批准　/.test(t.pg._ok || ''), '对勾：' + t.pg._ok);

  console.log('\n⑥ 业务经理　待确认');
  plan('p3', 'customer_submitted', { salesOpenid: '' });
  t = detailAs('o-s', { plan: 'p3' }); t.pg.load(); await flush();
  ok(t.pg.data.planPri.label === '确认报领导' && t.pg.data.planSub.label === '退回客户', '确认报领导 ｜ 退回客户');
  S.plans.find(p => p._id === 'p3').rows[0].quotePrice = 0; S.plans.find(p => p._id === 'p3').trucks[0].rows[0].quotePrice = 0;
  t = detailAs('o-s', { plan: 'p3' }); t.pg.load(); await flush();
  ok(t.pg.data.planPri.label === '填报价再报', '报价没填齐：主按钮变「填报价再报」');
  t.pg.doPlanPrimary();
  ok(t.nav[0] === '/pages/plan/index?edit=p3&mode=confirm&from=detail', '跳 ' + t.nav[0]);
  t = detailAs('o-g', { plan: 'p3' }); t.pg.load(); await flush();
  ok(!t.pg.data.planPri && t.pg.data.planSub && t.pg.data.planSub.label === '撤回', '客户（待业务经理确认）：只有次按钮「撤回」');
  t.pg.tapPlanSub(); await flush();
  ok(S.plans.find(p => p._id === 'p3').status === 'canceled' && t.nav.length === 0, '撤回落库，留在本页');
  t = detailAs('o-k', { plan: 'p2x' });
  S.plans.push(Object.assign({}, S.plans.find(p => p._id === 'p3'), { _id: 'p2x', status: 'pending' }));
  t.pg.load(); await flush();
  ok(!t.pg.data.planPri && !t.pg.data.planSub, '库管看待审批的计划：不出按钮（不是当前处理人）');

  console.log('\n⑦ 客户　待审批 → 申请撤回；已申请 → 撤回申请；领导 → 同意撤回 ｜ 不同意');
  plan('p4', 'pending');
  t = detailAs('o-g', { plan: 'p4' }, '不要了'); t.pg.load(); await flush();
  ok(!t.pg.data.planPri && t.pg.data.planSub.label === '申请撤回', '客户：次按钮「申请撤回」');
  t.pg.tapPlanSub(); await flush();
  const wq = S.requests.find(q => q.planId === 'p4' && q.status === 'pending');
  ok(!!wq && t.pg.data.planSub && t.pg.data.planSub.label === '撤回申请' && t.pg.data.plan.withdrawPending && t.pg.data.plan.wdMine, '申请提交，就地变「撤回申请」+ 横幅（出路句指本页）');
  d = await doc('o-g', 'p4');
  ok(d.wdReq && !d.wdReq.reason && !d.wdReq.by, '客户那份 wdReq 不带原因和提交人');
  t = detailAs('o-b', { plan: 'p4' }); t.pg.load(); await flush();
  ok(t.pg.data.planPri.label === '同意撤回' && t.pg.data.planSub.label === '不同意' && t.pg.data.plan.wdReason === '不要了', '领导：同意撤回 ｜ 不同意（看得到原因「' + t.pg.data.plan.wdReason + '」）');
  t = detailAs('o-g', { plan: 'p4' }); t.pg.load(); await flush();
  t.pg.tapPlanSub(); await flush();
  ok(S.requests.find(q => q._id === wq._id).status === 'canceled' && t.pg.data.planSub.label === '申请撤回', '客户点「撤回申请」：申请撤掉，按钮回到「申请撤回」');

  console.log('\n⑧ 客户　锁货 → 去提货 ｜ 申请撤回');
  plan('p5', 'locked', { lockMode: true });
  t = detailAs('o-g', { plan: 'p5' }); t.pg.load(); await flush();
  ok(t.pg.data.planPri.label === '去提货' && t.pg.data.planSub.label === '申请撤回', '去提货 ｜ 申请撤回');
  t = detailAs('o-g2', { plan: 'p5' }); t.pg.load(); await flush();
  ok(!t.pg.data.planPri, '别家公司：没有按钮');

  console.log('\n⑨ 权限表新四行的范围（co / mine）');
  const P = id => S.plans.find(p => p._id === id);
  const me = id => Object.assign({}, S.users.find(u => u._openid === id), { _coIds: id === 'o-g' ? ['o-g'] : undefined });
  ok(PT.can(me('o-g'), 'plan', P('p5'), 'issuePickup') && !PT.can(me('o-g2'), 'plan', P('p5'), 'issuePickup'), 'issuePickup：本公司能、别家不能');
  ok(PT.can(me('o-s'), 'plan', P('p5'), 'issuePickup') && !PT.can(me('o-s2'), 'plan', P('p5'), 'issuePickup'), 'issuePickup：名下业务经理能、别的业务经理不能');
  ok(!PT.can(me('o-g'), 'plan', P('p4'), 'issuePickup'), 'issuePickup：不是锁货单不能（when isLocked）');
  ok(!PT.can(me('o-g'), 'plan', Object.assign({}, P('p4'), { withdrawPending: true }), 'applyPlanWithdraw')
    && !PT.can(me('o-g'), 'plan', Object.assign({}, P('p4'), { saleSettled: true }), 'applyPlanWithdraw'), 'applyPlanWithdraw：已有待批申请 / 已开结算不出（when noWithdrawReq）');

  console.log('\n⑩ 审批列表：卡只留摘要 + 批准；办完卡当场移出「待审」，说「已转到已处理」（2026-09-23 审核定，改规格-C1 第 70 行）');
  plan('p6', 'pending', { payMode: 'prepay', trucks: undefined });
  // 问1009／1010：待批页已壳化，logic.js 改成工厂（module.exports = function () { return {…}; }），演练把它改回 Page({…}) 照旧载入
  const lp = mkPage('pages/planapprove/logic.js', {
    srcReplace: [{ from: 'module.exports = function () { return {', to: 'Page((function () { return {' }, { from: '  onCardAction() {}\n}; };', to: '  onCardAction() {}\n}; })());' }],
    call: async (action, data) => { as('o-b'); const r = await api.main(Object.assign({ action: action }, data || {})); if (!r.ok) throw new Error(r.msg); return r.data; },
    modal: o => { if (o.success) o.success({ confirm: true, content: '' }); },
    alert: (t2, e) => console.log('    （列表页弹：' + t2 + ' ' + String(e && e.message || e) + '）')
  });
  lp.okSign = t2 => { lp._ok = t2; };
  // 先验并发那条路：列表上点批准时库存已被别人扣光（p2 出库 20 + p5 锁 20 = 40）→ 照旧弹「库存不够 → 退回」（B4 offerReturn 原样）
  plan('p7', 'pending', { payMode: 'prepay', trucks: undefined });
  lp.onLoad({}); await new Promise(r => lp.load(r));
  lp.approve({ currentTarget: { dataset: { p: lp.data.list.findIndex(x => x._id === 'p7') } } }); await flush(); await flush();
  ok(S.plans.find(p => p._id === 'p7').status === 'rejected' && /^库存不足：/.test(S.plans.find(p => p._id === 'p7').reviewNote), '库存被扣光时列表批准 → 弹退回 → 退回落库（原因服务端写差额）');
  ok(!lp.data.list.some(x => x._id === 'p7') && /已转到已处理$/.test(lp._ok || '') && !/^已批准/.test(lp._ok || ''), '那张卡当场移出待审；对勾写真实结果 + 「已转到已处理」（' + lp._ok + '），不是「已批准」');
  S.orders.push({ _id: 'in2', code: 'RK-2', mode: 'in', date: '2026-09-10', voided: false, items: [{ spec: SPEC, weight: 40, pieces: 0 }], totalWeight: 40 });
  lp.onPullDownRefresh(); await flush(); await flush();
  const i6 = lp.data.list.findIndex(x => x._id === 'p6');
  ok(i6 >= 0 && lp.data.list[i6].pl.has && lp.data.list[i6].canReview, '卡上有毛利一行、能批');
  lp.approve({ currentTarget: { dataset: { p: i6 } } }); await flush(); await flush();
  const c6 = lp.data.list.find(x => x._id === 'p6');
  ok(S.plans.find(p => p._id === 'p6').status === 'approved', '批准落库（' + S.plans.find(p => p._id === 'p6').status + '　' + lp._ok + '）');
  ok(!c6 && lp.data.done.some(h => h._id === 'p6'), '★ 不下拉：卡当场移出「待审」、已在「已处理」里');
  ok(/^已批准.*　已转到已处理$/.test(lp._ok || ''), '对勾下面一句「' + lp._ok + '」');
  const PJ = fs.readFileSync(path.join(MP, 'pages/planapprove/logic.js'), 'utf8');
  ok(!/_donePlan|_doneWd/.test(PJ), '原地留卡的旧逻辑拆干净了');
  const SJ = fs.readFileSync(path.join(MP, 'pages/salesplan/index.js'), 'utf8'), AJ = fs.readFileSync(path.join(MP, 'pages/approve/index.js'), 'utf8');
  ok(!/_donePool/.test(SJ) && /已转到已处理/.test(SJ) && /已转到已处理/.test(AJ), '业务经理计划池 / 审批页同一口径（客户存货页已撤）');
  const wx1 = fs.readFileSync(path.join(MP, 'components/pg-approve/index.wxml'), 'utf8');
  ok(!/class="slip"/.test(wx1) && !/creditnote/.test(wx1) && !/nodecard/.test(wx1) && !/bindtap="reject"/.test(wx1), '列表卡上没有小票 / 进度条 / 按未回款句 / 驳回');
  const same = ['planapprove', 'salesplan', 'myplan', 'detail'].every(pn => /utils\/planActs\.js/.test(fs.readFileSync(path.join(MP, 'pages', pn, pn === 'planapprove' ? 'logic.js' : 'index.js'), 'utf8')));   // 问1009／1010：待批页壳化，planActs 引用挪进 logic.js
  ok(same, '审批 / 业务经理 / 我的计划 / 详情 四页都用同一个 utils/planActs.js');

  console.log('\n⑪ 改单申请就地批');
  S.orders.push({ _id: 'o9', code: 'SJTH-9', mode: 'out', date: '2026-09-20', truck: '晋A99999', driver: '老王', party: '演练客户', salesOpenid: 'o-s', voided: false,
    items: [{ spec: SPEC, weight: 10, pieces: 5 }], totalWeight: 10, logs: [] });
  S.requests.push({ _id: 'rq9', orderId: 'o9', kind: 'order', type: 'edit', status: 'pending', _openid: 'o-k', byName: '库管', reason: '司机写错',
    changes: { fields: { driver: '老李' } }, diffs: [{ label: '司机', from: '老王', to: '老李' }], signers: [{ openid: 'o-b', name: '领导' }], signed: [] });
  let r = await call('o-b', { action: 'qPendingReq', id: 'o9' });
  ok(r.ok && (r.data.pendingReq.acts || []).indexOf('reviewRequest') >= 0 && r.data.pendingReq.diffs.length === 1, '领导：acts 有 reviewRequest，带改前改后');
  r = await call('o-k', { action: 'qPendingReq', id: 'o9' });
  ok(r.ok && r.data.pendingReq.mine === true && (r.data.pendingReq.acts || []).indexOf('reviewRequest') < 0 && !r.data.pendingReq.diffs.length, '提申请的库管：能撤回，没有批的按钮、不给整条 diffs');
  t = detailAs('o-b', { id: 'o9' }); t.pg.loadReq(); await flush();
  ok(t.pg.data.pendingReq && t.pg.data.pendingReq.canReview, '领导打开出库单：钉底栏「驳回 ｜ 批准修改」');
  t.pg.passPendReq(); await flush(); await flush();
  ok(S.requests.find(q => q._id === 'rq9').status === 'approved' && S.orders.find(o => o._id === 'o9').driver === '老李' && t.nav.length === 0, '批准修改落地（司机 → 老李），留在本页');
  const dw = fs.readFileSync(path.join(MP, 'pages/detail/index.wxml'), 'utf8');
  ok(!/前往审批/.test(dw.replace(/<!--[\s\S]*?-->/g, '')), '详情里「前往审批」跳页按钮撤了');

  console.log('\n⑫ 审核返修（09-23）');
  // D24：先货后款的计划，批之前看得到「批准后按未回款建单，X 元进应收」——详情页有这一条，确认弹窗（列表和详情同一个）也写
  S.plans = S.plans.filter(p => ['in1'].indexOf(p._id) < 0);
  plan('p8', 'pending', { trucks: undefined });   // payMode credit，20 吨 × 3300 = 66,000
  S.orders.push({ _id: 'in3', code: 'RK-3', mode: 'in', date: '2026-09-12', voided: false, items: [{ spec: SPEC, weight: 40, pieces: 0 }], totalWeight: 40 });
  t = detailAs('o-b', { plan: 'p8' }); t.pg.load(); await flush();
  ok(t.pg.data.plan.review && t.pg.data.plan.review.credit === true && /wx:if="\{\{plan\.review\.credit && plan\.review\.amt && plan\.review\.amt !== '—'\}\}">(<!--[^>]*-->)?批准后按未回款建单，\{\{plan\.review\.amt\}\} 元进应收/.test(fs.readFileSync(path.join(MP, 'pages/detail/index.wxml'), 'utf8')), '详情「审批要看的」下面有 D24 后果条（带金额）');
  t.pg.doPlanPrimary(); await flush(); await flush();
  ok(t.shown[0] && /批准后按未回款建单，66,000 元进应收/.test(t.shown[0].content || ''), '批准确认弹窗写明进应收金额：「' + (t.shown[0] && t.shown[0].content) + '」');
  // C1 小尾巴（审核）：没有金额（缺报价）时后果条和弹窗那句都不出
  ok(/wx:if="\{\{plan\.review\.credit && plan\.review\.amt && plan\.review\.amt !== '—'\}\}"/.test(fs.readFileSync(path.join(MP, 'pages/detail/index.wxml'), 'utf8')) && !/noMoney/.test(fs.readFileSync(path.join(MP, 'pages/detail/index.wxml'), 'utf8')), '缺报价（金额「—」）时详情后果条不出');
  {
    const PAc = fs.readFileSync(path.join(MP, 'utils/planActs.js'), 'utf8');
    ok(/if \(p\.credit && p\.amt\) warn\.push/.test(PAc) && !/'本单'\) \+ ' 元进应收'/.test(PAc), '缺报价时弹窗不拼「本单 元进应收」');
  }
  // 客户改后重提一律回「客户已提交」，业务经理再确认；业务经理 / 运维重提才回待审批
  plan('p9', 'rejected', { byRole: 'guest', confirmBy: '业务甲', reviewNote: '库存不足' });
  S.__sent = [];
  let rr = await call('o-g', { action: 'resubmitPlan', planId: 'p9', trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 5, quotePrice: 9999 }] }] });
  ok(rr.ok && S.plans.find(p => p._id === 'p9').status === 'customer_submitted', '客户重提（业务经理确认过的那张）：回「客户已提交」，不直接到领导（' + (rr.ok ? rr.data.status : rr.msg) + '）');
  const sentTo = (S.__sent || []).map(x => x.arg && x.arg.touser);
  ok(sentTo.indexOf('o-s') >= 0 && sentTo.indexOf('o-b') < 0, '通知推给原来那位业务经理、不推领导：' + JSON.stringify(sentTo));
  plan('p10', 'rejected', { _openid: 'o-s', byRole: 'sales', reviewNote: '库存不足' });
  rr = await call('o-s', { action: 'resubmitPlan', planId: 'p10', trucks: [{ truckNo: '晋A12345', driver: '司机', driverPhone: '13000000000', driverIdNo: '000000000000000000', rows: [{ cat: '螺纹钢', spec: SPEC, weight: 5, quotePrice: 3300 }] }] });
  ok(rr.ok && S.plans.find(p => p._id === 'p10').status === 'pending', '业务经理重提：回「待领导审批」');
  // 提计划页 / 提货页也走 planActs 同一份，叫法统一
  const planJ = fs.readFileSync(path.join(MP, 'pages/plan/index.js'), 'utf8'), peJ = fs.readFileSync(path.join(MP, 'pages/planexport/index.js'), 'utf8');
  ok(!/call\('(issuePickup|cancelMyPlan|confirmPlan|rejectCustomerPlan)'/.test(planJ.replace(/askNotice\(\)\.then\(\(\) => call\('confirmPlan', Object\.assign[^\n]*/g, '')) && /PA\.confirm\(p, this\._actHost\(\)\)/.test(planJ) && /PA\.rejectCustomer\(/.test(planJ)
    && /itemList: \['确认报领导', '修改后提交', '退回客户'\]/.test(planJ), '提计划页：去提货 / 撤回 / 确认报领导 / 退回客户都走 planActs，叫法和详情一致（「修改后提交」那条编辑态照旧）');
  ok(!/call\('issuePickup'/.test(peJ) && /PA\.issuePickup\(/.test(peJ), '提货页：去提货走 planActs');

  console.log(bad ? ('\n❌ d192 有 ' + bad + ' 处不对') : '\n✅ d192 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
