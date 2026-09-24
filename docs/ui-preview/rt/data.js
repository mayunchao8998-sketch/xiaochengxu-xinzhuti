// 示意数据：字段名照各页 js 里 setData 的形状
function ringStyle(v) {
  const LW = 13, R = 72 - LW / 2 - 1, C = 2 * Math.PI * R, off = C * (1 - v);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 144 144'><circle cx='72' cy='72' r='${R.toFixed(2)}' fill='none' stroke='rgba(120,110,96,.14)' stroke-width='${LW}'/><circle cx='72' cy='72' r='${R.toFixed(2)}' fill='none' stroke='#BC5A36' stroke-width='${LW}' stroke-linecap='round' stroke-dasharray='${C.toFixed(2)}' stroke-dashoffset='${off.toFixed(2)}' transform='rotate(-90 72 72)'/></svg>`;
  return 'background-image:url(data:image/svg+xml,' + encodeURIComponent(svg).replace(/\(/g, '%28').replace(/\)/g, '%29').replace(/'/g, '%27') + ')';
}
const ws = {
  stackH: n => (n <= 0 ? 0 : 164),
  cardStyle(idx, active, total) {
    if (idx < active) return 'transform:translateX(-220rpx);opacity:0;z-index:' + idx;
    if (idx === active) return 'transform:translateX(0);opacity:1;z-index:' + (total + 1);
    const gap = idx - active;
    if (gap > 2) return 'transform:translateX(24rpx) scale(.92);opacity:0;z-index:0';
    return `transform:translateX(${gap * 12}rpx) scale(${1 - gap * 0.04});opacity:1;z-index:${total - idx}`;
  },
};

const recent = [
  { _id: 'r1', mode: 'out', hasCal: true, calM: 9, calD: 15, truck: '晋L65338', party: '山西立昂钢铁有限公司', w: '23.093' },
  { _id: 'r2', mode: 'out', hasCal: true, calM: 9, calD: 15, truck: '晋LC4355', party: '山西立昂钢铁有限公司', w: '12.334' },
  { _id: 'r3', mode: 'in', hasCal: true, calM: 9, calD: 12, truck: '晋M02327D', moreCars: 2, party: '山西建龙实业有限公司', w: '36.358' },
  { _id: 'r4', mode: 'out', hasCal: true, calM: 9, calD: 11, truck: '晋M08418D', party: '陕西华欣创建筑材料有限公司', w: '36.975' },
  { _id: 'r5', mode: 'direct', hasCal: true, calM: 9, calD: 10, truck: '晋L22871', party: '临汾路桥集团', w: '32.450', voided: true },
];
function stock(canReport) {
  return {
    loading: false, gx: 0, gy: 0, canReport,
    heroNum: '1,286.4', totalPieces: '3,410', momText: '4.2%', momUp: true, momAbs: '51.8',
    kpiReady: true,
    kpi: { gross: '38.6', rate: '6.8%', sale: '568', hasRate: true, ratePct: 68, turns: '2.4', outW: '2,960', turnDays: '12.5', avgStock: '1,233', noAvg: '' },
    fbReady: true, fbRemain: '214.0', fbTotal: '600.0', fbOver: '',
    fbList: [
      { id: 'f3', no: 3, date: '09-08', done: false, remain: '214.0', pct: 29, amount: '300', used: '86.0' },
      { id: 'f2', no: 2, date: '08-26', done: true, pct: 100, amount: '300', doneDate: '09-08', turnDays: 13 },
    ],
    priceReady: true, showPrice: false,
    todayIn: { n: 2, w: '63.5', list: [0, 0.9], idle: false },
    todayOut: { n: 1, w: '25.6', list: [0.4], idle: false },
    fund: {
      pct: 64, over: false, avail: '214.0', used: '386.0', limit: '600.0', availNeg: false,
      stock: '437.2', sale: '568.0', directAll: '96.3', stockZero: false, saleZero: false, directZero: false,
      noPrice: 3, empty: false, costRows: [], priceCov: [], missList: [{ mk: 1, date: '09-12', sshort: 'Φ25' }, { mk: 2, date: '09-12', sshort: 'Φ28' }, { mk: 3, date: '09-14', sshort: '盘螺 Φ8' }],
    },
    ringPct: 64, ringStyle: ringStyle(0.64), covLabel: '展开用价对账 ▼', showCov: false,
    mMon: 9, mYear: 2026, mIn: { cars: 98, w: '3011.8' }, mOut: { cars: 116, w: '2960.0' }, mDirect: { cars: 21, w: '682.4' },
    mprev: { in: '3011.8', out: '2960.0', direct: '682.4' }, mflip: {},
    missCount: 3, pendCount: 5, unbilledCount: 2,
    specs: [
      { spec: 'a', sshort: 'Φ12', bar: 92, leftText: '412.6', pieces: 1318 },
      { spec: 'b', sshort: 'Φ16', bar: 64, leftText: '286.1', pieces: 702 },
      { spec: 'c', sshort: 'Φ20', bar: 48, leftText: '214.9', pieces: 548 },
      { spec: 'd', sshort: 'Φ25', bar: 22, leftText: '98.4', pieces: 196 },
      { spec: 'e', sshort: '盘螺 Φ8', bar: 9, leftText: '41.2', pieces: 18 },
    ],
    recent,
  };
}

