// 问088 L433（预览 L433-异常单突出.png）：审批列表把异常单挑出来置顶，正常单折叠成一行、可展开逐张核对。
// 只分拣、不拦：批准 / 驳回照旧进详情办；折叠规则全在这一份，演练 d3276 逐条钉着。
// 三类异常（一张单命中多类时取最靠前的一类上标签）：
//   款未到   ：付款方式是先货后款（credit）——公司口径先款后货，赊着出的就是款没到
//   低于保本 ：本单毛利（已扣压库资金成本）算得出且小于 0
//   数量异常 ：有行没填吨数；或合计吨数不少于 QTY_MIN 吨且不少于同批待审合计吨数中位数的 QTY_X 倍
const QTY_MIN = 100, QTY_X = 5;
const KINDS = [
  { k: 'unpaid', t: '款未到', c: 'er' },
  { k: 'loss', t: '低于保本', c: 'er' },
  { k: 'qty', t: '数量异常', c: 'wn' }
];

function median(ws) {
  const a = ws.filter(function (x) { return x > 0; }).sort(function (x, y) { return x - y; });
  if (!a.length) return 0;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

// 一张待审计划命中的异常类（按 KINDS 顺序）；med：同批待审合计吨数中位数
function hitsOf(p, med) {
  const hits = [];
  if (!p) return hits;
  if (p.credit === true) hits.push('unpaid');
  if (p.pl && p.pl.has === true && p.pl.neg === true) hits.push('loss');
  const w = Number(p.w) || 0;
  const noW = (p.rows || []).some(function (r) { return r && r.needW; });
  if (noW || (w >= QTY_MIN && med > 0 && w >= med * QTY_X)) hits.push('qty');
  return hits;
}

// list：页面 fmtPlan 后的待审卡。返回同一批卡（异常在前、各自保持原先后），每张带 abnK / abnT / abnC；另给计数
function split(list) {
  const src = (list || []).filter(Boolean);
  const med = median(src.map(function (p) { return Number(p.w) || 0; }));
  const abn = [], norm = [];
  src.forEach(function (p) {
    const h = hitsOf(p, med);
    const kd = h.length ? KINDS.filter(function (x) { return x.k === h[0]; })[0] : null;
    const q = Object.assign({}, p, { abnK: kd ? kd.k : '', abnT: kd ? kd.t : '', abnC: kd ? kd.c : '' });
    (kd ? abn : norm).push(q);
  });
  return { list: abn.concat(norm), abnN: abn.length, normN: norm.length, allN: src.length };
}

module.exports = { split: split, hitsOf: hitsOf, median: median, KINDS: KINDS, QTY_MIN: QTY_MIN, QTY_X: QTY_X };
