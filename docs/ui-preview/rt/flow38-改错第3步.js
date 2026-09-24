// 改错三步 · 第 3 步「填」：detail 的 openFix 输入弹层（detail/index.wxml:509）
//   cd docs/ui-preview/rt && node render2.js ../20260920-改错第3步-输入弹层.html ./flow38-改错第3步.js
// 怎么打开的：在 detail（二级页）上点某个数旁边的「改」→ 本页半屏弹层，不跳页。
// **mask-close 一律 false**（点遮罩是误触，不该有毁掉他填的东西的权力）——所以图上要能看见 ✕ 在哪。
const ITEMS = [
  { spec: 'Φ14×12', heat: 'H2609113', pieces: 60, weight: '38.420', costPrice: '3,860', settled: false, salePrice: '' },
  { spec: 'Φ16×12', heat: '', pieces: 42, weight: '27.300', costPrice: '3,840', settled: false, salePrice: '' },
];
const O = { code: 'CK20260918-07', mode: 'out', weight: '65.720', pieces: 102, grade: 'HRB400E',
  truck: '晋M·A3721', voided: false, fromSettle: false,
  partyLabel: '客户名称', party: '山西台头化工建设有限公司',
  dateLabel: '出库日期', date: '2026-09-18', ticketLabel: '出库单号', ticketNo: 'CK-202609-1187',
  driver: '李有福', phoneShow: '137****2222', idMask: '1408****…3271', isSale: false, saleSettled: false };
const base = { gx: 0, gy: 0, ready: true, o: O, items: ITEMS, chain: [], chainHint: '',
  actualW: true, actualAlerts: [], alertAck: false, alertOpen: false, alertsShown: [], alertsMore: 0,
  canApprove: false, editInfo: null, editsOpen: false, stateLine: '',
  canFix: true, canFixItems: true, canApply: true, hasSettled: false, sealed: false, unsealed: false,
  pendFix: {}, pendItems: [], hasPendItems: false, pendingReq: null,
  fixOpen: true, fixLabel: '', fixWas: '', fixVal: '', fixType: 'text', fixPh: '',
  fixWhy: '', fixWhyRequired: false, fixErr: '', fixBusy: false };
const pg = (o) => ({ nav: '单据详情', back: true, scroll: 300, tabHide: true,
  data: Object.assign({}, base, o), comp: { 'sheet': { show: true } } });

module.exports = {
  title: '改错三步 · 第 3 步「填」（输入弹层）',
  intro: '<div class="x-intro"><h1>改错第 3 步：<b>点了「改」之后弹出来的那一层</b></h1>'
    + '<p><b>这是「改错压成三步」的核心</b>——前面那些「改」按钮都只是通往这儿的门，<b>真正办事的地方是它</b>，'
    + '而在这张图之前<b>没有人看过它长什么样</b>。</p>'
    + '<p>验五件：① <b>原值摆出来没有</b>（他要对着原值改，屏幕上得有东西可对）；'
    + '② 输入框类型对不对（改数＝数字键盘）+ <code>cursor-spacing</code> 有没有留键盘余地；'
    + '③ <b>原因那一栏在「必填」和「选填」两种情形下分不分得出来</b>；'
    + '④ <b>按钮写的是「提交给领导」，不是「保存」</b>，副标题「改完要领导批准」；'
    + '⑤ <b>foot 那颗按钮通不通栏</b>（这是今天扫出来缺 <code>.foot</code> 的四处之一，已改，这一帧正好验）。</p>'
    + '<p><b>还要顺带看一件</b>：<code>mask-close</code> 已改成 <b>一律 false</b>（点遮罩是误触，'
    + '不该有毁掉他填的东西的权力）——<b>遮罩锁了之后，他还看得见怎么关吗？✕ 在不在、找不找得到？</b></p></div>',
  rows: [['库管', '改吨数（必填原因）/ 改车牌（选填）/ 提交中 / 服务端拒了', 'keeper',
    [['detail#empty', '① 刚点开：还没填（他看到的第一眼）'],
     ['detail', '② 改吨数：原因必填'],
     ['detail#plate', '③ 改车牌：原因选填'],
     ['detail#busy', '④ 提交中：按钮不亮'],
     ['detail#err', '⑤ 服务端拒了：他填的数一个不丢']]]],
  keeper: {
    todo: 4,
    // 涉钱的图：喂进去的原值和新值要能对上 —— 36.420 → 38.200，和第 10 组那一组数同源
    'detail#empty':pg({ fixLabel: '吨数', fixWas: '36.420', fixVal: '', fixType: 'digit',
                        fixPh: '填新的吨数', fixWhyRequired: true, fixWhy: '' }),
    detail:        pg({ fixLabel: '吨数', fixWas: '36.420', fixVal: '38.200', fixType: 'digit',
                        fixPh: '填新的吨数', fixWhyRequired: true, fixWhy: '' }),
    'detail#plate':pg({ fixLabel: '车牌', fixWas: '晋M·A3721', fixVal: '晋M·A3271', fixType: 'text',
                        fixPh: '填新的车牌', fixWhyRequired: false, fixWhy: '' }),
    'detail#busy': pg({ fixLabel: '吨数', fixWas: '36.420', fixVal: '38.200', fixType: 'digit',
                        fixPh: '填新的吨数', fixWhyRequired: true, fixWhy: '过磅实发比开单多 1.78 吨',
                        fixBusy: true }),
    'detail#err':  pg({ fixLabel: '吨数', fixWas: '36.420', fixVal: '38.200', fixType: 'digit',
                        fixPh: '填新的吨数', fixWhyRequired: true, fixWhy: '过磅实发比开单多 1.78 吨',
                        fixErr: '这张单已经被别人提过一次修改申请，等领导批完再提' }),
  },
};
