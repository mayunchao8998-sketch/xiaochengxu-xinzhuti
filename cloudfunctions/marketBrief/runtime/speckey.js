// 生成文件，禁止手改：正本 cloudfunctions/ai/speckey.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 8c1c133958c71b809a01657259f9cb91ffbe75d93d1b9d4bf1193820d3e4dd1f
// 生成文件，禁止手改：正本 shared/speckey.js，由 tools/gen_shared.py 生成。正本 sha256 0788f1aabc592bd6606753b57367375950f074a0d0a8a3193987dc7e41b12d5c
// 规格键（V1-1 共享函数正本，2026-10-02）。**只用于匹配**（对账、库存桶、FIFO 按规格配对）；页面显示、留痕、导出一律用原规格串，不许拿键去显示。
// 归一口径同 utils/specs.js 的 normSpec（全角转半角、Φ/Ф/φ/⌀/∅ 统一、乘号 x/X/х/Х/* 统一、去空白、去尾部 mm、转大写），
// 另把短显示「×9米」「×12米」以及小写／大写「×9m」「×12M」还原成 ×9000 / ×12000（specShort 的反向），短显示串和原串得到同一个键。
// 契约：specKey(s) → 字符串；null / undefined / 非字符串非数字 → ''；幂等：specKey(specKey(s)) === specKey(s)。
function specKey(s) {
  if (s === null || s === undefined || (typeof s !== 'string' && typeof s !== 'number')) return '';
  return String(s)
    .replace(/[！-～]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
    .replace(/[ФΦφфΦ⌀∅]/g, 'Φ')
    .replace(/[×xXхХ*]/g, '×')
    .replace(/\s/g, '')
    .replace(/mm$/i, '')
    .toUpperCase()
    .replace(/Φ/g, 'Φ')
    .replace(/×(\d+)米$/, '×$1000')
    .replace(/×(\d{1,2})M$/, '×$1000');
}
// 两个规格串是不是同一规格（任一边键为空不算同）
function sameSpec(a, b) { const x = specKey(a); return !!x && x === specKey(b); }

// 盘螺过磅误差口径（问091-4 起；问936，2026-11-11 用户令：容差调为 1%；问973，2026-11-12 用户通过：磅差阈值取 1‰，旧值 1%，出库超出入库吨在入库吨 1‰ 内才平账）。全系统唯一一份，库存各消费者统一引这里，不许各处手写。
// 全站盘螺容差只此一个值 COIL_TOL（1‰，问973；旧 1%），出多于入、入多于出同走它：剩余吨绝对值 ≤ 入库吨 × COIL_TOL 视为出完，自动平账、结存记 0、不显示误差、不报警；出多于入超过 COIL_TOL 的照常报出（磅差）。
// 吨数、件数都按 0 显示，不进在库货值、不进可售。
// 只对盘螺生效，螺纹等原样返回。base＝该批（或该规格）的入库吨，left＝剩余吨（可负）；单位只要两者一致即可（吨或毫吨）。
const COIL_TOL = 0.001;   // 问973：1‰（旧值 0.01＝1%，问936）
function isCoil(spec) { return String(spec === null || spec === undefined ? '' : spec).indexOf('盘螺') >= 0; }
function coilDone(spec, base, left) {
  const b = Number(base), l = Number(left);
  if (!isCoil(spec) || !(b > 0) || !isFinite(l)) return false;
  return Math.abs(l) <= b * COIL_TOL + 1e-9;
}
// 2026-10-25 问139：盘螺以库房实出为准——出多于入的部分，结存不显示负数，归 0；超出的吨另走 coilExcess 单列「盘螺磅差」进库存对账差异，不丢。
// 结存吨：盘螺出多于入一律归 0（超出 COIL_TOL 的差额见 coilExcess）；入多于出在 COIL_TOL 内归 0，超了照旧算在库；其余原样（保留 3 位）
function coilNet(spec, inW, outW) {
  const i = Number(inW) || 0, net = i - (Number(outW) || 0);
  if (isCoil(spec) && net < 0) return 0;
  return coilDone(spec, i, net) ? 0 : Number(net.toFixed(3));
}
// 盘螺磅差（吨，正数）：出库吨超出入库吨、且超出 COIL_TOL（1‰）的那部分；误差内、入多于出、非盘螺一律 0
function coilExcess(spec, inW, outW) {
  const i = Number(inW) || 0, net = i - (Number(outW) || 0);
  if (!isCoil(spec) || !(net < 0) || coilDone(spec, i, net)) return 0;
  return Number((-net).toFixed(3));
}
// 结存件数：盘螺不设件数，一律 null（用户 10-25「盘螺不设件数」）；非盘螺与原 inP − outP 完全一致
function coilPieces(spec, inW, outW, inP, outP) {
  if (isCoil(spec)) return null;
  return (Number(inP) || 0) - (Number(outP) || 0);
}
module.exports = { specKey, sameSpec, COIL_TOL, isCoil, coilDone, coilNet, coilExcess, coilPieces };
