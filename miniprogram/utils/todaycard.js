// 2026-10-05 甲-2 D09：各岗首屏「今天要处理」——格子按该岗 qTodo mine 实际有的项（n>0）画，有几项画几格、不凑数；
// 格名为原文缩写（对照表：docs/设计/五页预览-20261005/说明.md「格名 → 原文标签」），表里没有的照原文。
// 领导审批页、业务经理计划页、settle 三处同一份（settle 跨岗一致）。
const SHORT = {
  '客户提了计划，等你审核': '客户计划待审核',
  '计划已批准，等你补司机车牌': '计划待补车牌',
  '锁货待提，出提货单前补齐司机': '锁货待补司机',
  '出库单已核定实发，销售结算单还没开': '待开结算单',
  '已结算，销项发票还没开': '待开销项票',
  '采购单还没跟建龙对结算': '采购单待对结算',
  '需用计划等我审批': '需用计划',
  '改单申请等我审批': '单据申请',
  '有人注册等我通过': '注册申请',
  '亏损单等我放行': '亏损待放行',
  '计划已批准，提货申请单还没导出': '提货申请单待导出',
  '库房出库单已传齐，等你确认无误': '出库单待确认',
  '入库单到了，到货通知单还没导出': '到货通知单待导出'
};
// 各页取哪几项：labels（按原文标签）或 gos（按去向）二选一
const PICK = {
  planapprove: { labels: ['改单申请等我审批', '有人注册等我通过', '需用计划等我审批', '亏损单等我放行'] },
  salesplan: { labels: ['客户提了计划，等你审核', '计划已批准，等你补司机车牌', '锁货待提，出提货单前补齐司机'] },
  settle: { gos: ['settle', 'planexport', 'saleinvoice'] },   // 同原 settle loadTodo（只取 mine 里这三种 go）
  // 10-06 wfk：库管出入库两段（定稿 各岗首屏化 / 送用户-库管出入库A；装订提醒月末才有，说明.md 注明实际多一格）
  planexport: { labels: ['计划已批准，提货申请单还没导出', '库房出库单已传齐，等你确认无误', '本月出库单该装订了'] },
  add: { labels: ['入库单到了，到货通知单还没导出'] }
};
function shortOf(label) { return SHORT[label] || String(label || ''); }
// mine → 格子 [{label, n, go, src}]；src 原样留着给 todonav.goTodo 用（items / dateFrom / dateTo / n）
function cellsOf(page, mine) {
  const p = PICK[page] || {};
  const list = (Array.isArray(mine) ? mine : []).filter(function (t) {
    if (!t || !(Number(t.n) > 0)) return false;
    if (p.labels) return p.labels.indexOf(t.label) >= 0;
    if (p.gos) return p.gos.indexOf(t.go) >= 0;
    return false;
  });
  if (p.labels) list.sort(function (a, b) { return p.labels.indexOf(a.label) - p.labels.indexOf(b.label); });
  return list.map(function (t) {
    const c = { label: shortOf(t.label) + (t.book ? '（' + require('./bookunits.js').short(t.book) + '）' : ''),   // 问1004-41：一类待办分账拆开时，格名写明是哪本账
 n: Number(t.n), go: String(t.go || ''), src: t };
    if (t.label === '需用计划等我审批' && Number.isSafeInteger(t.amtFen) && t.amtFen > 0) c.amt = (t.amtFen / 1000000).toFixed(3);   // 问108-P 4：待批金额（万元 3 位），服务端算好才显示
    return c;
  });
}
// 点格：交给现成的待办跳转（utils/todonav.js），带同一套 dataset（go / items / n / from / to）
function dsOf(cell) {
  const t = (cell && cell.src) || {};
  return { go: cell && cell.go, items: t.items || [], n: t.n, from: t.dateFrom || '', to: t.dateTo || '' };
}
// 领导审批页、业务经理计划页点格：只放这几种去向（都是跳页的，没有就地开弹层的 go；settle 自己有 goTodo 接弹层，不走这里）
const JUMP_GO = { planapprove: ['planapprove', 'approve', 'losspending'], salesplan: ['plan', 'planexport'] };
function jump(page, cell) {
  const ok = cell && (JUMP_GO[page] || []).indexOf(cell.go) >= 0;
  if (!ok) return false;
  return require('./todonav.js').goTodo(cell.go, dsOf(cell));
}
// 2026-10-10 Pd P110/P111（定稿 settle跨岗一致、各岗首屏化 物采）：物采首屏一行摘要——取「采购单待对结算」那一格服务端下发的第一张单（party/code，qTodo items 本来就在给）；
// 期次（图上「10 月上期」）数据里没有，不自编。别的岗不走这里（它们各自 _todayRow）。
function rowOf(page, cells) {
  if (page !== 'settle') return null;
  const i = (cells || []).findIndex(function (c) { return c && c.go === 'settle'; });
  if (i < 0) return null;
  const it = ((cells[i].src || {}).items || [])[0];
  if (!it || !(it.party || it.code)) return null;
  return { title: String(it.party || it.code), sub: it.party && it.code ? String(it.code) : '', tag: '待对结算', i: i };
}
module.exports = { rowOf: rowOf, SHORT: SHORT, PICK: PICK, JUMP_GO: JUMP_GO, shortOf: shortOf, cellsOf: cellsOf, dsOf: dsOf, jump: jump };
