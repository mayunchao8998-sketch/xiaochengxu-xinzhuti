// 「未上传单据照片」那一行的两种视角（2026-09-20）
//   cd docs/ui-preview/rt && node render2.js ../20260920-两种视角-单据照片.html ./flow42-两种视角.js
// 库管/运维：照旧「未上传单据照片」+「核实到货 · 拍凭证」那颗按钮；
// 非库管：改成「单据照片由库管在「核实到货」里补。不影响你这边的操作。」——**而且没有那颗按钮**。
const ITEMS = [
  { spec: 'Φ14×12', heat: 'H2609113', pieces: 60, weight: '38.420', costPrice: '3,860', settled: false, salePrice: '' },
];
const O = { code: 'RK20260918-03', mode: 'in', weight: '38.420', pieces: 60, grade: 'HRB400E',
  truck: '晋M·A3721', voided: false, fromSettle: false,
  partyLabel: '供应商', party: '山西建龙实业有限公司', dateLabel: '入库日期', date: '2026-09-18',
  ticketLabel: '入库单号', ticketNo: 'RK-202609-1803', driver: '李有福',
  phoneShow: '137****2222', idMask: '1408****…3271', isSale: false, saleSettled: false,
  todoSealed: false, todoSealedWhy: '', todoSealedBy: '', todoSealedAt: '' };
const base = { gx: 0, gy: 0, ready: true, o: O, items: ITEMS,
  chain: [{ k: '已开单', s: 'done' }, { k: '已入库', s: 'done' }, { k: '待核实', s: 'now' }, { k: '已装订', s: '' }],
  chainHint: '', actualW: false, actualAlerts: [], alertAck: false, alertOpen: false,
  alertsShown: [], alertsMore: 0, canApprove: false, editInfo: null, editsOpen: false, stateLine: '',
  canFix: false, canFixItems: false, canApply: false, hasSettled: false, sealed: false, unsealed: false,
  pendFix: {}, pendItems: [], hasPendItems: false, pendingReq: null, canSeal: false,
  imgs: [], fixOpen: false, corrOpen: false };
const dp = (o, scroll) => ({ nav: '单据详情', back: true, scroll: scroll || 620,
  data: Object.assign({}, base, o) });

module.exports = {
  title: '「未上传单据照片」的两种视角',
  intro: '<div class="x-intro"><h1>同一行字，两种人看到的不一样</h1>'
    + '<p><b>病根</b>：原来所有人看到的都是「未上传单据照片」六个字。'
    + '而物采<b>既动不了</b>（核实到货只有库管能点），<b>这件事又和他要办的事（进项票核销）无关</b>——'
    + '于是<b>卡在这儿问了 8 天</b>。撞微信 1.1「避免页面上出现与用户的决策和操作无关的干扰因素」。</p>'
    + '<p>验两件：① <b>库管那遍</b>：照旧六个字 + 「核实到货 · 拍凭证」那颗按钮；'
    + '② <b>物采那遍</b>：那句话在，<b>而且那颗按钮一个都看不到</b>。</p></div>',
  rows: [
    ['库管', '照旧 + 能动手', 'keeper', [['detail', '① 库管：「未上传单据照片」+ 拍凭证按钮']]],
    ['物采', '说清谁能补、影不影响我', 'purchase', [['detail', '② 物采：一句话，没有按钮']]],
  ],
  keeper:   { todo: 3, detail: dp({ canVerify: true,  inUnverified: true }) },
  purchase: { todo: 2, detail: dp({ canVerify: false, inUnverified: true }) },
};
