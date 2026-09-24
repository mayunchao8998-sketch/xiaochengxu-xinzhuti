// 3.3 统一详情页模板复核（2026-09-23）：规格 docs/规格-统一详情页模板-提货出库样板-20260923.md；改动 §40 §42–§45
//   cd docs/ui-preview/rt && node flow64-wrap-docchain.js ../20260923-复核-详情页模板.html ./flow64-复核-详情页模板.js
//   （wrap.js 只是把 render2 里 SKIP 掉的 docchain 画出来；不改 render2.js 本身）
// 状态行 / 主按钮 / 更多 的数据照 pages/detail/index.js _applyState / _applyMore 的算法手算，
// st 照 cloudfunctions/api/index.js stateView + utils/state12.js 的真实产出（next 是 state12 的 next 原样）。
const D1 = require('./data.js');
const D2 = require('./data2.js');

// ── _applyState 的算法（index.js:914-935）逐字搬 ──
function stRowOf(st, ageMs) {
  const dot = st.code === 'exception' ? 'bad' : (st.code === 'completed' ? 'ok' : ((st.done || st.code === 'rejected') ? 'off' : 'run'));
  const ms = ageMs || 0;
  const age = (!st.done && ms > 0) ? ('已 ' + (ms >= 86400000 ? Math.floor(ms / 86400000) + ' 天' : Math.max(1, Math.floor(ms / 3600000)) + ' 小时')) : '';
  const wait = (st.done || !st.role) ? '' : (st.mine ? '轮到你了' : ('等 ' + st.roleName + (st.user ? ' ' + st.user : '')));
  const line2 = (st.code === 'rejected' && st.reason) ? ('驳回原因：' + st.reason) : ((!st.done && st.next) ? ('下一步：' + st.next) : '');
  return { dot, label: st.label, wait, age, late: !st.done && ms > 86400000, line2 };
}
const H = 3600000, DAY = 86400000;
// state12.of 的真实产出
const ST = {
  keeper_confirm: { code: 'keeper_confirm', label: '待库管确认', role: 'keeper', roleName: '库管', user: '', next: '库管确认实发', done: false },
  settle_pending: { code: 'settle_pending', label: '待销售结算', role: 'sales', roleName: '业务经理', user: '杨晓锋', next: '业务经理开销售结算单', done: false },
  completed: { code: 'completed', label: '已完成', role: '', roleName: '', user: '', next: '', done: true },
  canceled: { code: 'canceled', label: '已取消', role: '', roleName: '', user: '', next: '', done: true },
  exception: { code: 'exception', label: '异常（locking）', role: 'admin', roleName: '运维', user: '', next: '状态认不出，找运维', done: false },
  purchase_settle: { code: 'purchase_settle', label: '待采购结算', role: 'purchase', roleName: '物采', user: '', next: '物采对结算', done: false },
  pending_approval: { code: 'pending_approval', label: '待审批', role: 'boss', roleName: '领导', user: '', next: '领导审批', done: false },
  rejected: { code: 'rejected', label: '已驳回', role: 'sales', roleName: '业务经理', user: '杨晓锋', next: '改了重提', done: false, reason: '规格写错，应为 Φ20' },
};
const mine = (s, m) => Object.assign({}, s, { mine: !!m });

// ── 出库单 ──
const ITEMS = [
  { spec: 'Φ20 HRB400E 12m', heat: 'H2609113', pieces: 60, weight: '38.420', costPrice: '', settled: false, salePrice: '3,474' },
];
const O = { code: 'SJTH-202609-012', mode: 'out', weight: '38.420', pieces: 60, grade: 'HRB400E',
  truck: '晋M·A3721', voided: false, fromSettle: false, isSale: true, isPickup: true, ourLogi: false,
  sale: '133,471.08', channelText: '先款后货', payText: '已收款', paid: true,
  partyLabel: '客户', party: '运城中铁建设有限公司', dateLabel: '出库日期', date: '2026-09-21',
  ticketLabel: '提货单号', ticketNo: 'TH-0921-02', driver: '李有福', timeLabel: '装车时间', opTime: '09-21 14:20',
  phoneShow: '137****2222', idMask: '1408****…3271', saleSettled: false, quoteAvg: '3,474',
  wbRequired: true, wbDone: true, wbNo: 'CY-0921-118', wbBy: '承岳库 张师傅', wbWaived: false,
  todoSealed: false, photos: [] };
