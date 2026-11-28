// 建议结果账（N09）两页共用的取数与排版：服务端给毛利（FIFO）、吨数、回款阶段；这里只负责写成「关联销售 X 吨，账本毛利 Y 元」，
// 不算账。毛利缺项就写缺项，不出数；费用不全净收益不出。
function ton(milli) {
  return (Math.round(Number(milli)) / 1000).toFixed(3);   // 吨：一律 3 位（问346）
}
function yuan(fen) {
  const v = Math.abs(Math.round(Number(fen))) / 100;   // 元：2 位加千分位（问346）
  return (Number(fen) < 0 ? '−' : '') + v.toFixed(2).replace(/\B(?=(\d{3})+\.)/g, ',');
}
const PAY = { paid: { t: '回款已齐', c: 'ok' }, part: { t: '回款中', c: 'warm' }, none: { t: '未回款', c: 'gray' }, unknown: { t: '回款未知', c: 'gray' } };
function payTag(stage) { return PAY[stage] || PAY.unknown; }
// 385-17：列表行两个数走数格（标签在上、数字在下），不再写成一句话让数字被折断
function ledgerCells(l) {
  if (!l || l.state !== 'ok') return null;
  return [{ k: '关联销售（吨）', v: ton(l.quantityMilli) }, { k: '账本毛利（元）', v: yuan(l.grossFen) }];
}
function ledgerLine(l) {
  if (!l || l.state !== 'ok') return '关联销售缺失，账本毛利不报';
  return '关联销售 ' + ton(l.quantityMilli) + ' 吨，账本毛利 ' + yuan(l.grossFen) + ' 元';
}
const mmdd = d => (d ? String(d).slice(5) : '');
function bookVM(d) {
  const h = d.head || {};
  return {
    head: { advice: h.advice, approved: h.approved,
      qty: h.quantityMilli === null ? '—' : ton(h.quantityMilli), gross: h.grossFen === null ? '—' : yuan(h.grossFen), pend: h.grossFen === null },
    items: (d.items || []).map(i => ({ caseId: i.caseId, title: i.title, line: ledgerLine(i.ledger), cells: ledgerCells(i.ledger), tag: payTag(i.pay) }))
  };
}
const DEC = { approve: '采纳', reject: '不采纳', defer: '暂缓' };
function detailVM(d) {
  const a = d.advice || {}, dc = d.decision, dd = d.docs || {}, p = d.pay || {};
  const steps = [];
  steps.push({ n: 1, h: 'AI 建议', s: [mmdd(a.at), (require('../../utils/aiTrade.js').TYPE_NAME[a.type] || a.type), a.specKey].filter(Boolean).join(' ') + (a.quantityMilli ? ' ' + ton(a.quantityMilli) + ' 吨' : '') });
  steps.push({ n: 2, h: '领导决定', s: dc ? [dc.by, DEC[dc.decision] || '', mmdd(dc.at)].filter(Boolean).join(' ') : '尚未决定' });
  steps.push({ n: 3, h: '单据', s: dd.orders ? [(dd.plans || []).length ? '提计划 ' + dd.plans.join('、') : '', '已出库 ' + ton(dd.shippedMilli) + ' 吨'].filter(Boolean).join(' ') : '尚未出单' });
  const tag = payTag(p.stage);
  steps.push({ n: 4, h: '回款', s: p.stage === 'unknown' ? '回款情况未知' : '已到账 ' + ton(p.paidMilli) + ' 吨，余 ' + ton(p.totalMilli - p.paidMilli) + ' 吨未到', tag: dd.orders ? tag : null, warm: p.stage === 'part' });
  steps.push({ n: 5, h: '账本毛利', s: ledgerLine(d.ledger), big: true });
  const f = d.fees || {};
  return { title: d.title, steps: steps,
    fees: [{ k: '运费', v: f.freight ? '已录' : '缺', bad: !f.freight }, { k: '利息', v: f.interest ? '已算' : '未算', bad: !f.interest }, { k: '杂费', v: f.other ? '已录' : '缺', bad: !f.other }],
    net: d.net === null || d.net === undefined ? null : yuan(d.net) };
}
module.exports = { ton, yuan, payTag, ledgerLine, bookVM, detailVM };
