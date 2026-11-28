// 问088 L426：压库关注档的历史命中（封存回测 bt-029，与 cloudfunctions/ai/hitrate.js 同值，由演练 d3351 对表）
const H = { sample: 7, early: 4, late: 2, miss: 1, falseAlarm: 0 };
const LINE = 7;
function cells() {
  if (!(H.sample >= LINE)) return [{ k: '样本', v: '—' }, { k: '提前', v: '—' }, { k: '晚', v: '—' }, { k: '漏', v: '—' }, { k: '误报', v: '—' }];
  return [{ k: '样本（周）', v: String(H.sample) }, { k: '提前（次）', v: String(H.early) }, { k: '晚（次）', v: String(H.late) }, { k: '漏（次）', v: String(H.miss) }, { k: '误报（次）', v: String(H.falseAlarm) }];
}
module.exports = { cells, H, LINE };
