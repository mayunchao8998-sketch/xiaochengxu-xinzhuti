// 第二批：物采、业务经理、客户、闻喜库
const { stock, ws, chain, list } = require('./data.js').lib;

const inOnly = {
  ...list,
  days: [
    { date: '0917', label: '9 月 17 日 · 今天', items: [
      { _id: 'i1', mode: 'in', truck: '晋M·A3721', weight: '30.100', party: '山西建龙实业有限公司', pieces: 96, specs: 'Φ12 HRB400E 9m', dPound: 'g', dMoney: 'a', dInv: 'x' },
      { _id: 'i2', mode: 'in', truck: '晋M·F6603', weight: '33.400', party: '山西建龙实业有限公司', pieces: 42, specs: 'Φ25 HRB400E 12m', dPound: 'g', dMoney: 'a', dInv: 'x' },
    ] },
    { date: '0916', label: '9 月 16 日', items: [
      { _id: 'i4', mode: 'in', truck: '晋M02327D', weight: '31.850', party: '山西建龙实业有限公司', pieces: 88, specs: 'Φ16 HRB400E 12m', dPound: 'g', dMoney: 'g', dInv: 'g' },
      { _id: 'i5', mode: 'in', truck: '晋M08418D', weight: '36.358', party: '山西建龙实业有限公司', pieces: 91, specs: 'Φ20 HRB400E 12m · Φ22 HRB400E 12m', dPound: 'r', dMoney: 'g', dInv: 'a' },
    ] },
  ],
};

function mine(role) {
  const pur = role === 'purchase';
  return {
    ws, name: pur ? '赵敏' : '王磊', roleName: pur ? '物采' : '业务经理', position: pur ? '采购部' : '销售部',
    isPurchaseView: pur, isBoss: false, isAdmin: false,
    canPrice: pur, canQuote: !pur, canFund: true, canSettle: true, canSaleBill: !pur, todo: 0,
    pHeroTons: '3,011.8', pHeroCars: 98, pHeroFund: '214 万',
    purchaseRecent: [
      { code: 'RK20260917-02', weight: '33.400', specLine: 'Φ25 HRB400E 12m · 42 件', date: '09-17' },
      { code: 'RK20260917-01', weight: '30.100', specLine: 'Φ12 HRB400E 9m · 96 件', date: '09-17' },
      { code: 'RK20260916-03', weight: '36.358', specLine: 'Φ20 · Φ22 HRB400E 12m · 91 件', date: '09-16' },
    ],
    tdLoad: false, wsIdxMine: 0, wsIdxOthers: 0,
    tdTotal: pur ? 2 : 3, tdMaxDays: pur ? 5 : 3,
    tdMine: pur
      ? [{ label: '回填建龙结算单', maxDays: 5, n: 6, weight: '198.4', hint: '09-12 起未结算' }, { label: '核对进项发票', n: 2 }]
      : [{ label: '认领客户计划', maxDays: 1, n: 1, weight: '48.000' }, { label: '补齐司机车牌', maxDays: 3, n: 1, weight: '48.000' }, { label: '开销售结算单', n: 2, weight: '60.693' }],
    tdOthers: pur ? [] : [{ whoName: '马总 · ', label: '审批计划', maxDays: 2, n: 2, weight: '85.600' }],
    roleDesc: pur ? '' : '对客户：计划单导入、出库与直发、报价与销售结算、销项发票、回款；流水全看，待办只列自己的', tabs: pur ? '' : '看板 · 计划 · 流水 · 我的',
  };
}

