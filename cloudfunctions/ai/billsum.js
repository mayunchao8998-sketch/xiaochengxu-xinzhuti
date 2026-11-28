// 问088 L102：入库单／到货单合计核对（只在拍单据流程传 sumCheck 时启用；程序校验，不加守则）
const RULE = '\n6. 单据若印有合计行，另加 "totalPieces":合计件数 与 "totalWeight":合计吨数（没印填 null，不要自己加）。';

const n = v => (v === null || v === undefined || v === '') ? null : (isFinite(Number(String(v).replace(/,/g, ''))) ? Number(String(v).replace(/,/g, '')) : null);

// out：doc.normalize 的结果；raw：模型原始 JSON。就地补 sum／sumOk／noTotal，对不上时把各行数量标低置信
function apply(out, raw) {
  if (!out || !Array.isArray(out.rows)) return out;
  const tp = n(raw && raw.totalPieces), tw = n(raw && raw.totalWeight);
  const sp = out.rows.reduce((a, r) => a + (r.pieces || 0), 0);
  const sw = Number(out.rows.reduce((a, r) => a + (r.weight || 0), 0).toFixed(3));
  const noTotal = !(tp > 0) && !(tw > 0);
  const ok = noTotal || ((!(tp > 0) || tp === sp) && (!(tw > 0) || Math.abs(tw - sw) <= 0.02));
  out.sum = { pieces: sp, weight: sw, totalPieces: tp > 0 ? tp : null, totalWeight: tw > 0 ? tw : null };
  out.sumOk = ok; out.noTotal = noTotal;
  if (!ok) {
    const low = new Set(out.low || []);
    out.rows.forEach((r, i) => { low.add('rows.' + i + '.pieces'); low.add('rows.' + i + '.weight'); });
    out.low = Array.from(low);
  }
  return out;
}

module.exports = { RULE, apply };
