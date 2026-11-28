// 问088 L104：结算事实表（只展示，不参与去重与比对）
// 抽取页数、抽取行数（去重前）、去重后行数，以及前几行的 行号／规格／吨位／单价
function pickPrice(r) {
  const p = Number(r && r.priceTax) || Number(r && r.priceNoTax) || Number(r && r.basePrice) || 0;
  return p;
}

// perSheet：[{ idx(从1起), rows:[行…] }]（去重前）；kept：去重后保留的行数
function buildFacts(perSheet, kept, limit) {
  const lim = limit > 0 ? limit : 3;
  const sheets = perSheet || [];
  const extracted = sheets.reduce((a, s) => a + ((s.rows || []).length), 0);
  const rows = [];
  sheets.forEach(s => (s.rows || []).forEach(r => {
    if (rows.length >= lim) return;
    rows.push({ no: 'P' + s.idx + '-' + String(r.line).padStart(2, '0'), spec: r.spec || '', qty: Number(r.qty) || 0, price: pickPrice(r) });
  }));
  return { pages: sheets.length, extracted: extracted, deduped: kept, dupRemoved: Math.max(0, extracted - kept), rows: rows };
}

module.exports = { buildFacts, pickPrice };
