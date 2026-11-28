// d153 · 权限状态表逐条生成用例，真调服务端（2026-09-23 待办 1.3）
// 对 utils/permtable.js 里每条规则：7 个岗位 × 该业务的每个状态 → 表说能不能做 vs 服务端实际放不放。
// 判定：表说「能」→ 服务端不许用岗位/状态话术拒（数据不全被拒可以，只要不是闸在拒）；
//       表说「不能」→ 服务端必须用岗位/状态话术拒，或者是幂等空转（already / again，没动账）。
// 顺带把表写成 docs/权限状态表-生成.md，给人看。
const path = require('path'), fs = require('fs');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const { load, S, as, stub } = require('./load');
const api = load('cloudfunctions/api/index.js');
const MP = path.join(__dirname, '..', 'miniprogram', 'utils');
const PT = require(path.join(MP, 'permtable.js'));
const ST = require(path.join(MP, 'state12.js'));
let bad = 0, n = 0;
const ok = (c, m) => { n++; if (!c) { console.log('  ❌ ' + m); bad++; } };

const WHO = { boss: 'o-b', admin: 'o-a', keeper: 'o-k', purchase: 'o-p', sales: 'o-s', guest: 'o-g', wenxi: 'o-w' };
const ROLES = Object.keys(WHO);
const TRUCK = '晋LC4355';
function seed() {
  Object.keys(S).forEach(k => { if (!/^__/.test(k)) delete S[k]; });
  stub.__clearSent && stub.__clearSent();
  S.users = [
    { _id: 'u-b', _openid: 'o-b', name: '领导', role: 'boss', status: 'active', phoneVerified: true },
    { _id: 'u-b2', _openid: 'o-b2', name: '领导乙', role: 'boss', status: 'active', phoneVerified: true },
    // 2026-09-23 待办 1.7：分公司领导两位——一位和单据同单位，一位别的单位
    { _id: 'u-bE', _openid: 'o-bE', name: '集采领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '集采分公司' },
    { _id: 'u-bT', _openid: 'o-bT', name: '本部领导', role: 'boss', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' },
    { _id: 'u-a', _openid: 'o-a', name: '运维', role: 'admin', status: 'active', phoneVerified: true },
    { _id: 'u-k', _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', phoneVerified: true },
    { _id: 'u-p', _openid: 'o-p', name: '物采', role: 'purchase', status: 'active', phoneVerified: true },
    { _id: 'u-s', _openid: 'o-s', name: '业务甲', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-s2', _openid: 'o-s2', name: '业务乙', role: 'sales', status: 'active', phoneVerified: true },
    { _id: 'u-g', _openid: 'o-g', name: '客户', role: 'guest', status: 'active', phoneVerified: true, company: '山西立昂钢铁有限公司', companyKey: '山西立昂钢铁有限公司' },
    { _id: 'u-w', _openid: 'o-w', name: '闻喜库', role: 'wenxi', status: 'active', phoneVerified: true }
  ];
  S.orders = [{ _id: 'in1', code: 'RK-1', mode: 'in', date: '2026-08-13', voided: false, settleStatus: 'none',
    items: [{ spec: 'Φ14×9000', pieces: 100, weight: 260.3 }], totalWeight: 260.3, logs: [] }];
  S.plans = []; S.requests = []; S.oplogs = []; S.counters = []; S.prices = [];
  S.customer_stock_jobs = []; S.customer_stock_ledger = [{ customerOpenid: 'o-g', direction: 'in', spec: 'Φ16×9000', pieces: 50, weight: 100 }];
}
const rows1 = [{ spec: 'Φ16×9000', pieces: 5, weight: 10 }];
const wbFull = () => [{ truck: TRUCK, at: new Date(), by: '闻喜库', files: ['cloud://b'], billNo: 'X', rows: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9 }] }];

// 每种业务：各状态怎么造单、调用时带什么参数
const KINDS = {
  custstock: {
    states: ['pending_approval', 'keeper_export', 'wenxi_pending', 'keeper_confirm', 'completed', 'rejected', 'exception'],   // 2026-09-24 4-2：加异常
    make(st) {
      const j = { _id: 'cs1', code: 'KH-RK-1', direction: 'in', status: st, prevState: st === 'exception' ? 'keeper_confirm' : '', customerOpenid: 'o-g', _openid: 'o-g', company: '山西立昂钢铁有限公司',
        truck: TRUCK, rows: rows1, actualRows: st === 'keeper_confirm' || st === 'completed' ? rows1 : [], noticeGenerated: true, noticeFileID: 'cloud://n',
        ledgered: st === 'completed', wenxiBills: [], createTime: new Date() };
      S.customer_stock_jobs = [j]; return j;
    },
    args: {
      reviewCustStock: j => ({ id: j._id, pass: true }),
      exportCustStock: j => ({ id: j._id }),
      uploadWenxiBill: j => ({ id: 'cs_' + j._id, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: 'Φ16×9000', pieces: 5 }] }),
      confirmCustStock: j => ({ id: j._id }),
      fixCustZone: j => ({ id: j._id, zone: 'B 区 2 排' }),   // 2026-09-23 5.4 返修
      noteCustMismatch: j => ({ id: j._id, note: '演练补写说明' }),   // 2026-09-23 F1 返修
      markCustException: j => ({ id: j._id, type: '件数差异', note: '实点 62 计划 64' }),   // 2026-09-24 4-2
      clearCustException: j => ({ id: j._id, note: '核清了' }),
      returnForMore: j => ({ id: j._id, to: j.status === 'keeper_export' ? 'customer' : 'wenxi', type: '资料缺失', note: '演练退回' }),   // 2026-09-24 4-1
      endRetake: j => ({ id: j._id, reason: '演练结束重拍' }),   // 2026-09-24 4-8（样本不在等接受）
      reviewRetake: j => { j.retakes = [{ truck: TRUCK, status: 'pending', reason: '照片不清', at: new Date() }]; return { id: 'cs_' + j._id, truck: TRUCK, agree: false, note: '演练' }; },   // 2026-09-27 E4：库管处理闻喜库重拍申请（造成有一条待处理）
      acceptGap: j => { j.gapPending = true; return { id: j._id, reason: '演练接受缺证' }; },   // 4-8：接受要有在等接受的（造成等接受再调）
      reportDiff: j => ({ id: j._id, spec: 'Φ16×9000', kind: '少', pieces: 1 }),   // 4-4
      // 2026-09-24 第 5 批 F5 / F6：客户改单 / 变更 / 取消 / 暂停；库管处理（造成有一份在等的改单）、现场已停用（造成作废中）、导出新版（造成已停用 + 生成了新版）
      cancelCustStock: j => ({ id: j._id, reason: '演练撤单' }),
      // 2026-09-26 56 乙案：没提交完的多车申请（applying）才能接着提交 / 整张撤回；样本各状态都不是 applying，服务端按申请号找不到没提交完的那张，回同一句
      resumeCustApply: j => ({ applyCode: j.code }),
      withdrawCustApply: j => ({ applyCode: j.code }),
      reqVerifyWithdraw: j => ({ caseId: 'rv_演练', why: '演练' }),
      applyCustChange: j => ({ id: j._id, rows: [{ spec: 'Φ16×9000', pieces: 4, weight: 8 }], reason: '演练改单' }),
      requestCustChange: j => ({ id: j._id, rows: [{ spec: 'Φ16×9000', pieces: 4, weight: 8 }], reason: '演练变更' }),
      requestCustCancel: j => ({ id: j._id, reason: '演练申请取消' }),
      requestCustPause: j => ({ id: j._id, reason: '演练申请暂停' }),
      reviewCustChange: j => { j.changePending = { kind: 'pause', at: new Date(), reason: '演练' }; return { id: j._id, pass: false, note: '演练退回', seenRev: Number(j.rev) || 0 }; },
      stopNotice: j => { j.notices = [{ ver: 1, status: 'voiding' }]; return { id: j._id, how: '电话', who: '闻喜库 · 演练', seenRev: Number(j.rev) || 0 }; },
      fixBatchUnknown: j => { j.direction = 'out'; j.batchUnknown = true; j.batchAlloc = [{ spec: 'Φ16×9000', batch: '批次不明', slot: '', weight: 10, pieces: 5 }];
        S.customer_stock_ledger.push({ customerOpenid: j.customerOpenid || 'o-g', companyKey: j.companyKey, direction: 'in', spec: 'Φ16×9000', pieces: 5, weight: 10, batch: 'KH-RK-演练-1' });   // 2026-09-25 5x-52：补认的批次要在这家台账里
        return { id: j._id, batches: [{ spec: 'Φ16×9000', batch: 'KH-RK-演练-1', weight: 10, pieces: 5 }] }; },   // 2026-09-24 第 6 批 D1
      exportNoticeV2: j => { j.notices = [{ ver: 1, status: 'void' }, { ver: 2, status: 'draft', fileID: 'cloud://n2' }]; return { id: j._id, seenRev: Number(j.rev) || 0 }; },
      // 2026-09-25 审核 5i F5 暂停 P-1 / P-2：同意了暂停（pauseOnSite 要没点过；三个处理决定要已暂停）
      pauseOnSite: j => { j.pauseAgreed = { by: '演练', at: new Date() }; delete j.paused; return { id: j._id, how: '电话', who: '闻喜库 · 演练', seenRev: Number(j.rev) || 0 }; },
      resumeOnSite: j => { j.pauseAgreed = { by: '演练', at: new Date() }; j.paused = { by: '演练', how: '电话', who: '闻喜库', at: new Date() }; return { id: j._id, how: '电话', who: '闻喜库 · 演练', reason: '演练恢复', seenRev: Number(j.rev) || 0 }; },
      pauseRevise: j => { j.pauseAgreed = { by: '演练', at: new Date() }; j.paused = { by: '演练', how: '电话', who: '闻喜库', at: new Date() }; const r0 = (j.rows || [])[0] || { spec: 'Φ16×9000', pieces: 4, weight: 8 }; return { id: j._id, rows: [{ spec: r0.spec, pieces: Math.max(0, Number(r0.pieces || 0) - 1), weight: Number((Number(r0.weight || 0) / 2).toFixed(3)) }], reason: '演练按已完成改', seenRev: Number(j.rev) || 0 }; },
      pauseCancel: j => { j.pauseAgreed = { by: '演练', at: new Date() }; j.paused = { by: '演练', how: '电话', who: '闻喜库', at: new Date() }; return { id: j._id, reason: '演练整车取消', seenRev: Number(j.rev) || 0 }; }
    }
  },
  plan: {
    // 2026-09-23 待办 C1：加 approved:locked（锁货待提，统一态也是 approved）——issuePickup 只认它
    states: ['to_submit', 'pending_approval', 'keeper_export', 'approved', 'approved:locked', 'rejected', 'canceled'],
    make(st) {
      const raw = { to_submit: 'customer_submitted', pending_approval: 'pending', keeper_export: 'approved', approved: 'approved', 'approved:locked': 'locked', rejected: 'rejected', canceled: 'canceled' }[st];
      const p = { _id: 'pl1', schemeCode: 'SH-1', status: raw, exported: st === 'approved', lockMode: st === 'approved:locked', _openid: 'o-g', salesOpenid: st === 'to_submit' ? '' : 'o-s',
        customerName: '山西立昂钢铁有限公司', projectName: '项目', address: '山西省运城市闻喜县', salesManager: '业务甲', planDate: '2026-09-23',
        rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }],
        trucks: [{ truckNo: TRUCK, driver: '王泽', driverPhone: '13850000002', driverIdNo: '142522199001011234', rows: [{ cat: '螺纹钢', spec: 'Φ14×9000', pieces: 9, weight: 23.427, quotePrice: 3200 }] }],
        totalWeight: 23.427, logs: [] };
      S.plans = [p]; return p;
    },
    args: {
      confirmPlan: p => ({ planId: p._id, projectName: '项目', address: '山西省运城市闻喜县', salesManager: '业务甲', trucks: p.trucks }),
      rejectCustomerPlan: p => ({ planId: p._id, note: '演练退回' }),
      reviewPlan: p => ({ id: p._id, pass: false, note: '演练驳回' }),
      markPlanExported: p => ({ id: p._id }),
      // 2026-09-23 待办 C1：客户 / 提交人那几样
      cancelMyPlan: p => ({ planId: p._id }),
      applyPlanWithdraw: p => ({ planId: p._id, reason: '演练撤回' }),
      resubmitPlan: p => ({ planId: p._id, rows: p.rows, trucks: p.trucks }),
      issuePickup: p => ({ id: p._id }),
      // 问734 先锁量后定价：补价／确认价只认「锁货＋待定价／待确认价」；参数函数先把样本造成对应价态（状态不对的格子照样带上价态，由状态闸拒）
      fillPlanPrice: p => { p.priceState = 'pending'; return { planId: p._id, seenRev: Number(p.rev) || 0, prices: { 'Φ14×9000': 3200 } }; },
      confirmPlanPrice: p => { p.priceState = 'confirming'; return { planId: p._id, seenRev: Number(p.rev) || 0, pass: false, note: '演练退回' }; }
    },
    label: k => k === 'approved:locked' ? '已批准（锁货待提）' : ST.STATES[k]
  },
  order: {
    states: ['keeper_export', 'wenxi_pending', 'keeper_confirm', 'settle_pending', 'completed', 'canceled', 'exception'],   // 2026-09-24 4-2：加异常（待库管确认时标的）
    make(st0) {
      const st = st0 === 'exception' ? 'keeper_confirm' : st0;
      const o = { _id: 'o1', exception: st0 === 'exception', prevState: st0 === 'exception' ? 'keeper_confirm' : '', code: 'SJTH-202609-001', mode: 'out', date: '2026-09-20', party: '山西立昂钢铁有限公司', truck: TRUCK,
        salesOpenid: 'o-s', salesManager: '业务甲', channel: 'external', payStatus: 'paid', wbRequired: true, voided: st === 'canceled',
        exported: st !== 'keeper_export', wxStatus: { keeper_export: '', wenxi_pending: 'pending', keeper_confirm: 'kconfirm', settle_pending: 'done', completed: 'done', canceled: 'pending' }[st],
        wbConfirmed: st === 'settle_pending' || st === 'completed', saleSettleStatus: st === 'completed' ? 'settled' : 'none',
        warehouseBills: ['keeper_confirm', 'settle_pending', 'completed'].indexOf(st) >= 0 ? wbFull() : [], wenxiBills: [],
        items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9, salePrice: 3200, saleAmount: 74966.4, truck: TRUCK }],
        totalWeight: 23.427, settleStatus: 'none', logs: [], createTime: new Date() };
      S.orders = S.orders.filter(x => x._id !== 'o1').concat([o]); return o;
    },
    ctx: o => ({ wbDone: (o.warehouseBills || []).length > 0 }),
    args: {
      uploadWenxiBill: o => ({ id: o._id, truck: TRUCK, bill: ['b'], stamp: ['s'], head: ['h'], tail: ['t'], pieces: [{ spec: 'Φ14×9000', pieces: 9 }] }),
      keeperConfirmBill: o => ({ id: o._id }),
      waiveWb: o => ({ id: o._id, why: '演练放行盖章单' }),   // 2026-09-25 审核 5bp 68：领导三个写动作按单位拦
      sealTodo: o => ({ id: o._id, why: '演练封账关闭' }),
      resealOrder: o => { o.unsealed = true; return { id: o._id }; },
      markCustException: o => ({ id: o._id, docKind: 'order', type: '件数差异', note: '实点 8 计划 9' }),   // 2026-09-24 4-2：出库单也能标
      clearCustException: o => ({ id: o._id, docKind: 'order', note: '核清了' }),
      returnForMore: o => ({ id: o._id, docKind: 'order', truck: TRUCK, type: '照片不清', note: '车尾看不清' }),   // 2026-09-24 4-1
      // 2026-09-25 存疑 1：出库单结束重拍（样本挂一条库管同意的重拍）、接受缺证（样本造成「在等接受」）
      endRetake: o => { o.retakes = [{ truck: TRUCK, status: 'agreed', reason: '照片不清', at: new Date() }]; return { id: o._id, docKind: 'order', truck: TRUCK, reason: '车走了拍不了' }; },
      acceptGap: o => { o.gapPending = true; return { id: o._id, docKind: 'order', reason: '演练接受缺证' }; },
      issueSaleBill: o => ({ id: o._id, rows: [{ spec: 'Φ14×9000', weight: 23.427, price: 3200 }] }),
      // 2026-09-24 C2 批 1-3（C10 10-4）：申请修改进表（作废的单只能申请恢复）
      applyRequest: o => ({ orderId: o._id, type: o.voided ? 'unvoid' : 'edit', reason: '演练申请', changes: { fields: { remark: '演练' } } })
    }
  },
  // 2026-09-23 待办 3.3 第二类：核实到货——入库 / 直发（审核要求带一条直发单）/ 已核实 / 作废，外加出库单（服务端必须拒）
  orderVerify: {
    states: ['in:purchase_settle', 'in:completed', 'direct:purchase_settle', 'in:verified', 'in:canceled', 'out:completed'],
    make(k) {
      const mode = k.split(':')[0], st = k.split(':')[1];
      const o = { _id: 'o1', code: (mode === 'out' ? 'SJTH' : 'RK') + '-202609-001', mode: mode, date: '2026-09-20', party: '河钢集团', truck: TRUCK,
        voided: st === 'canceled', verified: st === 'verified', settleStatus: st === 'completed' ? 'settled' : 'none',
        saleSettleStatus: st === 'completed' ? 'settled' : 'none', exported: true, wbConfirmed: true, wxStatus: 'done',
        items: [{ spec: 'Φ14×9000', weight: 23.427, pieces: 9, costPrice: 3050, truck: TRUCK }], totalWeight: 23.427, logs: [], createTime: new Date() };
      S.orders = [o]; return o;
    },
    label: k => ({ in: '入库', direct: '直发', out: '出库' }[k.split(':')[0]]) + ' · ' + ({ purchase_settle: '待采购结算', completed: '已完成', verified: '已核实', canceled: '已作废' }[k.split(':')[1]]),
    args: { verifyOrder: o => ({ id: o._id, photo: 'cloud://verify/o1.jpg' }) }
  },
  request: {
    states: ['pending_approval', 'completed', 'rejected', 'canceled'],
    make(st) {
      const raw = { pending_approval: 'pending', completed: 'approved', rejected: 'rejected', canceled: 'canceled' }[st];
      const q = { _id: 'rq1', kind: 'profile', type: 'name', _openid: 'o-s', userId: 'u-s', status: raw, byName: '业务甲',
        changes: { fields: { name: '业务甲改' } }, diffs: [{ label: '姓名', from: '业务甲', to: '业务甲改' }],
        signers: [{ openid: 'o-b', name: '领导' }], signed: [] };
      S.requests = [q]; return q;
    },
    args: {
      reviewRequest: q => ({ id: q._id, pass: true, note: '演练' }),
      cancelRequest: q => ({ id: q._id })
    }
  }
};
// 闸在拒时的话术（岗位 / 状态 / 归属 / 入口白名单）——命中这些才算「闸拦的」
// 2026-09-24 C7 批 2-12：再点确认照真实状态回话，「这张单已驳回」也是按状态拦
const GATE = /已驳回|说明由库管补写|库区由库管改|只有已入账|不用核实|已完成核实|无权|仅|只有|只能|不归|由(库管|业务经理|领导|负责人|物采|客户)|岗位|不在|已处理|已被处理|不存在|尚未|不能|已作废|没传齐|传齐|已开|已确认|属于其他业务经理|会签名单|未启用|账号无权|闻喜库账号|撤回本人|状态|不用撤回|不用申请|不是已锁货待提|不用补价|不用确认价/;   // 后三个：C1 进表的计划动作按状态拒的原话
const noop = r => !!(r && r.ok && r.data && (r.data.already === true || r.data.again === true));

