// 问1257：规格名拆段，给看板「规格结存」和流水台账视图对齐用。
// 「Φ12×9米」→ 直径段（可带 盘螺／高线 前缀，Φ 后紧跟逐位数字）＋长度段（× ＋逐位数字 ＋ 米）；盘螺等无定尺的只有直径段。
// 只改显示：底层规格串、匹配、库存都不动；认不出的格式返回 null，页面退回整串显示。
function digits(s) { return String(s).split('').map((c, i) => ({ c: c, i: i })); }
function specSeg(short) {
  const m = String(short || '').match(/^(盘螺|高线)?Φ(\d+)(?:×(\d+)米)?$/);
  if (!m) return null;
  return { kind: m[1] || '', dia: digits(m[2]), len: m[3] ? digits(m[3]) : null };
}
module.exports = { specSeg };
