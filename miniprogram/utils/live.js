// 实时库存（2026-09-05 用户定：库存变了不用下拉刷新也要自动变）。
//
// 做法：页面在前台时每 30 秒清读缓存、让页面重新取一遍聚合数（2026-09-27 第 69 条起只走轮询，不直接读库）。
// 页面离开前台（onHide/onUnload）必须 stop，否则后台页也在拉数据、白耗流量和云函数次数。
//
// 用法：
//   const live = require('../../utils/live.js');
//   onShow()   { this._live = live.start(() => this.load()); }
//   onHide()   { live.stop(this._live); }
//   onUnload() { live.stop(this._live); }
const { dropCache } = require('./api.js');

const POLL_MS = 30000;      // 轮询兜底间隔
// 2026-09-18 走查 G1/G2/G3/J2：30 秒轮询到点就无条件重取，把用户**填到一半**的结算价、
// 车牌司机直接冲掉——这是丢数据。页面在输入框的 bindinput 里调 live.touch()，
// 最近 2 分钟内有人在打字就跳过这一轮刷新，等下一轮（不取消轮询，只是让它让路）。
const TYPING_MS = 120000;
let lastTyped = 0;
function touch() { lastTyped = Date.now(); }
function typing() { return Date.now() - lastTyped < TYPING_MS; }
const DEBOUNCE_MS = 1200;   // 一批单据连着落地时只重取一次

// 2026-09-27 第 69 条（审核 5by 定①）：删掉数据库 watch 分支——前端直接读库会绕过服务端隔离；orders / plans 集合权限统一「所有用户不可读写」。
// 只留 30 秒轮询（09-11 起线上本来就只走轮询，LIVE_ENABLED 一直是 false）
function start(reload) {
  const h = { watchers: [], timer: null, debounce: null, dead: false };
  const fire = function () {
    if (h.dead) return;
    if (h.debounce) clearTimeout(h.debounce);
    h.debounce = setTimeout(function () {
      h.debounce = null;
      if (h.dead) return;
      if (typing()) return;   // 有人正在填，这一轮不刷，别把没保存的内容冲掉
      dropCache();
      try { reload({ silent: true }); } catch (e) { console.error('实时刷新失败', e); }
    }, DEBOUNCE_MS);
  };
  const poll = function () {
    if (h.dead || h.timer) return;
    h.timer = setInterval(fire, POLL_MS);
  };
  poll();
  return h;
}

// 2026-10-16 R14 白屏重载（用户：「很多页面经常无缘无故白屏并重新加载」）：
// 根因＝轮询 / onShow 重取时先 setData({loading:true})，而页面用 wx:if="{{!loading && !error}}" 包住整页，整页被清空再重画。
// 统一机制：轮询到点以 reload({silent:true}) 调用；页面 load(opts) 里用 live.quiet(this, opts) 判定——
// 已经成功加载过（live.ok 记过）就静默：不置 loading:true、不清列表，失败保留旧数据。
// onShow 距上次成功加载不到 15 秒（且其间没有写操作成功）就用 live.fresh 判定跳过。
const FRESH_MS = 15000;
function dirtyAt() { try { return Number(((getApp() || {}).globalData || {}).todoDirtyAt) || 0; } catch (e) { return 0; } }
function ok(page) { if (page) { page._liveOkAt = Date.now(); try { page._liveBk = require('./curbook.js').epoch(); } catch (e) {} } }
function fresh(page, ms) {
  const t = page && page._liveOkAt;
  let bk = true; try { bk = page._liveBk === undefined || page._liveBk === require('./curbook.js').epoch(); } catch (e) {}   // 问1300-06：换过账就不算「刚读过」
  return !!t && bk && Date.now() - t < (ms || FRESH_MS) && dirtyAt() <= t;
}
function quiet(page, opts) { return !!(page && page._liveOkAt && opts && (opts === true || opts.silent)); }

function stop(h) {
  if (!h) return;
  h.dead = true;
  if (h.debounce) { clearTimeout(h.debounce); h.debounce = null; }
  if (h.timer) { clearInterval(h.timer); h.timer = null; }
  (h.watchers || []).forEach(function (w) {
    try { w.close(); } catch (e) { /* 已断开 */ }
  });
  h.watchers = [];
}

module.exports = { start, stop, touch, typing, ok, fresh, quiet, FRESH_MS };
