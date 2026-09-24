// 节点链第四态「停住了」· 四态并排（2026-09-20 规格 docs/规格-节点链出事了那一态-20260920.md，代码 1 已落）
//   cd docs/ui-preview/rt && node render2.js ../20260920-节点链四态.html ./flow39-节点链四态.js
// 怎么打开的：客户那条在「我的计划」（guest 的页签页）；业务经理那条在「计划」（sales 的页签页）。
//   两条都是页签页、栈深 1、无返回箭头、页签条在。
const K = ['提交', '确认', '审批', '提货', '完成'];
// 照 buildChainMy 的产出手摆：i<phase→done，i===phase→now，i===errAt→'error'+tone
const mk = (phase, errAt, tone) => K.map((k, i) => {
  let s = i < phase ? 'done' : (i === phase ? 'now' : '');
  if (i === errAt) s = 'error' + (tone ? ' ' + tone : '');
  return { k, s };
});
const card = (o) => Object.assign({
  _id: 'p1', code: 'JH-20260919-003', tone: 'amber', stText: '', submitText: '09-19 提交',
  note: '', w: '81.000', chain: [], action: '', nextText: '',
  canCall: true, needHelp: false, salesName: '王建军', salesPhone: '13700001111',
  open: false, trucks: [], canCancel: false, canLockAct: false, withdrawReq: null
}, o);
const page = (cards) => ({ nav: '我的计划', scroll: 0, data: {
  gx: 0, gy: 0, loading: false, error: false, previewing: false, seg: 'live',
  cntAll: 6, sumW: '642.000', cntLive: cards.length, shown: cards, plans: cards } });

// ── 客户（guest）四张卡：正常 / 退回 / 锁价到期 / 自己撤 ──────────────
const C_NOW = card({ _id: 'c1', code: 'JH-20260919-003', tone: 'amber', stText: '待领导审批',
  chain: mk(2, -1, ''), action: '', nextText: '业务经理已确认，你不用操作' });
const C_REJ = card({ _id: 'c2', code: 'JH-20260918-011', tone: 'red', stText: '已退回',
  chain: mk(2, 2, ''), action: '改这张单', nextText: '改好后可重新提交', needHelp: true });
const C_EXP = card({ _id: 'c3', code: 'JH-20260915-002', tone: 'amber', stText: '锁价已到期',
  chain: mk(3, 3, 'soft'), action: '重新提一张',
  nextText: '货已放回现货，需要的话可以重新提', needHelp: true });
const C_CAN = card({ _id: 'c4', code: 'JH-20260914-007', tone: 'gray', stText: '已撤回',
  chain: mk(1, 1, 'mute'), action: '重新提一张', nextText: '需要的话可以重新提' });

// ── 业务经理（sales）两张：退回 / 撤回（原来这一张写着「卡在确认」）────
const S_BASE = { customerName: '山西台头化工建设有限公司', payModeText: '先款后货', t: '09-18 16:40',
  rejected: false, credit: false, rejNote: '', open: false, rows: [] };
const salesPage = (list) => ({ nav: '计划', scroll: 0, data: {
  gx: 0, gy: 0, loading: false, error: '', seg: 'mine', inbox: [], mine: list,
  isSales: true, poolN: 0, doneN: 0 } });
const S_REJ = Object.assign({}, S_BASE, { _id: 's1', rejected: true, rejNote: '这批规格本月已超计划量',
  chain: mk(2, 2, ''), action: '', nextText: '' });
const S_CAN = Object.assign({}, S_BASE, { _id: 's2', t: '09-14 09:12',
  chain: mk(1, 1, 'mute'), action: '', nextText: '' });

module.exports = {
  title: '节点链第四态「停住了」· 四态并排',
  intro: '<div class="x-intro"><h1>节点链第四态：<b>停住了</b>（红 / 琥珀 / 灰）</h1>'
    + '<p><b>病根</b>：链子原来只有三种态（走过 / 正在走 / 还没走），<b>没有第四种</b>。'
    + '所以<b>被退回的单和正在等审批的单画得一模一样</b> —— 链子在说一件不成立的事。'
    + '依据第一手：蚂蚁 Ant Design <code>Steps</code> 的状态是 wait / process / finish / <b>error</b>，error 是一等状态。</p>'
    + '<p><b>三种「停住」不许合并成一种</b>：① 他做错了要改＝<b>红</b>；'
    + '② <b>锁价到期自动退回＝琥珀</b>（<b>他没动过手</b>，货和价一起退了 —— 用红等于责备他，用灰等于当成他自己撤的）；'
    + '③ 他自己撤的＝<b>灰</b>，停在他撤时走到的那一环。</p>'
    + '<p>验五件：① 两个壳（nodecard / docchain）画出来是不是一样；② 红/琥珀/灰一眼分不分得开（<b>尤其琥珀和灰</b>）；'
    + '③ <b>转成灰度还分不分得出</b>（只靠颜色传达状态是无障碍上最常见的错）；④ 停住之后的连线虚线够不够明显；'
    + '⑤ 出路按钮和「联系业务经理」挤不挤。</p></div>',
  rows: [
    ['客户 · 我的计划', '正常 / 退回 / 锁价到期 / 自己撤', 'guest',
      [['myplan', '① 对照：正在走（第 3 环 now，琥珀实心）'],
       ['myplan#rej', '② 已退回：红 + 「改这张单」'],
       ['myplan#exp', '③ 锁价到期：琥珀 + 「重新提一张」'],
       ['myplan#can', '④ 自己撤回：灰，停在第 2 环']]],
    ['业务经理 · 计划', '同一套壳，另一个页面', 'sales',
      [['salesplan', '⑤ 退回（红）+ 撤回（灰）—— 撤回那张原来写着「卡在确认」']]],
  ],
  guest: { todo: 0,
    myplan:       page([C_NOW]),
    'myplan#rej': page([C_REJ]),
    'myplan#exp': page([C_EXP]),
    'myplan#can': page([C_CAN]) },
  sales: { todo: 3, salesplan: salesPage([S_REJ, S_CAN]) },
};
