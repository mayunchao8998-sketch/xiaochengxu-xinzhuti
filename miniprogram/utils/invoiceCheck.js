// invoiceParse 服务端当前契约：缺字段与真实差异分开，不能补0后自动核销。
function complete(rec) {
  if (!rec || !rec.checks || !rec.totals || !Array.isArray(rec.invoices) || !Array.isArray(rec.rows)) return false;
  const c = rec.checks, t = rec.totals;
  if (typeof c.invoiceNoMatch !== 'boolean') return false;
  if (!['lineVsMeta', 'lineTaxVsMeta', 'metaVsHandover'].every(k => typeof c[k] === 'number' && Number.isFinite(c[k]))) return false;
  if (!['invInc', 'stInc', 'dInc'].every(k => typeof t[k] === 'number' && Number.isFinite(t[k]))) return false;
  return Number.isInteger(rec.diffCount) && rec.diffCount >= 0;
}
module.exports = { complete };
