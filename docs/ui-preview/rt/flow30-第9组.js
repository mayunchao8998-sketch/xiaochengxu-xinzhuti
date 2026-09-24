// 第 9 组 · 三个涉钱弹层（销项票 / 进项票 / 结算对账），每个三态：空 / 填了一半 / 可提交
//   cd docs/ui-preview/rt && node render2.js <out.html> <this>
// 宿主一律 mine（三个弹层在代码里都挂在 mine 上，而且都是从待办卡点开的那条路：
//   mine/index.js:161-166 `ds.go==='saleinvoice'/'invoice'` → setData + _tabHide(true)）。
// 所以三帧都是：页签页、栈深 1、无返回箭头、**弹层打开时页签条退场**（tabHide:true）。
const D2 = require('./data2.js');
const mineSales = D2.sales.mine.data;
const minePur   = D2.purchase.mine.data;

// ── 销项发票导入（业务经理）──────────────────────────────
const ORD = (on) => ([
  { id: 'o1', code: 'TH-202609-031', sub: '09-16 · 台头化工园区 · 64.520 吨', amountText: '256,700.00', on: on },
  { id: 'o2', code: 'TH-202609-034', sub: '09-17 · 台头化工园区 · 38.420 吨', amountText: '152,910.00', on: on },
  { id: 'o3', code: 'TH-202609-038', sub: '09-18 · 闻喜承岳库 · 26.100 吨', amountText: '103,356.00', on: false },
]);
const CUR = { no: '24327000000119872231', date: '2026-09-19', buyer: '山西台头化工建设有限公司',
              inc: 409610, incText: '409,610.00' };
const SI = o => ({ 'saleinvoice-sheet': Object.assign({ canWrite: true, narrowed: true, cur: CUR }, o) });

// ── 进项发票核销（物采）──────────────────────────────────
const HEAD = { subject: '山西建龙实业有限公司', period: '2026-09-10 — 2026-09-19',
               invCount: 3, pdfCount: 3, totalInc: '1,248,630.00' };
const INVS = [
  { no: '24327000000119870021', date: '2026-09-12', tax: '48,120.35', inc: '566,220.00' },
  { no: '24327000000119870022', date: '2026-09-16', tax: '31,540.88', inc: '371,040.00' },
  { no: '24327000000119870023', date: '2026-09-19', tax: '26,470.12', inc: '311,370.00' },
];
const CK_OK = { internalOk: true, noMatch: false, batchOk: true, dIncText: '0.00',
                invInc: '1,248,630.00', stInc: '1,248,630.00', diffCount: 0,
                lineVsMeta: '0.00', metaVsHandover: '0.00' };
const CK_BAD = { internalOk: true, noMatch: false, batchOk: false, dIncText: '3,240.00',
                 invInc: '1,248,630.00', stInc: '1,245,390.00', diffCount: 2,
                 lineVsMeta: '0.00', metaVsHandover: '0.00' };
// 逐规格的差额合计必须等于上面那条「差 3,240.00」，否则图自己跟自己打架
//（2,240 + 1,000 = 3,240）。mock 数不自洽，交上去看着就像产品在自相矛盾。
const ROWS = [
  { spec: 'Φ12', sshort: 'Φ12', status: '', invQty: '96.300', stQty: '96.300', dQty: 0, dQtyText: '0.000',
    invInc: '381,708.00', stInc: '381,708.00', dInc: 0, dIncText: '0.00', bad: false },
  { spec: 'Φ18', sshort: 'Φ18', status: '', invQty: '64.000', stQty: '63.336', dQty: 0.664, dQtyText: '+0.664',
    invInc: '216,320.00', stInc: '214,080.00', dInc: 2240, dIncText: '+2,240.00', bad: true },
  { spec: 'Φ22', sshort: 'Φ22', status: '', invQty: '33.400', stQty: '33.104', dQty: 0.296, dQtyText: '+0.296',
    invInc: '112,224.00', stInc: '111,224.00', dInc: 1000, dIncText: '+1,000.00', bad: true },
];
const IV = o => ({ 'invoice-sheet': Object.assign({ canWrite: true }, o) });

// ── 结算对账（物采）──────────────────────────────────────
const SE_STAT = { matched: 11, diff: 1, missing: 1, extra: 1, redPaired: 0, redAlone: 0 };
const SE = o => ({ 'settle-sheet': Object.assign({ canWrite: true, inline: false }, o) });

const host = (data, comp, sheetScroll) => ({ nav: '我的', tabHide: true, scroll: 0,
  data: data, comp: comp, sheetScroll: sheetScroll || 0 });

