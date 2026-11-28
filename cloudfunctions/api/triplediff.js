// 2026-10-23 问088 L422：结算对账页「三方差异」——磅单净重、入库单重量、结算单重量三方对出差异清单（只记不改单）。
// 纯计算：磅单净重在入库单上没有数据源（过磅字段只在销售提货单上），读不到给 null，页面显示「—」，不新造接口、不臆造数。
// 口径：吨取 3 位（毫吨整数比较），差 ≥ 1 毫吨算差异；「记入」只往 recon_exceptions 写一条 kind=triDiff，不动单据。
const SINCE_DAYS = 90;
function milli(n) { const v = Number(n); return isFinite(v) ? Math.round(v * 1000) : null; }
function fx3(m) { return m === null || m === undefined ? '—' : (m / 1000).toFixed(3); }
function fx3s(m) { return m === null || m === undefined ? '—' : (m < 0 ? '−' : '') + (Math.abs(m) / 1000).toFixed(3); }
function keyOf(orderId, idx) { return 'tri_' + String(orderId) + '_' + idx; }
function dayAdd(day, k) { const d = new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)) + k)); return d.toISOString().slice(0, 10); }
// 哪一方偏离另外两方（取少数派）；只有两方有数时偏离结算单；没差异给 ''
function oddOf(b, r, j) {
  if (r === null || j === null) return '';
  if (b === null) return r === j ? '' : 'jie';
  if (b === r && r === j) return '';
  if (b === r) return 'jie';
  if (r === j) return 'bang';
  if (b === j) return 'ruku';
  return 'jie';
}
function scan(orders, opts) {
  opts = opts || {};
  const since = opts.today ? dayAdd(String(opts.today), -SINCE_DAYS) : '';
  const logged = opts.logged || {};
  const rows = []; let okN = 0, todoN = 0;
  (orders || []).forEach(function (o) {
    if (!o || o.voided === true || o.mode !== 'in' || String(o.stockOwner || '') !== String(opts.book || '')) return;   // 问1203-08：按所选账显式过滤（不传 book＝自营），集采、本部账也扫得出差异
    if (since && String(o.date || '') < since) return;
    const items = Array.isArray(o.items) ? o.items : [];
    const settledAny = items.some(function (it) { return it && it.settled === true; });
    if (!settledAny) { todoN++; return; }
    let bad = false;
    items.forEach(function (it, idx) {
      if (!it || it.settled !== true) return;
      const r = milli(it.weight), j = milli(it.settleQty), b = it.wbWeigh !== undefined && it.wbWeigh !== '' && Number(it.wbWeigh) > 0 ? milli(it.wbWeigh) : null;
      const odd = oddOf(b, r, j);
      if (!odd) return;
      bad = true;
      const k = keyOf(o._id, idx);
      rows.push({ key: k, orderId: String(o._id || ''), idx: idx, code: String(o.showCode || o.code || o._id || ''), spec: String(it.spec || ''), date: String(o.date || ''),
        bang: b, ruku: r, jie: j, odd: odd, logged: !!logged[k] });
    });
    if (!bad) okN++;
  });
  const lg = rows.filter(function (x) { return x.logged; }).length;
  rows.sort(function (a, c) { return a.date < c.date ? 1 : a.date > c.date ? -1 : (a.key < c.key ? -1 : 1); });
  return { rows: rows, cells: { ok: okN, diff: rows.length - lg, todo: todoN, logged: lg } };
}
// 点开一行的数格：三方数与差额（磅单缺则只给入库减结算）
function detail(x) {
  const d = { title: x.code + '　' + x.spec, three: [{ k: '磅单（吨）', v: fx3(x.bang), am: x.odd === 'bang' }, { k: '入库单（吨）', v: fx3(x.ruku), am: x.odd === 'ruku' }, { k: '结算单（吨）', v: fx3(x.jie), am: x.odd === 'jie' }], diffs: [] };
  if (x.bang !== null) d.diffs.push({ k: '磅单减结算（吨）', v: fx3s(x.bang - x.jie), am: x.bang !== x.jie });
  d.diffs.push({ k: '入库减结算（吨）', v: fx3s(x.ruku - x.jie), am: x.ruku !== x.jie });
  return d;
}
module.exports = { scan: scan, detail: detail, keyOf: keyOf, fx3: fx3, fx3s: fx3s, oddOf: oddOf, SINCE_DAYS: SINCE_DAYS };
