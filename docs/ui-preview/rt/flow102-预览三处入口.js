// 2026-09-25 云会话设计：「三处页面入口」预览（规格-三处页面入口-小签-出库单更多-重拍选组-20260925.md）。假数据。
//   改前：MP_ROOT=<代码快照 miniprogram> PHASE=before node render2.js <out> ./flow102-预览三处入口.js
//   改后：node proto-三处入口.js <代码快照 miniprogram> <proto>；MP_ROOT=<proto> PHASE=after node render2.js <out> ./flow102-预览三处入口.js
// 出库单详情的数据沿用 flow64（_applyState / _applyMore 手算）；小签、退回补充、四组胶囊的字段是原型字段，代码按规格自定。
const AFTER = process.env.PHASE === 'after';
const H = 3600000, DAY = 86400000;
function stRowOf(st, ms) {
  const age = ms ? ('已 ' + (ms >= DAY ? Math.floor(ms / DAY) + ' 天' : Math.max(1, Math.floor(ms / H)) + ' 小时')) : '';
  return { dot: 'run', label: st.label, wait: st.mine ? '轮到你了' : ('等 ' + st.roleName), age, late: ms > DAY, line2: '下一步：' + st.next };
}
const KC = { label: '待库管确认', roleName: '库管', next: '库管确认实发', mine: true };
const O = { code: 'SJTH-202609-012', mode: 'out', weight: '38.420', pieces: 60, grade: 'HRB400E', truck: '晋M·A3721', voided: false, isSale: true, isPickup: true,
  sale: '133,471.08', channelText: '先款后货', payText: '已收款', paid: true, partyLabel: '客户', party: '运城中铁建设有限公司', dateLabel: '出库日期', date: '2026-09-21',
  ticketLabel: '提货单号', ticketNo: 'TH-0921-02', driver: '李有福', timeLabel: '装车时间', opTime: '09-21 14:20', phoneShow: '137****2222', idMask: '1408****…3271',
  quoteAvg: '3,474', wbRequired: true, wbDone: true, wbNo: 'CY-0921-118', wbBy: '承岳库 张师傅', wbWaived: false, todoSealed: false, photos: [] };
const WB2 = [
  { truck: '晋M·A3721', driver: '李有福', w: '25.600', done: true, by: '承岳库 张师傅', files: [], rows: [{ spec: 'Φ20×12', w: '25.600' }] },
  { truck: '晋M·C0916', driver: '王海', w: '12.820', done: true, by: '承岳库 张师傅', files: [], rows: [{ spec: 'Φ20×12', w: '12.820' }] }];
const base = { gx: 0, gy: 0, ready: true, o: O, items: [{ spec: 'Φ20 HRB400E 12m', heat: 'H2609113', pieces: 60, weight: '38.420', costPrice: '', settled: false, salePrice: '3,474' }],
  chain: [], chainHint: '', actualW: true, actualAlerts: [], alertsShown: [], alertsMore: 0, editInfo: null, pendFix: {}, pendItems: [], wbCars: WB2, inCars: [],
  carCars: [{ truck: '晋M·A3721', head: '', tail: '', tracks: [] }, { truck: '晋M·C0916', head: '', tail: '', tracks: [] }], aiPlates: [],
  logs: [], logsShown: [], allLogs: false, badImg: {}, fixOpen: false, corrOpen: false, sbOpen: false, carOpen: false,
  moreOpen: false, moreList: [], moreKey: '', moreWhy: '', stRow: stRowOf(KC, 5 * H), stPri: { action: 'keeperConfirmBill', label: '确认实发' }, moreBtn: '更多 ···', kb: false,
  stFlags: [], stFlagsShown: [], stFlagsMore: 0, bkTo: 'wx', bkTypes: [], bkTrucks: [], bkGroups: [], bkOk: false };
const dp = (o) => ({ nav: '出库单', back: true, scroll: o.scroll || 0, data: Object.assign({}, base, o) });
const FL = (list, max) => ({ stFlags: list, stFlagsShown: list.length > max ? list.slice(0, max - 1) : list, stFlagsMore: list.length > max ? list.length - max + 1 : 0 });
const F = { diff: { key: 'diff', label: '差异待处置', tone: 'warn', tap: true }, waived: { key: 'waived', label: '已放行' },
  exc: { key: 'exception', label: '异常', tone: 'bad', tap: true }, edit: { key: 'editReq', label: '改单在等', tone: 'warn', tap: true },
  fix: { key: 'salesFix', label: '资料待补', tone: 'warn', tap: true }, rt: { key: 'retake', label: '重拍中', tone: 'warn', tap: true } };
const M = (...k) => k.map(([key, label, red]) => ({ key, label, red: !!red }));
const MORE_NOW = M(['note', '生成送货单'], ['seal', '封账关闭']);
const MORE_NEW = M(['note', '生成送货单'], ['back', '退回补充'], ['endrt', '结束重拍'], ['seal', '封账关闭'], ['exc', '标为异常', 1]);
const chips = (all, on) => all.map(t => ({ t, on: on.indexOf(t) >= 0 }));