const CH = (okAt) => ['登记', '提货单', '库房出库单', '库管确认', '销售结算'].map((k, i) => ({ k, t: i === 0 ? '09/21' : (i === 1 ? '09/21' : ''), s: i < okAt ? 'done' : (i === okAt ? 'now' : '') }));
const CH_ALL = CH(5).map(c => Object.assign({}, c, { s: 'done' }));
const WB1 = [{ truck: '晋M·A3721', driver: '李有福', w: '38.420', done: true, by: '承岳库 张师傅', files: [],
  rows: [{ spec: 'Φ20×12', w: '38.420' }] }];
const WB2 = [
  { truck: '晋M·A3721', driver: '李有福', w: '25.600', done: true, by: '承岳库 张师傅', files: [], rows: [{ spec: 'Φ20×12', w: '25.600' }] },
  { truck: '晋M·C0916', driver: '王海', w: '12.820', done: false, by: '', files: [], rows: [{ spec: 'Φ20×12', w: '12.820' }] }];
const LOGS_ORD = [
  { t: '09-21 09:10', by: '王磊', act: '登记出库', note: '', sign: '' },
  { t: '09-21 10:02', by: '张建国', act: '导出提货单', note: '', sign: '' },
  { t: '09-21 16:05', by: '闻喜库', act: '上传库房出库单', note: '', sign: '' },
];
const STLOG = (list) => list.map(h => ({ t: h[0], by: h[1], act: '状态 ' + h[2] + ' → ' + h[3], note: h[4] || '', sign: '', st: true }));
const HIST_KC = STLOG([['09-21 10:02', '库管', '待库管导出', '待现场核实'], ['09-21 16:05', '闻喜库', '待现场核实', '待库管确认']]);
const mergeLogs = (st) => LOGS_ORD.concat(st).sort((a, b) => (a.t < b.t ? 1 : (a.t > b.t ? -1 : 0)));

const base = { gx: 0, gy: 0, ready: true, o: O, items: ITEMS, chain: CH(3), chainHint: '卡在「库管确认」这一环',
  actualW: true, actualAlerts: [], alertAck: false, alertsShown: [], alertsMore: 0,
  canApprove: false, editInfo: null, editsOpen: false, stateLine: '', unsealed: false,
  canFix: false, canFixItems: false, canApply: false, hasSettled: false, sealed: false, locked: false,
  pendFix: {}, pendItems: [], hasPendItems: false, pendingReq: null,
  canSeal: false, canVerify: false, inUnverified: false, canUploadWb: false, canSettleSale: false, settleReady: false,
  wbCars: WB1, inCars: [], carCars: [{ truck: '晋M·A3721', head: '', tail: '', tracks: [] }], aiPlates: [],
  logs: mergeLogs(HIST_KC), logsShown: mergeLogs(HIST_KC).slice(0, 2), allLogs: false, badImg: {},
  fixOpen: false, corrOpen: false, sbOpen: false, carOpen: false, moreOpen: false, moreList: [], moreKey: '', moreWhy: '',
  stRow: null, stPri: null, moreBtn: '', kb: false };

// _applyMore（index.js:1029-1042）
function moreOf(d) {
  const o = d.o, list = [];
  const noteOk = !o.voided && !d.locked;
  if (noteOk) list.push({ key: 'note', label: '生成送货单', note: '存到相册，发给司机或客户' });
  if (d.canVerify && d.inUnverified && !(d.stPri && d.stPri.action === 'verifyOrder')) list.push({ key: 'verify', label: '核实到货 · 拍凭证', note: '拍一张实物凭证即核实' });
  if (d.canSeal && o.wbRequired && !o.wbDone && !o.wbWaived && o.isSale) list.push({ key: 'waive', label: '放行（不再要盖章出库单）', note: '这一单卡在「必须有盖章出库单」上时用', why: true });
  if (d.canSeal && !o.voided && !o.todoSealed && !(d.stRow && d.stRow.dot === 'ok')) list.push({ key: 'seal', label: '封账关闭', note: '这一笔永远走不完时，让它从所有人的待办里消失；账上的数一个不动', why: true });
  if (d.canApply && o.voided) list.push({ key: 'unvoid', label: '申请恢复', note: '不该作废的，提给领导批', red: true });
  const exc = list.filter(x => x.key !== 'note').length;
  return { moreList: list, moreBtn: exc > 0 ? '更多 ···' : (noteOk ? '生成送货单' : '') };
}
function dp(over, opt) {
  opt = opt || {};
  const d = Object.assign({}, base, over);
  if (over.o) d.o = Object.assign({}, O, over.o);
  if (opt.st) d.stRow = stRowOf(opt.st, opt.age);
  Object.assign(d, opt.more || {}); Object.assign(d, moreOf(d), opt.more || {});
  return { nav: d.o.mode === 'in' ? '入库单' : '出库单', back: true, scroll: opt.scroll || 0, data: d };
}
const PRI_CONFIRM = { action: 'keeperConfirmBill', label: '确认实发' };
const PRI_SALE = { action: 'issueSaleBill', label: '开销售结算单' };
const PRI_VERIFY = { action: 'verifyOrder', label: '核实到货' };

