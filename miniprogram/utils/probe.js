// 2026-10-18 问084-⑫：请求耗时探针。只在开发者工具／体验版开，正式版一律不开；
// 只在内存里攒（每个 action 的次数、往返毫秒、返回体字节），停 2 秒后在 console 打一行汇总；不上报、不写库、不碰界面。
let on;   // undefined＝还没判；判一次记住
function enabled() {
  if (on !== undefined) return on;
  on = false;
  try {
    const v = ((wx.getAccountInfoSync().miniProgram) || {}).envVersion;
    on = v === 'develop' || v === 'trial';
  } catch (e) { on = false; }
  return on;
}
const acc = {};   // action → { n, sum, max, bytes, fail }
let timer = null, t0 = 0, t1 = 0, cnt = 0;   // 首个请求发出到最后一个回来＝首屏链路总耗时
function bytesOf(v) {
  try { return unescape(encodeURIComponent(JSON.stringify(v) || '')).length; } catch (e) { return 0; }
}
// 发请求前调：关着返回 null
function start(action) { if (!enabled()) return null; const t = Date.now(); if (!t0) t0 = t; return { a: String(action || ''), t }; }
// 回来后调：res 是云函数原始返回（失败传 null）
function end(pt, res) {
  if (!pt) return;
  try {
    const now = Date.now(), ms = now - pt.t; t1 = now; cnt++;
    const x = acc[pt.a] || (acc[pt.a] = { n: 0, sum: 0, max: 0, bytes: 0, fail: 0 });
    x.n++; x.sum += ms; if (ms > x.max) x.max = ms;
    if (res) x.bytes = Math.max(x.bytes, bytesOf(res.result)); else x.fail++;
    if (timer) clearTimeout(timer);
    timer = setTimeout(flush, 2000);
  } catch (e) {}
}
function line() {
  const keys = Object.keys(acc);
  if (!keys.length) return '';
  keys.sort((p, q) => acc[q].max - acc[p].max);
  const parts = keys.map(k => { const x = acc[k]; return k + ' ' + x.n + '次 均' + Math.round(x.sum / x.n) + 'ms 最长' + x.max + 'ms 最大' + (x.bytes / 1024).toFixed(1) + 'KB' + (x.fail ? ' 失败' + x.fail : ''); });
  return '[请求耗时] 共' + cnt + '次 链路' + (t1 - t0) + 'ms；' + parts.join('；');
}
function flush() { timer = null; const l = line(); if (l) console.log(l); }
function reset() { Object.keys(acc).forEach(k => delete acc[k]); on = undefined; t0 = t1 = cnt = 0; if (timer) { clearTimeout(timer); timer = null; } }
module.exports = { start, end, flush, line, reset };
