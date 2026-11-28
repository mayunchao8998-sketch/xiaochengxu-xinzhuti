// 经营报告「本期结论」一句话（2026-10-09 周报 A，预览 18b 的 .con）：纯函数、确定性生成，不调 AI。
// 问810：固定两行——「本周毛利比上周同期」＋「多/少 X 万元，多/少 Y%」；只有差值和百分比上色；biggest／CAUSE 留给别处引用，句子里不再出「主要是」。
// 拆不了、比不了（取数不完整、版本不同、比较期未封存）整句不出，不另写原因。
const NAMES = { week: ['本周', '上周同期'], lastWeek: ['上周', '上上周'], month: ['本月', '上月同期'], custom: ['这段时间', '上一段'] };
// 六种说法：量＋「卖得多了」、量−「卖得少了」、价＋「售价高了」、价−「售价低了」、成本＋「进价低了」、成本−「进价高了」
const CAUSE = { volume: ['卖得多了', '卖得少了'], price: ['售价高了', '售价低了'], cost: ['进价低了', '进价高了'] };
const KEYS = ['volume', 'price', 'cost'];
const MINUS = '−';
const grp = s => String(s).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// 绝对值最大的因素：有精确分数就按分数（BigInt 交叉相乘）比，只有千元取整值（分公司快照）按整数比；并列取先出现的（量、价、成本）
function biggest(f) {
  const ex = f && f.exact, dy = f && f.displayYuan;
  if (ex && KEYS.every(k => ex[k] && /^-?\d+$/.test(String(ex[k].numerator)) && /^\d+$/.test(String(ex[k].denominator)) && BigInt(ex[k].denominator) > 0n)) {
    const abs = k => { const n = BigInt(ex[k].numerator); return n < 0n ? -n : n; };
    let best = KEYS[0];
    KEYS.forEach(k => { if (abs(k) * BigInt(ex[best].denominator) > abs(best) * BigInt(ex[k].denominator)) best = k; });
    const n = BigInt(ex[best].numerator);
    return { key: best, sign: n > 0n ? 1 : (n < 0n ? -1 : 0) };
  }
  if (dy && KEYS.every(k => Number.isSafeInteger(dy[k]))) {
    let best = KEYS[0];
    KEYS.forEach(k => { if (Math.abs(dy[k]) > Math.abs(dy[best])) best = k; });
    return { key: best, sign: Math.sign(dy[best]) };
  }
  return null;
}

// r：qWeeklyReport 回包；tons：吨的三位小数格式函数（页面传入，保持同一显示层）
// 返回 null（整句不出）或 { text, pre, amt, post, cls, flat, note }
function conclusion(r, tons) {
  if (!r || r.ready !== true || r.complete !== true || !r.summary || !r.comparison || !r.factors) return null;
  const B = Array.isArray(r.bottlenecks) ? r.bottlenecks : [];
  if (B.some(b => b && b.code === 'VERSION_MISMATCH')) return null;
  if ((r.missing || []).indexOf('UNIT_COMPARISON_SPECS_NOT_SEALED') >= 0) return null;
  const S = r.comparisonCurrent || r.summary, C = r.comparison;   // 问841②：只比过完的整天；note 里的待核吨仍取本期合计
  if (!Number.isSafeInteger(S.grossFen) || !Number.isSafeInteger(C.grossFen)) return null;
  const kind = r.period && NAMES[r.period.kind] ? r.period.kind : '';
  if (!kind) return null;
  const cur = NAMES[kind][0], prev = NAMES[kind][1];
  const diff = S.grossFen - C.grossFen, af = Math.abs(diff);
  const wan = (af / 1000000).toFixed(3);   // 问810：差额按万元三位小数
  // 暂估、待核不被这句话盖住：这句只说毛利差，另起一行写含暂估吨数、待核吨数（数来自同一份回包）
  const est = B.filter(b => b && b.code === 'ESTIMATE_NOT_SETTLED' && b.quantityMilli > 0)[0];
  const notes = [];
  const t = typeof tons === 'function' ? tons : (m => (m / 1000).toFixed(3));
  if (est) notes.push('含暂估 ' + t(est.quantityMilli) + ' 吨');
  if (r.summary.pendingMilli > 0) notes.push('缺进价或售价 ' + t(r.summary.pendingMilli) + ' 吨未计入');   // 问1166：旧「待核 N 吨未计入」
  const note = notes.join('，');
  // 问810：固定两行。第一行「本周毛利比上周同期」，第二行「多/少 X 万元，多/少 Y%」；只有差值和百分比上色（涨红 up、跌绿 dn）；不再带「主要是…」
  const pre = cur + '毛利比' + prev;
  if (diff === 0 || Number(wan) === 0) {
    return { text: pre + ' 持平', pre: pre, verb: '', amt: '', pct: '', post: '', cls: '', flat: true, flatTxt: '持平', cause: '', note: note };
  }
  const b = biggest(r.factors);
  const cause = b && b.sign !== 0 ? CAUSE[b.key][b.sign > 0 ? 0 : 1] : '';   // 主因只留作数据字段，不进两行句子（问810 预览无「主要是」）
  const verb = diff > 0 ? '多' : '少';
  const amt = grp(wan.split('.')[0]) + '.' + wan.split('.')[1] + ' 万元';
  // 百分比＝差额÷比较期毛利；比较期毛利≤0 时除不出有意义的百分比，只写差额
  const pct = C.grossFen > 0 ? (af / C.grossFen * 100).toFixed(1) + '%' : '';
  const l2 = verb + ' ' + amt + (pct ? '，' + verb + ' ' + pct : '');
  return { text: pre + ' ' + l2, pre: pre, verb: verb, amt: amt, pct: pct, post: '', cause: cause, cls: diff > 0 ? 'up' : 'dn', flat: false, flatTxt: '', note: note };
}

module.exports = { conclusion, biggest, NAMES, CAUSE, MINUS };
