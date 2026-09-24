// 规格③A 落地复核（小程序 2026-09-18 晚已落：整组挪顶、封账+改过合成 stateLine、告警 .acked 收一行）。原注：：detail 页四块提示（待审批 / 实发告警 / 改过 N 次 / 封账）现状叠起来多高。
//   node render2.js ../20260918-detail提示叠加-现状.html ./flow20.js
// 落地后（整组挪顶、封账+改过合并、告警知悉后收一行）再跑一遍对账：最坏 ≤ 480rpx。
const f2 = require('./flow2.js');
const baseD = JSON.parse(JSON.stringify(f2.keeper.detail.data));
const mk = (extra) => ({ nav: '单据详情', scroll: 0, data: Object.assign({}, baseD, { canApply: true, canApprove: true, logs: [], logsShown: [] }, extra) });
const PEND = { byName: '马芸超（代李杰）', typeText: '修改', reason: '销售单价录错，应为 3,400 元/吨', mine: false };
const EDIT = { count: 2, last: '马芸超 改 · 王总 批 · 09-18 14:02', reexport: true, unsealedBefore: false };
const ALERTS = ['晋M·C0916 实发 41.250 吨，超过单车上限 40 吨', 'Φ20 HRB400E 12m 实发比计划多 1.250 吨（+8.3%）', 'Φ22 HRB400E 12m 实发比计划少 0.600 吨（−5.0%）'];
const EDITS = [
  { n: 2, reqId: 'r2', at: '09-18 14:02', by: '马芸超（代李杰）', approvedBy: '王总', reason: '销售单价录错',
    diffs: [{ label: '销售单价', from: '3,500', to: '3,400', money: true, down: true, note: '↓100 元/吨 · 影响金额 −3,600 元' }, { label: '司机', from: '张三', to: '李四' }] },
  { n: 1, reqId: 'r1', at: '09-16 09:30', by: '李杰', approvedBy: '王总', reason: '车牌录错', diffs: [{ label: '车牌号', from: '晋M·C0961', to: '晋M·C0916' }] },
];
const ST = { sealed: true, stateLine: '已封账 · 改过 2 次', editInfo: EDIT, editsOpen: false, editsShown: [], editsMore: 0 };
const AL = { actualAlerts: ALERTS, alertsShown: ALERTS, alertsMore: 0, alertOpen: false };
module.exports = {
  title: 'detail 提示叠加 · 落地复核',
  intro: '<div class="x-intro"><h1>detail 提示叠加 · 落地复核</h1><p>对规格③A 的高度账：最坏（三块齐、告警未知悉）≤ 480rpx。</p></div>',
  rows: [['detail', '提示组已挪到单据链路之后', 'x', [['detail#a', '只有状态条（最常见）'], ['detail#b', '三块齐 · 未知悉（最坏）'], ['detail#c', '三块齐 · 已知悉'], ['detail#d', '状态条点开 · 逐次对照']]]],
  x: { todo: 0,
    'detail#a': mk(ST),
    'detail#b': mk(Object.assign({}, ST, AL, { pendingReq: PEND, alertAck: false })),
    'detail#c': mk(Object.assign({}, ST, AL, { pendingReq: PEND, alertAck: true })),
    'detail#d': mk(Object.assign({}, ST, { editsOpen: true, editsShown: EDITS })),
  },
};
