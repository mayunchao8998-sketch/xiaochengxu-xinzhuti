// 第 10 组 · 改错三步：detail 的「改」入口 + 已结算两支 + 送出去那一行（2026-09-20 代码 1 落）
//   cd docs/ui-preview/rt && node render2.js ../20260920-第10组-改错三步.html ./flow37-第10组.js
// 怎么打开的：`detail` 是**二级页**（流水页点一张单 navigateTo 进来），返回箭头在、页签条不在。
const ITEMS = [
  { spec: 'Φ14×12', heat: 'H2609113', pieces: 60, weight: '38.420', costPrice: '3,860', settled: false, salePrice: '' },
  { spec: 'Φ16×12', heat: '', pieces: 42, weight: '27.300', costPrice: '3,840', settled: false, salePrice: '' },
];
const O = { code: 'CK20260918-07', mode: 'out', weight: '65.720', pieces: 102, grade: 'HRB400E',
  truck: '晋M·A3721', voided: false, fromSettle: false,
  partyLabel: '客户名称', party: '山西台头化工建设有限公司',
  dateLabel: '出库日期', date: '2026-09-18',
  ticketLabel: '出库单号', ticketNo: 'CK-202609-1187',
  driver: '李有福', phoneShow: '137****2222', idMask: '1408****…3271',
  isSale: false, saleSettled: false };
const CHAIN = [ { k: '已开单', s: 'done' }, { k: '已出库', s: 'done' }, { k: '待盖章件', s: 'cur' }, { k: '已装订', s: '' } ];

const base = { gx: 0, gy: 0, ready: true, o: O, items: ITEMS, chain: CHAIN, chainHint: '',
  actualW: true, actualAlerts: [], alertAck: false, alertOpen: false, alertsShown: [], alertsMore: 0,
  canApprove: false, editInfo: null, editsOpen: false, stateLine: '',
  canFix: true, canFixItems: true, canApply: true, hasSettled: false, sealed: false, unsealed: false,
  pendFix: {}, pendItems: [], hasPendItems: false, pendingReq: null };
const pg = (o, scroll) => ({ nav: '单据详情', back: true, scroll: scroll || 0, data: Object.assign({}, base, o) });

module.exports = {
  title: '第 10 组 · 改错三步（detail 的「改」）',
  intro: '<div class="x-intro"><h1>第 10 组：改错三步 —— <b>「改」长在错的那个数旁边</b></h1>'
    + '<p><b>怎么打开的</b>：`detail` 是<b>二级页</b>（流水页点一张单进来），返回箭头在、页签条不在。</p>'
    + '<p><b>这一组是代码 1 验不了的那部分</b> —— 它自己说「纯 CLI 看不到渲染，我没假装看过」。所以专看挤不挤：</p>'
    + '<p>① <code>.fixno</code> / <code>.fxto</code> / <code>.fixpend</code> 三处版面；'
    + '② <b>七行「改」+ 货物行两格「改」挤不挤</b>，尤其件数/吨数<b>两个「改」会不会挨太近造成误点</b>（热区 7–9mm）；'
    + '③ 已结算两支新文案<b>放不放得下、会不会折成两行难看</b>；'
    + '④ <b>★ 最长那一行 <code>36.420 → 38.200 等领导批 · 撤回</code> 挤不挤、「撤回」热区够不够</b>。</p>'
    + '<p>顺带核两件：<b>车牌的「改」在「司机·运输详情」里，顶上那块蓝牌没动</b>（用户定死保持原样）；'
    + '<b>电话/证件号弹层里拿到的是打码值</b>（弹层会留在截图里）。</p></div>',
  rows: [['库管', '可改 / 送出去了 / 已结算 / 已封账', 'keeper',
    [['detail', '① 可改：七行都带「改」'],
     ['detail#goods', '①之二 滑到货物行：两格各带「改」'],
     ['detail#pend', '★② 送出去了：36.420 → 38.200 等领导批 · 撤回'],
     ['detail#settled', '③ 已结算未封账：两句 + 申请撤销结算'],
     ['detail#sealed', '④ 已封账：只有一句']]]],
  keeper: {
    todo: 4,
    detail:          pg({}, 120),
    'detail#goods':  pg({}, 300),
    'detail#pend':   pg({ pendItems: [{ w: { to: '38.200' } }, {}], hasPendItems: true,
                          pendingReq: { mine: true, byName: '马超', typeText: '改吨数', reason: '过磅实发比开单多' },
                          canFixItems: false }, 300),
    'detail#settled':pg({ hasSettled: true, sealed: false, canFixItems: false }, 430),
    'detail#sealed': pg({ hasSettled: true, sealed: true, canFixItems: false }, 430),
  },
};