// ── 入库单 ──
const OIN = { code: 'RK20260921-04', mode: 'in', weight: '30.100', pieces: 96, grade: 'HRB400E', truck: '晋M02327D',
  isSale: false, partyLabel: '供应商', party: '山西建龙实业有限公司', dateLabel: '入库日期', date: '2026-09-21',
  ticketLabel: '入库单号', ticketNo: 'RK-202609-0412', driver: '李有福', timeLabel: '卸车时间', wbRequired: false, wbDone: false, cost: '', photos: [] };
const IN_ITEMS = [{ spec: 'Φ12 HRB400E 9m', heat: '', pieces: 96, weight: '30.100', costPrice: '', settled: false, salePrice: '' }];
const IN_CARS = [{ truck: '晋M02327D', driver: '李有福', w: '30.100', inMode: true, verified: false, by: '', files: [], rows: [{ spec: 'Φ12×9', w: '30.100' }] }];

// ── 计划版 ──
const PCH = (at, stDone) => ['提交', '业务经理确认', '领导审批', '提货单', '库房出库单', '库管确认', '销售结算'].map((k, i) => ({ k, s: i < at ? 'done' : (i === at && !stDone ? 'now' : '') }));
const PLAN = { code: 'FA-0922-03', customer: '运城中铁建设有限公司', project: '运城北站配套道路', address: '山西省运城市盐湖区',
  planDate: '2026-09-23', sales: '杨晓锋', weight: '37.600', truck: '晋M·C0916', lock: false, orders: [], withdrawPending: false, lockInfo: null };
const PTRUCK = [{ truck: '晋M·C0916', driver: '李建军', w: '37.600', rows: [
  { spec: 'Φ20×12', w: '25.600', pieces: 64, act: '' }, { spec: 'Φ22×12', w: '12.000', pieces: 30, act: '' }] }];
const pp = (over, st, age, opt) => {
  opt = opt || {};
  const d = Object.assign({ gx: 0, gy: 0, ready: true, o: null, plan: PLAN, planTrucks: PTRUCK, chain: PCH(2), chainHint: '',
    logs: [], logsShown: [], allLogs: false, carOpen: false, moreOpen: false, sbOpen: false, fixOpen: false, corrOpen: false }, over);
  d.plan = Object.assign({}, PLAN, over.plan || {});
  d.stRow = stRowOf(st, age);
  return { nav: '提货计划', back: true, scroll: opt.scroll || 0, data: d };
};
const PLOG_IN = STLOG([['09-22 09:12', '杨晓锋', '待提交', '待审批'], ['09-22 08:40', '运城中铁建设有限公司', '—', '待提交']])
  .concat([{ t: '09-22 09:12', by: '杨晓锋', act: '确认报领导', note: '客户催得紧，今天要', sign: '' }])
  .sort((a, b) => (a.t < b.t ? 1 : -1));
const PLOG_G = STLOG([['09-22 09:12', '业务经理', '待提交', '待审批'], ['09-22 08:40', '运城中铁建设有限公司', '—', '待提交']]);

// ── 列表卡 ──
const spData = Object.assign({}, D2.sales.salesplan.data);
const mpData = Object.assign({}, D2.guest.myplan.data);
mpData.shown = mpData.plans; mpData.seg = 'live';
mpData.plans[0] = Object.assign({}, mpData.plans[0], { canCall: true, salesName: '杨晓锋', salesPhone: '13700001111', nextText: '业务经理已确认，你不用操作' });
mpData.shown = mpData.plans;
const peData = D1.keeper.planexport.data;
const paData = D1.boss.planapprove.data;

