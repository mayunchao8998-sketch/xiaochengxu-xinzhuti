// 豁免盖章出库单 · 四帧（2026-09-20 代码照规格落完之后）
//   cd docs/ui-preview/rt && node render2.js ../20260920-豁免四帧.html ./flow44-豁免四帧.js
const ITEMS = [{ spec: 'Φ20 HRB400E 12m', heat: '', pieces: 42, weight: '25.600', costPrice: '', settled: false, salePrice: '3,980' },
               { spec: 'Φ22 HRB400E 12m', heat: '', pieces: 20, weight: '11.839', costPrice: '', settled: false, salePrice: '3,960' }];
const O = { code: 'TH-0904-03', mode: 'out', weight: '37.439', pieces: 62, grade: 'HRB400E',
  truck: '晋M·C0916', voided: false, fromSettle: false,
  partyLabel: '客户名称', party: '运城中铁建设有限公司', dateLabel: '出库日期', date: '2026-09-04',
  ticketLabel: '提货单号', ticketNo: 'TH-0904-03', driver: '李建军',
  phoneShow: '138****2207', idMask: '1427****…2217', isSale: true, saleSettled: false,
  wbRequired: true, wbDone: false, wbWaived: false, wbWaivedWhy: '', wbWaivedBy: '', wbWaivedAt: '',
  todoSealed: false, todoSealedWhy: '', todoSealedBy: '', todoSealedAt: '' };
const base = { gx: 0, gy: 0, ready: true, o: O, items: ITEMS,
  chain: [{ k: '已开单', s: 'done' }, { k: '已出库', s: 'done' }, { k: '待盖章件', s: 'now' }, { k: '已装订', s: '' }],
  chainHint: '', actualW: false, actualAlerts: [], alertAck: false, alertOpen: false,
  alertsShown: [], alertsMore: 0, canApprove: false, editInfo: null, editsOpen: false, stateLine: '',
  canFix: false, canFixItems: false, canApply: false, hasSettled: false, sealed: false, unsealed: false,
  pendFix: {}, pendItems: [], hasPendItems: false, pendingReq: null,
  canSeal: true, canVerify: false, inUnverified: false, waiveWhy: '',
  fixOpen: false, corrOpen: false };
const dp = (o, scroll) => ({ nav: '单据详情', back: true, scroll: scroll || 760,
  data: Object.assign({}, base, o) });
const WAIVED = Object.assign({}, O, { wbWaived: true,
  wbWaivedWhy: '盖章单在库房丢了，实物已发走，客户已签收', wbWaivedBy: '马总', wbWaivedAt: '09-20 15:10' });

module.exports = {
  title: '豁免盖章出库单 · 四帧',
  intro: '<div class="x-intro"><h1>豁免盖章出库单 —— 代码照规格落完之后</h1>'
    + '<p><b>这条路为什么存在</b>：08-30 之后建的单都带「必须有盖章出库单」这道卡口，'
    + '<b>一旦那张单传不上去，这一笔永远卡死、全项目没有任何人能放行</b>。'
    + '依据：微信官方 2.3「<b>杜绝异常状态下，用户莫名其妙又无处可去</b>」。</p>'
    + '<p>验四件：① 原因框<b>在按钮上面</b>、空的时候<b>按钮点不动</b>；'
    + '② 放行之后那条状态条<b>永久显示</b>；③ <b>「撤销豁免」一眼看得出能点</b>（下划线）；'
    + '④ <b>★「已豁免」和「已封账关闭」同时出现时分不分得开</b>——两块底色一样，靠左边那道竖标分色。</p></div>',
  rows: [['领导 / 运维', '空原因 / 填了原因 / 已豁免 / 两块同时出现', 'keeper',
    [['detail', '① 原因空：按钮是浅的、点不动'],
     ['detail#why', '② 填了原因：按钮亮（琥珀）'],
     ['detail#done', '③ 已豁免：状态条常驻 + 撤销豁免'],
     ['detail#both', '★④ 已豁免 + 已封账关闭同时出现']]]],
  keeper: {
    todo: 3,
    detail:        dp({}),
    'detail#why':  dp({ waiveWhy: '盖章单在库房丢了，实物已发走，客户已签收' }),
    'detail#done': dp({ o: WAIVED }),
    'detail#both': dp({ o: Object.assign({}, WAIVED, { todoSealed: true,
                     todoSealedWhy: '这一笔走不完了，从待办里摘掉', todoSealedBy: '马总', todoSealedAt: '09-20 15:12' }) }),
  },
};
