// -*- coding: utf-8 -*-
'use strict';
// d7370 问1004-112 ①②：informSigners（经 reqVerifyDecide 触发）、odAudience（经 overdueSweep 触发）端到端驱动。只录红不修。
// 取法：同 d7365——读文件钩子（lab/d7365_q101_rec.js）在 notify／sendApproveNotice 入口记发生行号、收件人、参数；真调 api.main，发送走桩。
//   ① informSigners：运维判自己的「结果未明」件（self 件）→ 调 informSigners()（不带单位）知会「公司领导」。三账各造一件（件的对象是本账计划、依据里带本账记号），
//      断言：收件人只在本账领导集内（运维不计）；本账领导真收到；标题、单号、页面不带他账哨兵；另驱动「非本人件」的判定回执（只发提交人）作对照。
//   ② odAudience：Timer 来源 overdueSweep（周三 10 点，停了 7 天：提醒＋升级都发），按处理岗位各驱动一遍：
//      boss（计划待审批、改单申请待批）、keeper（计划待导出、出库单待导出）、sales（计划待提交池、计划驳回有人、出库单待销售结算无业务经理）、purchase（入库待采购结算）、guest（锁货计划）、admin（状态未知计划）、
//      客户存货（只有自营账：待审批→informSigners、待导出→库管、已驳回→客户）。
//      收件人只许在本账对应岗位集内：提醒 odRemind 按处理岗位，升级 odEscalate 按本账领导＋运维。wenxi 岗分支（odAudience 的 role==='wenxi'）是闻喜库冻结分支，不驱动，记为跳过。
//   反证（D7370_MUT=n）：1 撤 informSigners 的账过滤（top 恒等于全部领导）；2 odAudience 的 boss 分支改成「全部领导」。
const MUT = process.env.D7370_MUT || '';
const R = require('./d7365_q101_rec');
const API = R.API;
R.installRec();
R.installMut({
  1: [[API, "(OU.isConsignUnit(unit) ? bookReviewerOk(u, unit) : OU.isFullUnit(u.orgUnit)); });", 'true; });']],
  2: [[API, "await bossSigners('', docUnit(doc));   // 2026-09-24 §119-3", "(await activeUsersOfRole('boss'));   // 2026-09-24 §119-3"]]
}, MUT);
const { L, S, as, J, H, TOK, NM, seed, seen, ok, finish, REC, LEAD, KEEP, SALE, PURC, SEES } = R;
const api = L.load(API);
const FAMS = ['', J, H];
const SA = { '': 'o-sb', [J]: 'o-sj', [H]: 'o-sh' };
const bj = s => Date.parse(s + '+08:00');
const OLD = new Date(bj('2026-11-02T09:00:00')), NOW = bj('2026-11-11T10:00:00');
const hit = {};
const check = (tag, x, al, kind) => {
  hit[x.line] = (hit[x.line] ? hit[x.line] + '、' : '') + kind;
  const bad = x.to.filter(o => al.indexOf(o) < 0 && o !== 'o-a');
  ok(!bad.length, tag + ' @' + x.line + '：收件人只在本账岗位集内（含他账：' + bad.join(',') + '）');
  x.to.forEach(o => {
    const sv = seen(JSON.stringify(x.info) + JSON.stringify(x.b)), sees = SEES[o] || [], bd = sv.filter(v => sees.indexOf(v) < 0);
    ok(!bd.length, tag + ' @' + x.line + ' → ' + o + '：标题、单号、页面不带他账哨兵（带 ' + bd.join('＋') + '）');
  });
};
(async () => {
  console.log('\n【d7370】问1004-112 informSigners（reqVerifyDecide）＋odAudience（overdueSweep）' + (MUT ? '（反证 M' + MUT + '）' : ''));
  // ① informSigners：reqVerifyDecide 本人件
  for (const ow of FAMS) {
    const tag = 'informSigners／reqVerifyDecide 本人件 ／' + NM[ow] + ' 单';
    seed(); REC.length = 0;
    S.plans.forEach(p => { if (p._id === 'p' + TOK[ow]) p.reqId = 'rq' + TOK[ow]; });
    S.reqResults = [{ _id: 'rq' + TOK[ow], openid: 'o-a', code: 'verify', action: 'reviewPlan', obj: 'p' + TOK[ow] + '|', at: new Date(), atMs: Date.now(), verifyCase: 'rv_rq' + TOK[ow] }];
    S.reqVerify = [{ _id: 'rv_rq' + TOK[ow], rootReqId: 'rq' + TOK[ow], openid: 'o-a', action: 'reviewPlan', actName: '审批计划', obj: 'p' + TOK[ow] + '|', status: 'open', at: new Date(), atMs: Date.now() }];
    as('o-a');
    let r; try { r = await api.main({ action: 'reqVerifyDecide', caseId: 'rv_rq' + TOK[ow], verdict: 'done', why: '核对 PL' + TOK[ow] }); } catch (e) { r = { thrown: String(e && e.message) }; }
    const d = r && r.data !== undefined ? r.data : r;
    ok(d && d.verdict === 'done' && !d.thrown, tag + '：判定成功（实 ' + JSON.stringify(d).slice(0, 80) + '）');
    const selfRec = REC.filter(x => x.b && x.b.ev === 'reqVerifySelf');
    ok(selfRec.length === 1, tag + '：真走到 informSigners 知会（reqVerifySelf 条数 ' + selfRec.length + '，防全空假绿）');
    selfRec.forEach(x => {
      check(tag, x, LEAD[ow], 'informSigners：reqVerifyDecide 本人件');
      ok(x.to.some(o => LEAD[ow].indexOf(o) >= 0), tag + '：本账领导真在收件人里（实 ' + x.to.join(',') + '）');
      ok(!/ZZ[SJH]/.test(JSON.stringify(x.info)) || seen(JSON.stringify(x.info)).every(v => v === NM[ow]), tag + '：标题不带别账记号');
    });
  }
  // ① 对照：非本人件（提交人是本账业务）只发提交人
  for (const ow of FAMS) {
    const tag = 'reqVerifyDecide 非本人件（只发提交人）／' + NM[ow] + ' 单';
    seed(); REC.length = 0;
    S.reqResults = [{ _id: 'rq' + TOK[ow], openid: SA[ow], code: 'verify', action: 'reviewPlan', obj: 'p' + TOK[ow] + '|', at: new Date(), atMs: Date.now(), verifyCase: 'rv_rq' + TOK[ow] }];
    S.reqVerify = [{ _id: 'rv_rq' + TOK[ow], rootReqId: 'rq' + TOK[ow], openid: SA[ow], action: 'reviewPlan', actName: '审批计划', obj: 'p' + TOK[ow] + '|', status: 'open', at: new Date(), atMs: Date.now() }];
    as('o-a');
    let r; try { r = await api.main({ action: 'reqVerifyDecide', caseId: 'rv_rq' + TOK[ow], verdict: 'void', why: '日志只有占位' }); } catch (e) { r = { thrown: String(e && e.message) }; }
    const d = r && r.data !== undefined ? r.data : r;
    ok(d && d.verdict === 'void' && !d.thrown, tag + '：判定成功（实 ' + JSON.stringify(d).slice(0, 80) + '）');
    const rec = REC.filter(x => x.b && x.b.ev === 'reqVerifyDecide');
    ok(rec.length === 1, tag + '：真走到判定回执发送（防全空假绿；条数 ' + rec.length + '）');
    rec.forEach(x => { check(tag, x, [SA[ow]], 'reqVerifyDecide 回执'); ok(x.to.length === 1 && x.to[0] === SA[ow], tag + '：只发提交人（实 ' + x.to.join(',') + '）'); });
  }

  // ② odAudience：overdueSweep
  const addG = () => S.users.push({ _id: 'u-g1', _openid: 'o-g1', name: '客户甲', role: 'guest', status: 'active', phoneVerified: true, company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司' });
  const CJ = x => Object.assign({ _id: 'csx', code: 'KH-csx', customerOpenid: 'o-g1', company: '山西测试甲钢铁有限公司', companyKey: '山西测试甲钢铁有限公司', orgUnit: '贸易分公司', direction: 'in', status: 'pending_approval', truck: '晋测·A0001', rows: [{ spec: 'Φ20×12', pieces: 30, weight: 12 }], wenxiBills: [], logs: [], rev: 1, createTime: OLD, stAt: OLD }, x || {});
  // [名, 岗位, 集合, 造数(ow, S里原单)→单, 提醒本账允许, 升级时也要看的账, 驱动的账]
  const CASES = [
    ['plan 待审批', 'boss', 'plans', (ow, t) => { const p = S.plans.find(x => x._id === 'p' + t); return Object.assign(p, { status: 'pending', stAt: OLD, createTime: OLD }); }, ow => LEAD[ow], FAMS],
    ['request 改单待批', 'boss', 'requests', (ow, t) => ({ _id: 'rq' + t, status: 'pending', type: 'edit', orgUnit: ow || '贸易分公司', _openid: SA[ow], orderId: 'o' + t, orderCode: 'CK' + t, reason: '改单', createTime: OLD, stAt: OLD }), ow => LEAD[ow], FAMS],
    ['plan 待导出', 'keeper', 'plans', (ow, t) => Object.assign(S.plans.find(x => x._id === 'p' + t), { status: 'approved', exported: false, stAt: OLD, createTime: OLD }), ow => KEEP[ow], FAMS],
    ['order 出库待导出', 'keeper', 'orders', (ow, t) => Object.assign(S.orders.find(x => x._id === 'o' + t), { exported: false, wxStatus: '', saleSettleStatus: undefined, createTime: OLD, stAt: OLD }), ow => KEEP[ow], FAMS],
    ['plan 待提交池（无指定业务）', 'sales', 'plans', (ow, t) => { const p = S.plans.find(x => x._id === 'p' + t); delete p.salesOpenid; return Object.assign(p, { status: 'customer_submitted', stAt: OLD, createTime: OLD }); }, ow => SALE[ow], FAMS],
    ['order 待销售结算（无业务经理）', 'sales', 'orders', (ow, t) => { const o = S.orders.find(x => x._id === 'o' + t); delete o.salesOpenid; delete o.saleSettleStatus; return Object.assign(o, { exported: true, wxStatus: 'done', createTime: OLD, stAt: OLD }); }, ow => SALE[ow], FAMS],
    ['order 入库待采购结算', 'purchase', 'orders', (ow, t) => { const o = S.orders.find(x => x._id === 'i' + t); delete o.settleStatus; o.items.forEach(i => { i.settled = false; }); return Object.assign(o, { stockOwner: ow || undefined, stockHost: ow ? '山晋' : undefined, createTime: OLD, stAt: OLD }); }, ow => PURC[ow], FAMS],
    ['客户存货 待审批（informSigners）', 'boss', 'customer_stock_jobs', () => CJ(), () => LEAD[''], ['']],
    ['客户存货 待导出', 'keeper', 'customer_stock_jobs', () => CJ({ status: 'keeper_export' }), () => KEEP[''].slice(0, 1), ['']],
    ['客户存货 待审批二', 'boss', 'customer_stock_jobs', () => CJ(), () => LEAD[''], ['']]
  ];
  let driven = 0;
  for (const [name, role, coll, mk, allow, fams] of CASES) {
    for (const ow of fams) {
      const t = TOK[ow], tag = 'odAudience(' + role + ')／' + name + ' ／' + (fams.length > 1 ? NM[ow] + ' 单' : '自营');
      seed(); addG(); REC.length = 0;
      S.plans = []; S.orders = S.orders.slice(); S.requests = [];
      // 重新造一份干净基底（seed 的 plans 被清，只在需要的案例里按 mk 取）
      seed(); addG(); S.requests = []; S.customer_stock_jobs = [];
      const base = coll === 'customer_stock_jobs' || coll === 'requests' ? null : S[coll];
      const doc = mk(ow, t);
      if (coll === 'customer_stock_jobs' || coll === 'requests') S[coll] = [doc];
      // 只留目标单，别的单不参与（防串号）
      if (coll === 'plans') { S.plans = [doc]; S.orders = []; } else if (coll === 'orders') { S.orders = [doc]; S.plans = []; } else { S.plans = []; S.orders = []; }
      REC.length = 0;
      as(''); let r; try { r = await api.main({ Type: 'Timer', now: NOW }); } catch (e) { r = { thrown: String(e && e.message) }; }
      const od = r && r.data && r.data.overdue;
      ok(od && od.scanned >= 1 && !r.thrown, tag + '：定时器真扫到（实 ' + JSON.stringify(od).slice(0, 80) + '）');
      const mine = REC.filter(x => x.b && String(x.b.id) === String(doc._id));
      const rem = mine.filter(x => /^odRemind/.test(x.b.ev || '')), esc = mine.filter(x => /^odEscalate/.test(x.b.ev || ''));
      ok(rem.length === 1, tag + '：真走到超时提醒发送入口（防全空假绿；条数 ' + rem.length + '）');
      ok(esc.length === 1, tag + '：真走到超时升级发送入口（条数 ' + esc.length + '）');
      const al = allow(ow), up = LEAD[ow];
      rem.forEach(x => { driven++; check(tag + ' 提醒', x, al, 'odAudience：' + role + ' 提醒'); ok(x.to.some(o => al.indexOf(o) >= 0), tag + ' 提醒：本账的人真收到（实 ' + x.to.join(',') + '）'); });
      esc.forEach(x => { driven++; check(tag + ' 升级', x, up, 'odEscalate：' + role); ok(x.to.some(o => up.indexOf(o) >= 0), tag + ' 升级：本账领导真收到（实 ' + x.to.join(',') + '）'); });
    }
  }
  console.log('  ℹ 驱动到的发送行号：' + Object.keys(hit).map(k => k + '（' + hit[k] + '）').join('；') + '；odAudience 记录共 ' + driven + ' 条');
  console.log('  ℹ 没驱动：overdueSweep 只扫 customer_submitted／pending／approved 计划与未结订单，故 guest（锁货、客户存货已驳回）、admin（未知状态）、sales（驳回有业务）三个分支定时器到不了；odAudience 的 role==="wenxi" 分支（闻喜库冻结）；wenxi 待现场核实的单不造');
  finish('d7370');
})();
