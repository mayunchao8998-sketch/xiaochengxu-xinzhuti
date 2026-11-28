// 生成文件，禁止手改：正本 cloudfunctions/ai/bjday.js，由 tools/build_marketbrief_runtime.py 生成。正本 sha256 7aaaa93e3bfbc8b8cc99b7c6e77e6b27cae8208c9c33d001a9633a5d6eb2bbad
// 生成文件，禁止手改：正本 shared/bjday.js，由 tools/gen_shared.py 生成。正本 sha256 8825e308cfe4a498976b238a717134443dd9131ac16decf770906502ff8bcd89
// 北京日序（V1-1 共享函数正本，2026-10-02）。业务日期一律按北京时间（UTC+8，无夏令时）切日，和运行环境的时区无关：
// 只用 getUTC* 和 +8 小时偏移，不碰 getDate / getHours / toLocaleString（云函数是 UTC、手机可能在任何时区）。
// 契约：
//   bjDay(t)      → 'YYYY-MM-DD'。t 可以是 Date、毫秒数、带时区的 ISO 串（'…Z' / '…+08:00'）、或已经是 'YYYY-MM-DD' 的业务日期（原样核后返回）。
//                   认不出的（null、undefined、NaN、''、布尔、不带时区的时间串、2026-02-30 这类不存在的日子）一律回 ''，调用方必须处理空，不许当今天。
//   bjDayNo(t)    → 北京日序整数（1970-01-01 = 0）；认不出回 NaN。
//   bjMonth(t)    → 'YYYY-MM'；认不出回 ''。
//   dayOfNo(n)    → 日序转 'YYYY-MM-DD'；非整数回 ''。
//   addDays(d, n) → 业务日期加减 n 天（跨月、跨年、闰年按日历走）；任一参数不对回 ''。
//   ymdOk(s)      → 是不是一个真实存在的 'YYYY-MM-DD'。
const DAY = 86400000, BJ = 8 * 3600000, MAXMS = 8.64e15;
function pad(n) { return (n < 10 ? '0' : '') + n; }
function ymdOk(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof s === 'string' ? s : '');
  if (!m) return false;
  const y = +m[1], mo = +m[2], d = +m[3];
  if (mo < 1 || mo > 12 || d < 1) return false;
  const x = new Date(Date.UTC(y, mo - 1, d));
  return x.getUTCFullYear() === y && x.getUTCMonth() === mo - 1 && x.getUTCDate() === d;
}
// 认不出回 NaN；'YYYY-MM-DD' 按北京那一天的 00:00 算
function msOf(t) {
  if (t instanceof Date) return t.getTime();
  if (typeof t === 'number') return isFinite(t) && Math.abs(t) <= MAXMS ? t : NaN;
  if (typeof t !== 'string') return NaN;
  const s = t.trim();
  if (ymdOk(s)) return Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) - BJ;
  // 带时间的串必须自带时区（Z 或 ±hh:mm），不然各端按本地时区解析，结果随手机走
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:?\d{2})$/.test(s)) return NaN;
  const v = Date.parse(s.replace(' ', 'T').replace(/([+-]\d{2})(\d{2})$/, '$1:$2'));
  return isFinite(v) ? v : NaN;
}
function bjDayNo(t) {
  const ms = msOf(t);
  return isFinite(ms) ? Math.floor((ms + BJ) / DAY) : NaN;
}
function dayOfNo(n) {
  if (typeof n !== 'number' || !isFinite(n) || Math.floor(n) !== n || Math.abs(n) > 1e8) return '';
  const x = new Date(n * DAY);
  return x.getUTCFullYear() + '-' + pad(x.getUTCMonth() + 1) + '-' + pad(x.getUTCDate());
}
function bjDay(t) { const n = bjDayNo(t); return isFinite(n) ? dayOfNo(n) : ''; }
function bjMonth(t) { const d = bjDay(t); return d ? d.slice(0, 7) : ''; }
function addDays(d, n) {
  if (!ymdOk(d) || typeof n !== 'number' || !isFinite(n) || Math.floor(n) !== n) return '';
  return dayOfNo(bjDayNo(d) + n);
}
module.exports = { bjDay, bjDayNo, bjMonth, dayOfNo, addDays, ymdOk };
