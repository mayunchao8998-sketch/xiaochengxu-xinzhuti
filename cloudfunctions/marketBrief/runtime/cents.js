// 生成文件，禁止手改：正本 cloudfunctions/ai/cents.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 f037885ebd9295fc7ccd61414a74cc73c92bbafec77abb0f25e50f29ec6cd567
// 生成文件，禁止手改：正本 shared/cents.js，由 tools/gen_shared.py 生成。正本 sha256 8bd256b516e91d8a6f9c0449a2a4793129fce11c9d8e2d4b497d208d248ac2eb
// 金额到分（V1-1 共享函数正本，2026-10-02）。钱在算的过程中一律用整数分，只在显示时转元。
// 取整：四舍五入、远离零（-0.005 元 → -1 分），按十进制串逐位算、不经浮点乘法（2026-10-02 审核 E4：原来 toPrecision(12) 会把
//   '12.344999999999' 进成 1235 分、'0.004999999999999' 进成 1 分）。数字先 String(n) 成最短十进制串再算，所以 1.005 → 101、2.675 → 268。
//   科学计数法回 null：串 '1e2' 回 null；数字 1e2 的 String 是 '100'，得 10000；绝对值 < 1e-6 或 ≥ 1e21 的数字 String 出来是科学计数法，也回 null。
// 契约：
//   toCents(x)               → 整数分；x 是数字或数字串（逗号只认标准千分位 1,234,567.8，'1,2' 这类回 null），认不出（null、''、NaN、Infinity、布尔、乱串）回 null，**不当 0**。
//                              结果绝对值 ≥ 1e12 分（100 亿元）回 null（上限沿用 b67f132，业务够用，lineCents 的中间乘积也靠它不超 2^53）。
//                              和 price.r2 有意不同：r2 把 null / NaN / 'abc' 当 0，这里回 null。换调用点时由调用方显式处理 null（拦下、提示或明写按 0），不许默认成 0。
//   yuanOf(c)                → 分转元（数字，两位小数）；c 不是安全整数回 null。
//   toMilli(t)               → 吨转毫吨整数（三位小数四舍五入）；认不出、结果绝对值 ≥ 1e12 毫吨回 null。
//   lineCents(t, price)      → 一行金额：吨 × 元/吨，按「毫吨 × 分 / 1000」整数算、这一行四舍五入到分。逐行到分，合计用 sumCents 加整数分，不在合计上再取整。
//                              结果不是安全整数（超 2^53）回 null，不悄悄丢精度。
//   sumCents(arr)            → 整数分求和；任一项不是安全整数回 null。
//   cumCents(total, W, before, take) → 累计分配：总额 total 分摊在总量 W 上，已分 before、这次取 take，
//                              这次的分 = round(total×(before+take)/W) − round(total×before/W)。分批成本走它，取完 W 时各批之和恰好等于 total（总分守恒），
//                              不逐批各自四舍五入。W、before、take 是非负整数（毫吨），before+take ≤ W；不满足回 null。
//   allocCents(total, ws)    → 按权重数组一次分完（就是逐个调 cumCents），返回各份分数组，和 = total；ws 全 0 或有负数回 null。
const MAXW = 9.4e7;   // 毫吨上限（约 9.4 万吨）：保证中间乘积 < 2^53，超了回 null，不悄悄丢精度
const MAXC = 1e12;    // toCents / toMilli 结果上限（不含）
function isInt(n) { return typeof n === 'number' && Number.isSafeInteger(n); }
// 规整成十进制串；认不出回 ''
function dec(x) {
  let s;
  if (typeof x === 'number') { if (!isFinite(x)) return ''; s = String(x); if (/e/i.test(s)) return ''; }
  else if (typeof x === 'string') {
    s = x.trim();
    if (s.indexOf(',') >= 0) { if (!/^[+-]?\d{1,3}(,\d{3})+(\.\d*)?$/.test(s)) return ''; s = s.replace(/,/g, ''); }   // 只认标准千分位
  } else return '';
  return /^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s) ? s : '';
}
// 十进制串 s 保留 k 位小数、四舍五入远离零，回整数（单位 10^-k）；只看第 k+1 位小数定进不进，不经浮点
function roundAt(s, k) {
  const neg = s[0] === '-';
  if (s[0] === '-' || s[0] === '+') s = s.slice(1);
  const dot = s.indexOf('.'), ip = dot < 0 ? s : s.slice(0, dot), fp = dot < 0 ? '' : s.slice(dot + 1);
  const f = (fp + '0'.repeat(k + 1)).slice(0, k + 1);
  const digits = (ip + f.slice(0, k)).replace(/^0+(?=\d)/, '');
  if (digits.length > 15) return NaN;   // 超安全整数前就拦（上限 MAXC 另核）
  const c = Number(digits) + (f[k] >= '5' ? 1 : 0);
  return neg ? (-c || 0) : c;
}
function toCents(x) { const s = dec(x); if (!s) return null; const c = roundAt(s, 2); return isInt(c) && Math.abs(c) < MAXC ? c : null; }
function toMilli(x) { const s = dec(x); if (!s) return null; const c = roundAt(s, 3); return isInt(c) && Math.abs(c) < MAXC ? c : null; }
function yuanOf(c) { return isInt(c) ? c / 100 || 0 : null; }   // 整数 ÷ 100 已是最近的双精度，不再取整
// round(a×b/c)，a、b、c 非负整数，远离零取半；分解成 floor(a/c)×b + (a%c)×b/c，避免 a×b 超 2^53
function mulDiv(a, b, c) {
  const q = Math.floor(a / c), r = a % c;
  const p = r * b, f = Math.floor(p / c), rem = p - f * c;
  return q * b + f + (rem * 2 >= c ? 1 : 0);
}
function lineCents(t, price) {
  const m = toMilli(t), p = toCents(price);
  if (m === null || p === null) return null;
  const s = (m < 0) !== (p < 0) ? -1 : 1, am = Math.abs(m), ap = Math.abs(p);
  if (am > MAXW) return null;
  const r = (s * mulDiv(am, ap, 1000)) || 0;
  return isInt(r) ? r : null;
}
function sumCents(arr) {
  if (!Array.isArray(arr)) return null;
  let s = 0;
  for (let i = 0; i < arr.length; i++) { if (!isInt(arr[i])) return null; s += arr[i]; }
  return isInt(s) ? s : null;
}
function cumCents(total, W, before, take) {
  if (!isInt(total) || !isInt(W) || !isInt(before) || !isInt(take)) return null;
  if (W <= 0 || W > MAXW || before < 0 || take < 0 || before + take > W) return null;
  const s = total < 0 ? -1 : 1, at = Math.abs(total);
  return (s * (mulDiv(at, before + take, W) - mulDiv(at, before, W))) || 0;
}
function allocCents(total, ws) {
  if (!isInt(total) || !Array.isArray(ws) || !ws.length) return null;
  let W = 0;
  for (let i = 0; i < ws.length; i++) { if (!isInt(ws[i]) || ws[i] < 0) return null; W += ws[i]; }
  if (W <= 0 || W > MAXW) return null;
  const out = []; let before = 0;
  for (let i = 0; i < ws.length; i++) { out.push(cumCents(total, W, before, ws[i])); before += ws[i]; }
  return out;
}
module.exports = { toCents, yuanOf, toMilli, lineCents, sumCents, cumCents, allocCents };