module.exports = {
  title: '3.3 统一详情页模板 · 复核',
  intro: '<div class="x-intro"><h1>3.3 统一详情页模板 —— <b>复核（2026-09-23）</b></h1>'
    + '<p>数据按 <code>pages/detail/index.js _applyState / _applyMore</code> 的算法手算，st 取 <code>state12.of</code> 的真实产出（<b>next 原样</b>）。docchain 由 scratch 包装脚本画出（render2 默认跳过它）。wx.showModal 不渲染。</p></div>',
  rows: [
    ['出库单 · 待库管确认', '当前处理人 vs 旁观者；「更多」半屏', 'x',
      [['detail#k1', '① 库管看：轮到你了 · 次「生成送货单」+ 主「确认实发」'],
       ['detail#k2', '② 领导看：等 库管 · 无主按钮 · 左钮「更多 ···」'],
       ['detail#k3', '③ 领导点「更多 ···」'],
       ['detail#k4', '④ 更多 → 封账关闭 展开原因框']]],
    ['出库单 · 其他状态', '点色：琥珀 / 绿 / 灰 / 红；无状态行时 hint', 'x',
      [['detail#s1', '⑤ 业务经理：待销售结算 · 轮到你了 · 主「开销售结算单」'],
       ['detail#d1', '⑥ 已完成（绿点，无第二行）· 领导'],
       ['detail#v1', '⑦ 已取消（作废，灰点）· 业务经理 · 更多=申请恢复'],
       ['detail#x1', '⑧ 异常（红点，构造：出库单 state12 不产异常）'],
       ['detail#h1', '⑨ 老单无 st：无状态行，docchain hint 回来']]],
    ['出库单 · 下半页', '⑥ 车辆 / ⑦ 凭证 / ⑧ 操作记录 / 页中旧块', 'x',
      [['detail#k1b', '⑩ 库管 下滑：单车块、凭证、记录（前 2 条）'],
       ['detail#k1c', '⑪ 操作记录展开：状态变更条目'],
       ['detail#m2', '⑫ 两车：出「车辆」组标题'],
       ['detail#car', '⑬ 点车牌：本车半屏'],
       ['detail#fx', '⑭ 已结算：申请撤销结算仍在 .fixno']]],
    ['入库单', '§八：库管主按钮 核实到货', 'x',
      [['detail#i1', '⑮ 库管看入库单：等 物采 · 主「核实到货」'],
       ['detail#i2', '⑯ 物采看：轮到你了 · 无主按钮'],
       ['detail#i3', '⑰ 入库车半屏']]],
    ['detail?plan= 计划版', '内部岗 / 客户', 'x',
      [['detail#p1', '⑱ 领导：待审批 · 轮到你了（计划版）'],
       ['detail#p1b', '⑲ 同上 下滑：车、记录'],
       ['detail#p2', '⑳ 锁价计划满 3 天（内部看库存费）'],
       ['detail#g1', '㉑ 客户计划版：撤回申请待审批'],
       ['detail#g1b', '㉒ 客户 下滑：车（计划 vs 实发）、记录'],
       ['detail#pe', '㉓ 计划 异常（红点）']]],
    ['列表卡「查看完整单据 ›」', '§六之二', 'x',
      [['salesplan', '㉔ 业务经理 计划页（展开区底）'],
       ['myplan', '㉕ 客户 我的计划（展开区底）'],
       ['planexport', '㉖ 库管 提货页（卡底）'],
       ['planapprove', '㉗ 领导 审批页（卡底）']]],
  ],
  x: {
    todo: 0,
    'detail#k1': dp({}, { st: mine(ST.keeper_confirm, true), age: 5 * H, more: { stPri: PRI_CONFIRM } }),
    'detail#k2': dp({ canSeal: true, canApprove: true }, { st: mine(ST.keeper_confirm, false), age: 2 * DAY + 3 * H }),
    'detail#k3': dp({ canSeal: true, canApprove: true, o: { wbDone: false }, moreOpen: true, chain: CH(2) }, { st: mine(ST.keeper_confirm, false), age: 2 * DAY + 3 * H }),
    'detail#k4': dp({ canSeal: true, canApprove: true, o: { wbDone: false }, chain: CH(2) }, { st: mine(ST.keeper_confirm, false), age: 2 * DAY + 3 * H,
      more: { moreOpen: true, moreKey: 'seal', moreWhy: '' } }),
    'detail#s1': dp({ chain: CH(4), canApply: true }, { st: mine(ST.settle_pending, true), age: 20 * H, more: { stPri: PRI_SALE } }),
    'detail#d1': dp({ chain: CH_ALL, canSeal: true, canApprove: true, o: { saleSettled: true, saleSettlePrice: '3,480', saleDiff: '230.52', saleDiffUp: true, saleSettleNo: 'JS-0922-01', saleSettleDate: '2026-09-22' } }, { st: ST.completed }),
    'detail#v1': dp({ canApply: true, o: { voided: true }, chain: CH(3) }, { st: ST.canceled }),
    'detail#x1': dp({ canSeal: true }, { st: ST.exception, age: 3 * H }),
    'detail#h1': dp({}, {}),
    'detail#k1b': dp({}, { st: mine(ST.keeper_confirm, true), age: 5 * H, more: { stPri: PRI_CONFIRM }, scroll: 780 }),
    'detail#k1c': (function () { const x = dp({ allLogs: true }, { st: mine(ST.keeper_confirm, true), age: 5 * H, more: { stPri: PRI_CONFIRM }, scroll: 1150 }); x.data.logsShown = x.data.logs; return x; })(),
    'detail#m2': dp({ wbCars: WB2, o: { wbDone: false }, chain: CH(2), carCars: [{ truck: '晋M·A3721', tracks: [] }, { truck: '晋M·C0916', tracks: [] }] }, { st: mine(ST.keeper_confirm, false), age: 5 * H, scroll: 620 }),
    'detail#car': dp({ carOpen: true, carIdx: 0, carSheet: WB1[0] }, { st: mine(ST.keeper_confirm, true), age: 5 * H, more: { stPri: PRI_CONFIRM }, scroll: 780 }),
    'detail#fx': dp({ canApply: true, hasSettled: true, chain: CH(4) }, { st: mine(ST.settle_pending, true), age: 20 * H, more: { stPri: PRI_SALE }, scroll: 380 }),
    'detail#i1': dp({ o: OIN, items: IN_ITEMS, wbCars: [], inCars: IN_CARS, chain: [{ k: '登记', t: '09/21', s: 'done' }, { k: '结算', s: 'now' }], canVerify: true, inUnverified: true, carCars: [], logs: [], logsShown: [] },
      { st: mine(ST.purchase_settle, false), age: 2 * DAY, more: { stPri: PRI_VERIFY } }),
    'detail#i2': dp({ o: OIN, items: IN_ITEMS, wbCars: [], inCars: IN_CARS, chain: [{ k: '登记', t: '09/21', s: 'done' }, { k: '结算', s: 'now' }], carCars: [], logs: [], logsShown: [] },
      { st: mine(ST.purchase_settle, true), age: 2 * DAY }),
    'detail#i3': dp({ o: OIN, items: IN_ITEMS, wbCars: [], inCars: IN_CARS, chain: [{ k: '登记', t: '09/21', s: 'done' }, { k: '结算', s: 'now' }], canVerify: true, inUnverified: true, carCars: [], logs: [], logsShown: [],
      carOpen: true, carIdx: 0, carSheet: IN_CARS[0] }, { st: mine(ST.purchase_settle, false), age: 2 * DAY, more: { stPri: PRI_VERIFY }, scroll: 400 }),
    'detail#p1': pp({ logs: PLOG_IN, logsShown: PLOG_IN.slice(0, 2) }, mine(ST.pending_approval, true), 9 * H),
    'detail#p1b': pp({ logs: PLOG_IN, logsShown: PLOG_IN.slice(0, 2) }, mine(ST.pending_approval, true), 9 * H, { scroll: 500 }),
    'detail#p2': pp({ plan: { lock: true, lockInfo: { overdue: true, text: '已满 3 天，货即将自动退回现货', fee: '库存费已累计 68 元（按每吨每天 0.45 元计）' } }, chain: PCH(4, false) },
      Object.assign({}, ST.pending_approval, { code: 'approved', label: '已批准（锁货待提）', role: 'guest', roleName: '客户', user: '运城中铁建设有限公司', next: '客户随时出提货单' }), 4 * DAY),
    'detail#g1': pp({ plan: { withdrawPending: true, sales: '杨晓锋' }, logs: PLOG_G, logsShown: PLOG_G.slice(0, 2) }, mine(ST.pending_approval, false), 9 * H),
    'detail#g1b': pp({ plan: { withdrawPending: true, sales: '杨晓锋', orders: ['o1'] }, logs: PLOG_G, logsShown: PLOG_G.slice(0, 2),
      planTrucks: [{ truck: '晋M·C0916', driver: '李建军', w: '37.600', rows: [{ spec: 'Φ20×12', w: '25.600', pieces: 64, act: '62' }, { spec: 'Φ22×12', w: '12.000', pieces: 30, act: '30' }] }] },
      mine(ST.keeper_confirm, false), 9 * H, { scroll: 460 }),
    'detail#pe': pp({}, ST.exception, 2 * H),
    salesplan: { nav: '计划', scroll: 0, data: spData },
    myplan: { nav: '我的计划', scroll: 0, data: mpData },
    planexport: { nav: '提货', scroll: 0, data: peData },
    planapprove: { nav: '审批', scroll: 250, data: paData },
  },
};