(async function () {
  console.log('\n【d153】权限状态表 × 服务端（逐条生成）');
  const mismatch = [];
  for (const rule of PT.RULES) {
    const K = rule.action === 'verifyOrder' ? KINDS.orderVerify : KINDS[rule.kind];
    const who = ROLES.slice();
    if (rule.roles.sales === 'own' || rule.roles.sales === 'mine') who.push('sales2');   // 归属维度：别的业务经理
    if (rule.roles.boss === 'unit') who.push('bossE', 'bossT');   // 2026-09-23 待办 1.7：单位维度
    for (const st of K.states) {
      for (const role of who) {
        seed();
        const doc = K.make(st);
        const openid = role === 'sales2' ? 'o-s2' : (role === 'bossE' ? 'o-bE' : (role === 'bossT' ? 'o-bT' : WHO[role]));
        // 单位维度：计划 / 单据 / 申请归集采分公司；客户存货没有业务经理，恒归公司领导（两位分公司领导都该被拒）
        if ((role === 'bossE' || role === 'bossT') && rule.kind !== 'custstock') doc.orgUnit = '集采分公司';
        if (rule.action === 'cancelRequest' && role !== 'sales2') doc._openid = openid;   // 撤回：每个岗位测自己提的那条
        const me = S.users.find(u => u._openid === openid);
        const ctx = K.ctx ? K.ctx(doc) : undefined;
        const ev = K.args[rule.action](doc);   // 2026-09-24 4-8：参数函数可能先把样本造成这个动作要的样子（acceptGap 要「在等接受」），先调它再算表的预期
        const expect = PT.can(me, rule.kind, doc, rule.action, ctx);
        as(openid);
        const r = await api.main(Object.assign({ action: rule.action }, ev));
        const got = r && r.ok && !noop(r) ? 'allow' : (r && !r.ok && GATE.test(r.msg || '') ? 'gate' : (noop(r) ? 'noop' : 'other'));
        const good = expect ? (got === 'allow' || got === 'other') : (got === 'gate' || got === 'noop');
        const tag = rule.kind + '.' + rule.action + ' · ' + ({ sales2: '别的业务经理', bossE: '同单位分公司领导', bossT: '别单位分公司领导' }[role] || role) + ' · ' + (K.label ? K.label(st) : ST.STATES[st]);
        ok(good, tag + '：表' + (expect ? '能' : '不能') + '，服务端 ' + got + (r && r.msg ? '「' + r.msg + '」' : ''));
        if (!good) mismatch.push(tag);
        if (expect && got === 'other') console.log('  ⚠ ' + tag + '：表能做，服务端被数据拦「' + r.msg + '」（闸没拦，只是样本不全）');
      }
    }
  }

  // 写一份给人看的表
  const RN = { boss: '领导', admin: '运维', keeper: '库管', purchase: '物采', sales: '业务经理', guest: '客户', wenxi: '闻喜库' };
  const SN = { any: '✓', own: '✓本人名下', self: '✓本人提交', unit: '✓本单位', signer: '✓会签名单', co: '✓本公司 / 本人提交', mine: '✓名下或本人提交' };
  let md = '# 权限状态表（自动生成）\n\n由 `lab/d153_permtable.js` 从 `miniprogram/utils/permtable.js` 生成，并逐条真调服务端核过（岗位 × 状态）。\n'
    + '状态用统一 13 态（`utils/state12.js`）。「本单位」在待办 1.7 接入前等同全部。\n\n'
    + '| 业务 | 动作 | 在哪个状态能做 | ' + ROLES.map(r => RN[r]).join(' | ') + ' |\n|---|---|---|' + ROLES.map(() => '---').join('|') + '|\n';
  PT.RULES.forEach(r => { md += '| ' + r.kind + ' | ' + r.label + '（`' + r.action + '`） | ' + r.states.map(s => ST.STATES[s]).join('、') + ' | '
    + ROLES.map(x => r.roles[x] ? SN[r.roles[x]] : '—').join(' | ') + ' |\n'; });
  fs.writeFileSync(path.join(__dirname, '..', 'docs', '权限状态表-生成.md'), md);

  console.log('  共核 ' + n + ' 格' + (mismatch.length ? '，不一致 ' + mismatch.length + ' 格' : '，表和服务端全部一致'));
  // 2026-09-24 隔离返修 8：只读汇总接口 READS（qSaleInvoiceDone）——服务端给的范围 = 权限表按角色 / 范围算的（七岗 + 分公司领导两位）
  {
    seed();
    const inv = (id, sales, unit, no, tot) => ({ _id: id, code: id, mode: 'out', voided: false, salesOpenid: sales, orgUnit: unit, saleInvoiceStatus: 'invoiced', saleInvoiceNo: no, saleInvoiceDate: '2026-09-20', saleInvoiceTotal: tot, party: '甲', items: [], logs: [] });
    S.orders.push(inv('o1', 'o-s', '集采分公司', 'A01', 300), inv('o2', 'o-s', '集采分公司', 'A01', 300), inv('o3', 'o-s', '集采分公司', 'A01', 300), inv('o4', 'o-s2', '物资贸易总部', 'B02', 50));
    const all = S.orders.filter(o => o.saleInvoiceStatus === 'invoiced');
    for (const oid of ['o-b', 'o-bE', 'o-bT', 'o-a', 'o-k', 'o-p', 'o-s', 'o-s2', 'o-g', 'o-w']) {
      as(oid); const r = await api.main({ action: 'qSaleInvoiceDone' });
      const me = Object.assign({}, S.users.find(u => u._openid === oid));
      const want = Array.from(new Set(all.filter(o => PT.readOk(me, 'qSaleInvoiceDone', o)).map(o => o.saleInvoiceNo))).sort().join(',');
      const got = r.ok ? (r.data || []).map(x => x.no).sort().join(',') : ('拒：' + r.msg);
      ok(r.ok ? got === want : (want === '' && (['guest', 'wenxi'].indexOf(me.role) >= 0 || r.msg === '无权限或不存在')), 'READS qSaleInvoiceDone · ' + me.name + '：服务端「' + got + '」= 权限表「' + want + '」');
    }
    as('o-a'); const ra = await api.main({ action: 'qSaleInvoiceDone' });
    const a01 = ((ra.data || []).find(x => x.no === 'A01') || {});
    ok(a01.inc === 300 && a01.n === 3, '口径审查 1：一票覆盖 3 张单，金额 = 票面 300（不累加成 900），单数 3（' + a01.inc + ' / ' + a01.n + '）');
  }

  console.log(bad ? ('\n❌ d153 有 ' + bad + ' 处不对') : '\n✅ d153 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