const chain = [{ k: '提计划', s: 'done' }, { k: '审批', s: 'now' }, { k: '导提货单', s: '' }, { k: '库房出库', s: '' }, { k: '开结算', s: '' }];

const planexport = {
  loading: false, isKeeper: true, isSales: false, busyId: '', wbOpen: '', saleOpen: '',
  lockedList: [{ _id: 'l1', overdue: false, code: 'SD-0914-01', customerName: '闻喜建投', specs: 'Φ18 HRB400E 12m · Φ20 HRB400E 12m', w: '48.000', days: 3, fee: '64.80', missing: true, trucks: [] }],
  list: [
    {
      _id: 'p1', orderId: 'o1', schemeCode: 'FA-0917-02', customerName: '运城中铁建设', reviewBy: '马总', rt: '09-17 10:40',
      salesManager: '王磊', credit: false, payModeText: '先款后货', code: 'TH-0917-02', saleCode: 'XS-0917-02', w: '37.600', exported: false,
      rows: [
        { disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', weightType: '理计', reachDate: '09-18', wText: '25.600', car: 0 },
        { disp: 'Φ22 HRB400E 12m', grade: 'HRB400E', weightType: '理计', reachDate: '09-18', wText: '12.000', car: 1 },
      ],
      cars: [
        { name: '第 1 车', chip: '1 车', loadW: '25.600', loadN: 1, loadPct: 71, truck: '晋M·C0916', driver: '李建军', driverPhone: '13835912207', driverIdNo: '142729198506132217' },
        { name: '第 2 车', chip: '2 车', loadW: '12.000', loadN: 1, loadPct: 33, truck: '', driver: '', driverPhone: '', driverIdNo: '' },
      ],
    },
    {
      _id: 'p2', orderId: 'o2', schemeCode: 'FA-0916-05', customerName: '山西立昂钢铁', reviewBy: '马总', rt: '09-16 16:12',
      salesManager: '王磊', payModeText: '先款后货', code: 'TH-0916-05', saleCode: 'XS-0916-05', w: '23.093', exported: true, et: '09-16 16:30',
      multiCar: false, truckNo: '晋L65338', hasWxPhotos: true,
      rows: [{ disp: 'Φ16 HRB400E 12m', grade: 'HRB400E', weightType: '理计', reachDate: '09-17', wText: '23.093' }], cars: [],
    },
  ],
  doneList: [{ _id: 'd1', schemeCode: 'FA-0912-01', customerName: '绛县城投', saleSettleNo: 'JS-0913-01', code: 'TH-0912-01', saleCode: 'XS-0912-01', w: '36.975' }],
};

const add = {
  pin: '', fromSettle: false, canInImport: false, canOutImport: false, canPlan: false, canPlanExport: true, canArrival: true,
  planExport: 2, planPool: 0, showForm: true, isSalesView: false, directOpen: false, mode: 'in',
  m: { label: '入库', party: '供货单位', dateLabel: '到货日期', timeLabel: '卸车时间' },
  truck: '晋M02327D', ticketNo: 'SFN26089794', party: '山西建龙实业', driver: '', warehouse: '闻喜承岳库',
  date: '2026-09-17', opTime: '14:20', recentParties: [], totalPieces: 96, totalWeight: '30.100', grade: 'HRB400E', totalSale: 0,
  items: [{ uid: 1, spec: 'Φ12 HRB400E 9m', pieces: '96', weight: '30.100' }],
  photos: [], remark: '',
};

function mine(role) {
  const keeper = role === 'keeper';
  return {
    ws, name: '马超', roleName: keeper ? '库管' : '领导', position: keeper ? '仓储部' : '总经理',
    isPurchaseView: false, isBoss: !keeper, isAdmin: false,
    canPrice: false, canQuote: false, canFund: true, canSettle: false, canSaleBill: false, todo: keeper ? 0 : 2,
    tdLoad: false, wsIdxMine: 0, wsIdxOthers: 0,
    tdTotal: 3, tdMaxDays: keeper ? 4 : 2,
    tdMine: keeper
      ? [{ label: '补传盖章出库单', maxDays: 4, n: 2, weight: '51.200', hint: '库房已发货' }, { label: '待导出提货申请单', n: 1, weight: '37.600' }, { label: '核实到货', n: 1, weight: '30.100' }]
      : [{ label: '审批计划', maxDays: 2, n: 2, weight: '85.600', hint: '1 笔先货后款' }, { label: '修改作废申请', n: 1 }],
    tdOthers: keeper
      ? [{ whoName: '王磊 · ', label: '补齐司机车牌', maxDays: 3, n: 1, weight: '48.000' }]
      : [{ whoName: '李建军 · ', label: '补传盖章出库单', maxDays: 4, n: 2, weight: '51.200' }],
    roleDesc: keeper
      ? '管实物：核实到货、登记入库、导提货单发库房、上传库房盖章出库单核定实发吨数；进出流水都能看'
      : '查看经营看板、流水与库存余量，审批注册与单据修改作废申请（不参与结算录入）',
    tabs: keeper ? '看板 · 提货 · 入库 · 我的' : '审批 · 看板 · 流水 · 我的',
  };
}

const planapprove = {
  loading: false, busyId: '',
  list: [{
    _id: 'a1', credit: true, customerName: '运城中铁建设', schemeCode: 'FA-0917-03', byName: '王磊', t: '09-17 10:24', salesManager: '王磊',
    chain, action: '',
    rows: [
      { line: 1, cat: '螺纹钢', disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', reachDate: '09-18', quoteText: '3,474', wText: '25.600', amtText: '88,934' },
      { line: 2, cat: '螺纹钢', disp: 'Φ22 HRB400E 12m', grade: 'HRB400E', reachDate: '09-18', quoteText: '3,460', wText: '12.000', amtText: '41,520' },
    ],
    w: '37.600', deliverText: '汽运到站', badN: 0, amt: '130,454', canPass: true,
    pl: { has: true, quoteText: '3,474', saleText: '130,454', costText: '124,196', daysText: '6', capText: '102', grossText: '6,156', neg: false, rateText: '4.7%', perTonText: '164', diffGood: true, stdText: '3,440', diffText: '高 34', diffAmtText: '1,278', deliverText: '汽运到站' },
  }],
  done: [
    { _id: 'x1', schemeCode: 'FA-0916-05', ok: true, customerName: '山西立昂钢铁', meta: '09-16 批准', w: '23.093' },
    { _id: 'x2', schemeCode: 'FA-0915-02', ok: false, customerName: '绛县城投', meta: '09-15 驳回 · 缺单价', w: '18.000' },
  ],
};

const list = {
  pin: '', view: 'flow', ymLabel: '2026 年 9 月', loading: false, error: '', done: true, list: [1], sheetOpen: false,
  days: [
    { date: '0917', label: '9 月 17 日 · 今天', items: [
      { _id: 'i1', mode: 'in', truck: '晋M·A3721', weight: '30.100', party: '山西建龙实业有限公司', pieces: 96, specs: 'Φ12 HRB400E 9m', dPound: 'g', dMoney: 'g', dInv: 'x' },
      { _id: 'i2', mode: 'out', truck: '晋L65338', weight: '25.600', party: '山西立昂钢铁有限公司', salesManager: '王磊', pieces: 64, specs: 'Φ20 HRB400E 12m', dPound: 'a', dMoney: 'a', dInv: 'x' },
      { _id: 'i3', mode: 'direct', truck: '晋LC4355', weight: '32.450', party: '临汾路桥集团', salesManager: '王磊', pieces: 81, specs: 'Φ25 HRB400E 12m · Φ22 HRB400E 12m', dMoney: 'g', dInv: 'a' },
    ] },
    { date: '0916', label: '9 月 16 日', items: [
      { _id: 'i4', mode: 'in', truck: '晋M02327D', weight: '31.850', party: '山西建龙实业有限公司', pieces: 88, specs: 'Φ16 HRB400E 12m', dPound: 'g', dMoney: 'g', dInv: 'g' },
      { _id: 'i5', mode: 'out', truck: '晋M08418D', weight: '24.000', party: '绛县城投', salesManager: '王磊', pieces: 60, specs: 'Φ18 HRB400E 12m', voided: true },
      { _id: 'i6', mode: 'out', truck: '晋M02327D', weight: '33.400', party: '陕西华欣创建筑材料有限公司', salesManager: '赵敏', pieces: 42, specs: 'Φ25 HRB400E 12m', dPound: 'r', dMoney: 'x', dInv: 'x' },
    ] },
  ],
};

const rows = [
  ['库管', '页签：看板 · 提货 · 入库 · 我的', 'keeper', [
    ['stock', '<b>看板 · 库管</b>　无「经营周报」'],
    ['planexport', '<b>提货 · 库管</b>　补车、导单、传盖章单；不显示单价'],
    ['add', '<b>入库 · 库管</b>　入口 + 入库表单'],
    ['mine', '<b>我的 · 库管</b>　预付额度 / 我的申请 / 通知'],
  ]],
  ['领导', '页签：审批 · 看板 · 流水 · 我的', 'boss', [
    ['planapprove', '<b>审批 · 领导</b>　只读 + 批准 / 驳回'],
    ['stock', '<b>看板 · 领导</b>　多「经营周报」'],
    ['list', '<b>流水 · 领导</b>　按日分组，全部可见'],
    ['mine', '<b>我的 · 领导</b>　「审批」带角标'],
  ]],
];
module.exports = {
  title: '改后实际效果 · 库管与领导', rows,
  keeper: {
    todo: 3,
    stock: { data: stock(false) },
    planexport: { data: planexport },
    add: { data: add },
    mine: { data: mine('keeper') },
  },
  boss: {
    todo: 3,
    planapprove: { data: planapprove },
    stock: { data: stock(true) },
    list: { data: list },
    mine: { data: mine('boss') },
  },
};

module.exports.lib = { stock, ws, chain, list, recent };
