// 封账关闭（2026-09-20 新做）：detail 的状态条 + 「重新打开」／mine 的批量弹层
//   cd docs/ui-preview/rt && node render2.js ../20260920-封账关闭.html ./flow41-封账关闭.js
const D1 = require('./data.js');
const ITEMS = [
  { spec: 'Φ14×12', heat: 'H2609113', pieces: 60, weight: '38.420', costPrice: '3,860', settled: false, salePrice: '' },
  { spec: 'Φ16×12', heat: '', pieces: 42, weight: '27.300', costPrice: '3,840', settled: false, salePrice: '' },
];
const O = { code: 'RK20260712-04', mode: 'in', weight: '65.720', pieces: 102, grade: 'HRB400E',
  truck: '晋M·A3721', voided: false, fromSettle: false,
  partyLabel: '供应商', party: '山西建龙实业有限公司', dateLabel: '入库日期', date: '2026-07-12',
  ticketLabel: '入库单号', ticketNo: 'RK-202607-0412', driver: '李有福',
  phoneShow: '137****2222', idMask: '1408****…3271', isSale: false, saleSettled: false,
  todoSealed: false, todoSealedWhy: '', todoSealedBy: '', todoSealedAt: '' };
const CH_DONE = [{ k: '已开单', s: 'done' }, { k: '已入库', s: 'done' }, { k: '已核实', s: 'done' }, { k: '已装订', s: 'done' }];
const CH_STUCK = [{ k: '已开单', s: 'done' }, { k: '已入库', s: 'done' }, { k: '待核实', s: 'now' }, { k: '已装订', s: '' }];
const base = { gx: 0, gy: 0, ready: true, o: O, items: ITEMS, chain: CH_STUCK, chainHint: '',
  actualW: false, actualAlerts: [], alertAck: false, alertOpen: false, alertsShown: [], alertsMore: 0,
  canApprove: false, editInfo: null, editsOpen: false, stateLine: '',
  canFix: false, canFixItems: false, canApply: false, hasSettled: false, sealed: false, unsealed: false,
  pendFix: {}, pendItems: [], hasPendItems: false, pendingReq: null,
  canSeal: true, canVerify: false, inUnverified: false,
  fixOpen: false, corrOpen: false };
const dp = (o, scroll) => ({ nav: '单据详情', back: true, scroll: scroll || 0,
  data: Object.assign({}, base, o) });

// ── mine 批量弹层（领导）──────────────────────────────
const ROWS = [];
for (let i = 1; i <= 46; i++) {
  ROWS.push({ id: 'r' + i, code: 'RK202607' + String(10 + i).slice(-2) + '-0' + ((i % 7) + 1),
    date: '2026-0' + (6 + (i % 3)) + '-' + String(10 + (i % 19)).padStart(2, '0'),
    party: i % 3 === 0 ? '山西建龙实业有限公司' : '山晋国贸（直发）',
    weight: (20 + (i % 40) + i / 100).toFixed(3) });
}
const mineBoss = D1.boss.mine.data;
const mp = (o, sheetScroll) => ({ nav: '我的', tabHide: true, scroll: 0,
  data: Object.assign({}, mineBoss, { sealOpen: true, sealLoading: false, sealRows: [],
    sealWhy: '', sealErr: '', sealBusy: false }, o),
  comp: { 'sheet': { show: true } }, sheetScroll: sheetScroll || 0 });

module.exports = {
  title: '封账关闭 · 状态条 / 重新打开 / 批量弹层',
  intro: '<div class="x-intro"><h1>封账关闭 —— <b>给「永远走不完的单」一条出路</b></h1>'
    + '<p><b>为什么是新东西</b>：待办从来只会挂着、没有出路（全项目搜「忽略/关闭/挂账」零命中）。'
    + '现在给了一条：<b>只有领导和运维能关、必填原因、留痕、账上一个字不改</b>——'
    + '它只是<b>不再提醒</b>，<b>不假装已结算</b>。</p>'
    + '<p>验三件：① <b>关掉之后他看得出「这是被人关掉的」，而不是「办完了」</b>——两者不许长得一样；'
    + '② 批量弹层 46 笔<b>滚不滚得完、按钮上那个数字在不在屏幕里</b>；'
    + '③ <b>「重新打开」会不会被误认成关闭键</b>（Apple Modality：avoid buttons people might mistake for the dismiss button）。</p></div>',
  rows: [
    ['库管 / 领导 · 单据详情', '被关掉 vs 真办完，两者不许长得一样', 'keeper',
      [['detail', '① 被封账关闭：状态条 + 重新打开'],
       ['detail#done', '① 对照：真办完了（链子全走完，没有这条状态条）']]],
    ['领导 · 我的 → 封账关闭', '46 笔 / 滚到底 / 空态', 'boss',
      [['mine', '② 批量：逐笔列出，46 笔'],
       ['mine#bottom', '②之二 滑到底：原因框 +「关闭这 46 笔」'],
       ['mine#empty', '③ 没有需要关的单据']]],
  ],
  keeper: {
    todo: 3,
    detail:       dp({ o: Object.assign({}, O, { todoSealed: true,
                    todoSealedWhy: '建龙这批不再开票，实物 7 月已经拉走，账上留档即可',
                    todoSealedBy: '马总', todoSealedAt: '09-20 11:40' }) }, 700),
    'detail#done':dp({ chain: CH_DONE }, 700),
  },
  boss: {
    todo: 3,
    mine:          mp({ sealRows: ROWS }),
    'mine#bottom': mp({ sealRows: ROWS, sealWhy: '建龙这批不再开票，实物早已拉走，账上留档即可' }, 4000),
    'mine#empty':  mp({ sealRows: [] }),
  },
};