// ── planexport 提货卡：已确认、闻喜库申请重传 ──
const P = { _id: 'p9', orderId: 'o9', schemeCode: 'FA-0921-02', customerName: '运城中铁建设', reviewBy: '马总', rt: '09-21 10:40', salesManager: '杨晓锋', credit: false,
  payModeText: '先款后货', code: 'TH-0921-02', saleCode: 'XS-0921-02', w: '38.420', exported: true, wbDone: true, wbConfirmed: true, saleSettled: false,
  wbNo: 'CY-0921-118', wbBy: '承岳库 张师傅', wbAt: '09-21 16:05',
  rows: [{ disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', weightType: '理计', reachDate: '09-21', wText: '38.420', car: 0 }],
  cars: [{ name: '第 1 车', chip: '1 车', loadW: '38.420', loadN: 1, loadPct: 100, truck: '晋M·A3721', driver: '李有福', driverPhone: '13700002222', driverIdNo: '' }],
  retakeReq: { truck: '晋M·A3721', reason: '车尾照片糊了，看不清车牌', groups: ['tail'] } };
const G4 = ['单据', '章面', '车头', '车尾'];
const pe = (over, scroll) => ({ nav: '提货', scroll: scroll || 0, data: { loading: false, isKeeper: true, isSales: false, busyId: '', wbOpen: false, saleOpen: false,
  lockedList: [], doneList: [], list: [Object.assign({}, P, over || {})] } });

const BEFORE_ROWS = [
  ['① 详情 ② 状态行', '改前：小签服务端下发了，页面不渲', 'x', [['detail#a0', '改前 · 只有状态行两行']]],
  ['② 出库单「更多」', '改前：只有工具 + 封账关闭', 'x', [['detail#b0', '改前 · 库管 待库管确认']]],
  ['③ 提货卡 闻喜库申请重传', '改前：左钮「撤销确认」→ 系统弹窗 + 自由输入', 'keeper', [['planexport#c0', '改前']]],
];
const AFTER_ROWS = [
  ['① 详情 ② 状态行加小签', '§1.2：.st1 与 .st2 之间一行；浅灰胶囊，色只在圆点；告知类无点；放不下收「+N」', 'x',
    [['detail#a1', '改后 · 两个小签（差异待处置 / 已放行）'], ['detail#a2', '改后 · 放不下：前两个 +「+3」']]],
  ['② 出库单「更多」', '§2.1：照搬客户存货 c8 就地展开', 'x',
    [['detail#b1', '改后 · 列表（加 退回补充 / 结束重拍 / 标为异常）'], ['detail#b2', '退回补充 → 闻喜库重拍：类型 + 车牌 + 四组'],
     ['detail#b3', '退回补充 → 业务经理补资料：缺哪几格']]],
  ['③ 提货卡 同意重拍', '§3.1：卡内就地展开四组，默认带闻喜库申请的组', 'keeper',
    [['planexport#c1', '改后 · 左钮改「同意重拍」'], ['planexport#c2', '点开 · 默认选中「车尾」· 同意重拍 · 1 组']]],
];
module.exports = {
  title: '09-25 预览 · 三处页面入口' + (AFTER ? '（改后）' : '（改前）'),
  intro: '<div class="x-intro"><h1>三处页面入口 —— <b>' + (AFTER ? '改后原型' : '改前（代码 7a10288）') + '</b></h1><p>规格：docs/规格-三处页面入口-小签-出库单更多-重拍选组-20260925.md。假数据；改后是 scratchpad 里打补丁的原型（proto-三处入口.js），不是代码。</p></div>',
  rows: AFTER ? AFTER_ROWS : BEFORE_ROWS,
  x: {
    todo: 0,
    'detail#a0': dp(FL([F.diff, F.waived], 3)),
    'detail#a1': dp(FL([F.diff, F.waived], 3)),
    'detail#a2': dp(FL([F.exc, F.edit, F.fix, F.rt, F.waived], 3)),
    'detail#b0': dp({ moreOpen: true, moreList: MORE_NOW }),
    'detail#b1': dp({ moreOpen: true, moreList: MORE_NEW }),
    'detail#b2': dp({ moreOpen: true, moreList: MORE_NEW, moreKey: 'back', bkTo: 'wx', moreWhy: '第 2 车车尾看不清车牌',
      bkTypes: chips(['件数差异', '重量异常', '照片不清'], ['照片不清']), bkTrucks: chips(['晋M·A3721', '晋M·C0916'], ['晋M·C0916']), bkGroups: chips(G4, ['车尾']), bkOk: true }),
    'detail#b3': dp({ moreOpen: true, moreList: MORE_NEW, moreKey: 'back', bkTo: 'sales', moreWhy: '',
      bkTypes: chips(['资料缺失'], ['资料缺失']), bkTrucks: [], bkGroups: chips(['车牌', '司机', '司机电话', '证件号'], ['司机电话', '证件号']), bkOk: false }),
  },
  keeper: {
    todo: 2,
    'planexport#c0': pe({}),
    'planexport#c1': pe({}),
    'planexport#c2': pe({ rtOpen: true, rtGroups: chips(G4, ['车尾']), rtN: 1 }),
  },
};