const settleBase = { pin: '', todoMax: 0, todoItems: [], saleTodo: [], preErr: '', settledErr: '', error: '' };
const settlePurchase = {
  ...settleBase, isPurchase: true, isSales: false, todoMax: 5,
  todoItems: [
    { label: '回填建龙结算单', n: 6, weight: '198.4', hint: '09-12 起', maxDays: 5 },
    { label: '核对进项发票', n: 2, maxDays: 1 },
  ],
  pre: { total: '1,248,630', est: '682,410', done: '566,220', cars: 41, weight: '1,302.6', noPrice: 2, rows: [] },
  preOpen: false,
  settledList: [
    { id: 's1', title: '09-10 建龙结算单 · 14 车', date: '09-12', cost: '566,220', check: '核对一致', checkCls: 'green', frozen: false },
    { id: 's2', title: '09-03 建龙结算单 · 9 车', date: '09-05', cost: '371,040', part: true, check: '已核 6/9 行', checkCls: 'amber', frozen: true },
  ],
  fileName: '建龙结算单_0917.xlsx',
  stat: { matched: 11, diff: 1, missing: 1, extra: 1, redPaired: 0, redAlone: 0 },
  diffGroups: [{ key: 'd1', truck: '晋M·A3721', date: '09-17', project: '闻喜承岳库', rows: [{ sshort: 'Φ12', qty: '30.260', ourQty: '30.100', diff: '+0.160' }] }],
  missGroups: [{ key: 'm1', truck: '晋M·K2261', date: '09-15', project: '闻喜承岳库', rows: [{ sshort: 'Φ18', qty: '32.000', amount: '108,160' }], n: 1, qty: '32.000', amount: '108,160' }],
  redPairedGroups: [], redGroups: [],
  extraList: [{ sshort: 'Φ25', truck: '晋M·F6603', date: '09-17', qty: '33.400' }],
  okGroups: [{ key: 'o1', truck: '晋M02327D', date: '09-16', rows: [] }],
  showOk: false, applying: false,
};
const settleSales = {
  ...settleBase, isPurchase: false, isSales: true, todoMax: 3,
  todoItems: [{ label: '开销售结算单', n: 2, weight: '60.693', maxDays: 3 }, { label: '销项发票待导入', n: 1, maxDays: 1 }],
  saleTodo: [
    { id: 'st1', code: 'XS-0916-05', party: '山西立昂钢铁', date: '09-16', weight: '23.093', quote: '3,452', fromPlan: true },
    { id: 'st2', code: 'XS-0915-02', party: '陕西华欣创建材', date: '09-15', weight: '37.600', quote: '3,470' },
  ],
};