module.exports = {
  title: '第 9 组 · 三个涉钱弹层（销项票 / 进项票 / 结算对账）',
  intro: '<div class="x-intro"><h1>第 9 组：销项票 / 进项票 / 结算对账 —— <b>三个弹层，每个三态</b></h1>'
    + '<p><b>怎么打开的</b>：三个都挂在「我的」页上（<code>mine/index.wxml:199/201/204</code>），'
    + '都是从<b>待办卡</b>点开的（<code>mine/index.js:161-166</code>）。所以都是：<b>页签页、栈深 1、没有返回箭头、'
    + '弹层一开页签条就退场</b>（<code>_tabHide(true)</code>，代码本来就藏，不是渲染器画漏）。</p>'
    + '<p><b>这三个都涉钱</b>，看三件：① 数对不对得上（票面 vs 已选、发票 vs 结算）；'
    + '② <b>差多少写没写出来</b>，不能只说「不一致」；③ <b>不能提交的时候按钮是不是真的不亮</b>。</p></div>',
  rows: [
    ['业务经理 · 销项发票导入', '空 / 填了一半 / 可提交', 'sales',
      [['mine', '① 空态：选来源'], ['mine#half', '② 填了一半：一张都没勾，按钮该灰'], ['mine#ok', '③ 可提交：与票面一致']]],
    ['物采 · 进项发票核销', '空 / 有差异 / 可核销', 'purchase',
      [['mine', '① 空态：只有上传卡'], ['mine#ivbad', '② 有差异：差多少要写出来'],
       ['mine#ivbad2', '②之二 滑到底：不能核销时按钮在不在'], ['mine#ivok', '③ 对平'],
       ['mine#ivok2', '③之二 滑到底：核销按钮']]],
    ['物采 · 对建龙结算单', '空 / 有差异 / 可回填', 'purchase',
      [['mine#se0', '① 空态：只有上传卡'], ['mine#sebad', '② 比对完：不符/未登记/多出'],
       ['mine#seok', '③ 全部对上'], ['mine#seok2', '③之二 滑到底：回填按钮']]],
  ],
  sales: {
    todo: 3,
    mine:        host(Object.assign({}, mineSales, { siOpen: true, siWrite: true }), SI({ step: 'pick' })),
    'mine#half': host(Object.assign({}, mineSales, { siOpen: true, siWrite: true }),
      SI({ step: 'match', orders: ORD(false), selN: 0, selAmt: '0.00', diff: '409,610.00', diffBad: true })),
    'mine#ok':   host(Object.assign({}, mineSales, { siOpen: true, siWrite: true }),
      SI({ step: 'match', orders: ORD(true), selN: 2, selAmt: '409,610.00', diff: '0.00', diffBad: false })),
  },
  purchase: {
    todo: 2,
    mine:         host(Object.assign({}, minePur, { ivOpen: true, ivWrite: true }), IV({})),
    'mine#ivbad': host(Object.assign({}, minePur, { ivOpen: true, ivWrite: true }),
      IV({ fileName: '建龙进项发票_0919.zip', head: HEAD, checks: CK_BAD, verdict: 'bad',
           invoices: INVS, rows: ROWS, showRows: true, unsettled: 32 })),
    'mine#ivok':  host(Object.assign({}, minePur, { ivOpen: true, ivWrite: true }),
      IV({ fileName: '建龙进项发票_0919.zip', head: HEAD, checks: CK_OK, verdict: 'ok',
           invoices: INVS, rows: [], showRows: false })),
    'mine#se0':   host(Object.assign({}, minePur, { seOpen: true, seWrite: true }), SE({})),
    'mine#sebad': host(Object.assign({}, minePur, { seOpen: true, seWrite: true }),
      SE({ fileName: '建龙结算单_0917.xlsx', stat: SE_STAT,
           diffGroups: [{ key: 'd1', truck: '晋M·A3721', date: '09-17', project: '闻喜承岳库',
             rows: [{ sshort: 'Φ12', qty: '30.260', ourQty: '30.100', diffText: '+0.160 吨' }] }],
           missGroups: [{ key: 'm1', truck: '晋M·K2261', date: '09-15', project: '闻喜承岳库',
             rows: [{ sshort: 'Φ18', qty: '32.000', amount: '108,160' }], n: 1, qty: '32.000', amount: '108,160' }],
           extraList: [{ sshort: 'Φ25', truck: '晋M·F6603', date: '09-17', qty: '33.400' }],
           okGroups: [] })),
    'mine#seok':  host(Object.assign({}, minePur, { seOpen: true, seWrite: true }),
      SE({ fileName: '建龙结算单_0917.xlsx', stat: { matched: 11, diff: 0, missing: 0, extra: 0, redPaired: 0, redAlone: 0 },
           diffGroups: [], missGroups: [], extraList: [],
           okGroups: [{ key: 'o1', truck: '晋M02327D', date: '09-16', code: 'RK20260916-03',
             rows: [{ sshort: 'Φ20', qty: '36.358', price: '3,860', amount: '140,341.88' }] }],
           showOk: false })),
  },
};
// ── 「滑到底」那三帧：内容长，按钮在折线以下，不滚就拍不到 ───────────────
module.exports.purchase['mine#ivbad2'] = host(
  Object.assign({}, minePur, { ivOpen: true, ivWrite: true }),
  IV({ fileName: '建龙进项发票_0919.zip', head: HEAD, checks: CK_BAD, verdict: 'bad',
       invoices: INVS, rows: ROWS, showRows: true, unsettled: 32 }), 1400);
module.exports.purchase['mine#ivok2'] = host(
  Object.assign({}, minePur, { ivOpen: true, ivWrite: true }),
  IV({ fileName: '建龙进项发票_0919.zip', head: HEAD, checks: CK_OK, verdict: 'ok',
       invoices: INVS, rows: [], showRows: false }), 900);
module.exports.purchase['mine#seok2'] = host(
  Object.assign({}, minePur, { seOpen: true, seWrite: true }),
  SE({ fileName: '建龙结算单_0917.xlsx', stat: { matched: 11, diff: 0, missing: 0, extra: 0, redPaired: 0, redAlone: 0 },
       diffGroups: [], missGroups: [], extraList: [],
       okGroups: [{ key: 'o1', truck: '晋M02327D', date: '09-16', code: 'RK20260916-03',
         rows: [{ sshort: 'Φ20', qty: '36.358', price: '3,860', amount: '140,341.88' }] }],
       showOk: false }), 600);
