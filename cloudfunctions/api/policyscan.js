// 2026-10-23 问088 L436：制度偏离扫描（近 7 天出库单对照制度，只列不改；纯计算，规则写死，不调模型）
// 已扫两条：先款后货（款未到先出库，高）、审批后改了数量（中）。「超额度未经领导审批」单据上没有留痕字段，本版不扫，不新造字段。
const DAYS = 7;
const RULES = { prepay: { name: '先款后货', title: '先款后货：款未到先出库', level: 'high' }, qty: { name: '审批后改数量', title: '审批后改了数量', level: 'mid' } };
const LV = { high: 3, mid: 2, low: 1 };
function milli(n) { const v = Number(n); return isFinite(v) ? Math.round(v * 1000) : 0; }
function dayAdd(day, k) { const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + k)); return d.toISOString().slice(0, 10); }
function keyOf(orderId, rule) { return 'pol_' + String(orderId) + '_' + rule; }
function tonsOf(o) { return (o.items || []).reduce(function (s, it) { return s + milli(it && it.weight); }, 0); }
// 货款：吨 × 销售单价，分为单位整数
function fenOf(o) { return (o.items || []).reduce(function (s, it) { return s + Math.round(Number(it && it.weight || 0) * Number(it && it.salePrice || 0) * 100); }, 0); }
function scan(orders, opts) {
  opts = opts || {};
  const since = opts.today ? dayAdd(String(opts.today), -(DAYS - 1)) : '';
  const handled = opts.handled || {};
  const rows = [];
  (orders || []).forEach(function (o) {
    if (!o || o.voided === true || o.mode !== 'out') return;
    const day = String(o.date || '');
    if (since && day < since) return;
    const hit = [];
    if (o.payMode !== 'credit' && o.payTerm !== 'credit' && o.payStatus !== 'paid') hit.push('prepay');
    const edited = (o.logs || []).some(function (l) { return l && l.act === '批准修改' && /数量|吨|重量/.test(String(l.note || '')); });
    if (edited) hit.push('qty');
    hit.forEach(function (rule) {
      const k = keyOf(o._id, rule), R = RULES[rule], fen = fenOf(o);
      rows.push({ key: k, rule: rule, ruleName: R.name, title: R.title, level: R.level, code: String(o.showCode || o.code || o._id || ''), party: String(o.party || ''),
        date: day, opTime: String(o.opTime || ''), milli: tonsOf(o), fen: fen, recvFen: o.payStatus === 'paid' ? fen : 0, state: handled[k] || '' });
    });
  });
  rows.sort(function (a, b) { return LV[b.level] - LV[a.level] || (a.date < b.date ? 1 : a.date > b.date ? -1 : 0); });
  const c = { high: 0, mid: 0, low: 0, todo: 0, done: 0 };
  rows.forEach(function (r) { c[r.level]++; if (r.state) c.done++; else c.todo++; });
  return { rows: rows, cells: c };
}
module.exports = { fenOf: fenOf, scan: scan, keyOf: keyOf, RULES: RULES, DAYS: DAYS };