const salesplan = {
  loading: false, busyId: '', mineLive: 2,
  pool: [{
    _id: 'pp1', customerName: '闻喜建投', payModeText: '先款后货', t: '09-17 09:12', w: '48.000', open: true, credit: false,
    rows: [{ disp: 'Φ18 HRB400E 12m', grade: 'HRB400E', wText: '24.000' }, { disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', wText: '24.000' }],
  }],
  mine: [
    { _id: 'm1', customerName: '运城中铁建设', payModeText: '先货后款', credit: true, t: '09-17 10:24', chain, action: '', code: 'FA-0917-03', w: '37.600', open: true,
      rows: [{ disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', wText: '25.600', quoteText: '3,474' }, { disp: 'Φ22 HRB400E 12m', grade: 'HRB400E', wText: '12.000', quoteText: '3,460' }] },
    { _id: 'm2', customerName: '绛县城投', payModeText: '先款后货', t: '09-15 16:40', rejected: true, rejNote: 'Φ18 缺单价，补齐后重提',
      chain: [{ k: '提计划', s: 'done' }, { k: '审批', s: 'now' }, { k: '导提货单', s: '' }, { k: '库房出库', s: '' }, { k: '开结算', s: '' }], action: '去修改', code: 'FA-0915-02', w: '18.000', open: false, rows: [] },
  ],
};

const customer = {
  loading: false, gx: 0, gy: 0, total: '1,286.4', kinds: 14, lockedTotal: '48.000', kw: '', error: '', asOf: '09-17 09:30',
  broadcasts: [
    { id: 'b1', tone: 'up', title: '建龙今日出厂价 · Φ12–Φ25', sub: 'HRB400E 汽运到站 3,440 元/吨', chgArrow: '↑', chgSign: '+', chgDigits: ['2', '0'] },
    { id: 'b2', tone: 'down', title: '盘螺 Φ8 · HRB400E', sub: '较昨日回落', chgArrow: '↓', chgSign: '−', chgDigits: ['1', '0'] },
  ],
  shown: [
    { spec: 'a', sshort: 'Φ12×9米', bar: 92, leftText: '412.6', pieces: 1318 },
    { spec: 'b', sshort: 'Φ16×12米', bar: 64, leftText: '286.1', pieces: 702 },
    { spec: 'c', sshort: 'Φ20×12米', bar: 48, leftText: '214.9', pieces: 548 },
    { spec: 'd', sshort: 'Φ25×12米', bar: 22, leftText: '98.4', pieces: 196 },
    { spec: 'e', sshort: '盘螺 Φ8', bar: 9, leftText: '41.2', pieces: 0 },
  ],
};

const plan = {
  loading: false, isStaff: false, isSalesRole: false, inbox: [], mode: 'single', carCount: 1, lockMode: false, editPlanId: '',
  stockErr: '', provinces: [],
  cars: [{ prov: '晋', plateBody: 'M·C0916', driver: '李建军', driverPhone: '13835912207', driverIdNo: '142729198506132217',
    rows: [
      { line: 1, spec: 'a', disp: 'Φ20 HRB400E 12m', pieces: 64, wText: '25.600', quoteText: '3,474' },
      { line: 2, spec: 'b', disp: 'Φ22 HRB400E 12m', pieces: 30, wText: '12.000', quoteText: '' },
    ] }],
  carTally: [{ w: '37.600', amt: '', over: false }],
  drvFocus: -1, drvList: [],
  projectName: '运城北站配套道路', addrRegion: ['山西省', '运城市', '盐湖区'], addrDetail: '',
  salesManager: '王磊', salesNames: [], channel: 'external', payMode: 'prepay', planDate: '2026-09-18',
  deliver: '1', region: '运城市区', freight: 35, freightLabels: [],
  payProofs: [], payUploading: false,
  sumW: '37.600', sumAmt: '', noQuoteN: 1, perr: '', submitting: false,
  plans: [
    { _id: 'q1', schemeCode: 'FA-0917-03', dot: 'da', meta: '09-17 提交 · 待领导审批', w: '37.600' },
    { _id: 'q2', schemeCode: 'FA-0912-01', dot: 'dg', meta: '09-12 · 已提货', w: '36.975' },
  ],
};

const myplan = {
  loading: false, error: '', cntAll: 12, sumW: '412.3', cntLive: 2,
  plans: [
    { _id: 'y1', code: 'FA-0917-03', tone: 'amber', stText: '待审批', submitText: '09-17 10:24 提交', note: '业务经理 王磊', w: '37.600', chain, action: '', open: true, canCancel: true,
      trucks: [{ plate: '晋M·C0916', driver: '李建军', driverPhone: '138 3591 2207', rows: [{ disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', pieces: 64, wText: '25.600' }, { disp: 'Φ22 HRB400E 12m', grade: 'HRB400E', pieces: 30, wText: '12.000' }] }] },
    { _id: 'y2', code: 'FA-0912-01', tone: 'green', stText: '已提货', submitText: '09-12 08:50 提交', w: '36.975', open: false,
      chain: [{ k: '提计划', s: 'done' }, { k: '审批', s: 'done' }, { k: '导提货单', s: 'done' }, { k: '库房出库', s: 'done' }, { k: '开结算', s: 'done' }], action: '', trucks: [] },
  ],
};

const wxtrucks = (done) => [{
  truck: '晋M·C0916', driver: '李建军', driverPhone: '138 3591 2207', pieces: 94, wText: '37.600', done,
  rows: [{ disp: 'Φ20 HRB400E 12m', grade: 'HRB400E', pieces: 64, wText: '25.600' }, { disp: 'Φ22 HRB400E 12m', grade: 'HRB400E', pieces: 30, wText: '12.000' }],
  by: '承岳库 张师傅', atText: '09-16 17:05', bill: [], stamp: [], head: [], tail: [],
}];
const wxtask = {
  loading: false, error: '', tab: 'pending', newCount: 1, pending: [1, 2], cur: null, groups: [],
  list: [
    { _id: 't1', isNew: true, code: 'TH-0917-02', doneCount: 0, truckCount: 1, party: '运城中铁建设', projectName: '运城北站配套道路', projectAddress: '山西省运城市盐湖区', date: '09-18', exportText: '09-17 10:52',
      chain: [{ k: '导提货单', s: 'done' }, { k: '库房出库', s: 'now' }, { k: '库管确认', s: '' }], action: '', trucks: wxtrucks(false) },
    { _id: 't2', code: 'TH-0916-05', doneCount: 1, truckCount: 1, party: '山西立昂钢铁', date: '09-17', exportText: '09-16 16:30', locked: false,
      chain: [{ k: '导提货单', s: 'done' }, { k: '库房出库', s: 'done' }, { k: '库管确认', s: 'now' }], action: '',
      trucks: [{ ...wxtrucks(true)[0], truck: '晋L65338', driver: '王海', driverPhone: '139 0359 7712', pieces: 58, wText: '23.093', rows: [{ disp: 'Φ16 HRB400E 12m', grade: 'HRB400E', pieces: 58, wText: '23.093' }] }] },
  ],
};

const purStock = stock(false);
const salStock = { ...stock(false), fbReady: false, fbList: [] };

const __exp = {
  title: '角色预览 · 物采 / 业务经理 / 客户 / 闻喜库',
  intro: `<div class="x-intro"><h1>iOS 27 × 闻喜库 · 按角色预览（第二批：物采、业务经理、客户、闻喜库）</h1>
<p>做法和第一批一样：直接用小程序的页面模板和样式生成，只叠 iOS 27 的层次，数据是示意。</p></div>`,
  rows: [
    ['物采', '页签：看板 · 结算 · 流水 · 我的', 'purchase', [
      ['stock', '<b>看板 · 物采</b>　同库管，无「经营周报」'],
      ['settle', '<b>结算 · 物采</b>　入库 / 发票对账入口、建龙结算、上传比对'],
      ['list', '<b>流水 · 物采</b>　只看进货流水'],
      ['mine', '<b>我的 · 物采</b>　物采专属三格 + 最近入库'],
    ]],
    ['业务经理', '页签：看板 · 计划 · 流水 · 我的', 'sales', [
      ['stock', '<b>看板 · 业务经理</b>　不显示预付额度各批余额'],
      ['salesplan', '<b>计划 · 业务经理</b>　计划池认领 + 我的计划 + 录入'],
      ['list', '<b>流水 · 业务经理</b>　流水全看'],
      ['mine', '<b>我的 · 业务经理</b>　出库定价、开销售结算单'],
    ]],
    ['客户', '页签：现货 · 提计划 · 我的计划', 'guest', [
      ['customer', '<b>现货 · 客户</b>　只看各规格结存，无金额、无流水'],
      ['plan', '<b>提计划 · 客户</b>　按车填规格件数、上传银行流水'],
      ['myplan', '<b>我的计划 · 客户</b>　每张带节点卡，确认前可改可撤'],
    ]],
    ['闻喜库', '只有一个页签，不出底栏', 'wenxi', [
      ['wxtask', '<b>提货任务 · 闻喜库</b>　待上传 / 已完成 / 库存三段'],
    ]],
  ],
  purchase: { todo: 2, stock: { data: purStock, scroll: 0 }, settle: { data: settlePurchase }, list: { data: inOnly }, mine: { data: mine('purchase') } },
  sales: { todo: 3, stock: { data: salStock, scroll: 0 }, salesplan: { data: salesplan }, list: { data: list }, mine: { data: mine('sales') } },
  guest: { todo: 0, customer: { data: customer }, plan: { data: plan }, myplan: { data: myplan } },
  wenxi: { todo: 0, wxtask: { data: wxtask } },
};

module.exports = __exp;
module.exports.lib2 = { customer, planapprove: null, wxtask, mine };
