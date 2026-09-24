// 实时库存（2026-09-05 用户定：库存变了不用下拉刷新也要自动变）。
//
// 做法：页面在前台时订阅 orders + plans 两个集合的实时推送（wx.cloud 数据库 watch），
// 任何一张单新增、改动、作废，推送一到就清读缓存、让页面重新取一遍聚合数。
// watch 起不来（无读权限、基础库太老、网络断）就退回轮询：每 30 秒清缓存重取一次。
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

// 2026-09-11 真机排查：开屏页出得来、进看板页微信直接被杀（宿主退出，不是小程序崩），
// 开发者工具里完全正常 —— 典型的「真机独有」症状（selfcheck §3.8-28）。
// 这里是头号嫌疑，两条理由：
//   ① watch 没有任何 .where()，建立监听时微信会把**整个集合**作为 init 全量快照推到客户端，
//      orders 和 plans 两个集合、14 个页面的 onShow 都在调，真机内存扛不住会被系统杀宿主。
//   ② 更根本的：迁移记录里写死了「集合权限一律仅创建者可读写，前端一次都没直读过数据库，
//      全部走云函数」。live.js 是 2026-09-05 加的，比那条记录晚两天，
//      **它恰恰在前端直读数据库**，跟既定架构冲突，也注定读不到别人创建的文档。
// 先整体关掉止血，退回 30 秒轮询 —— 功能不减，只是「单据一变自动刷新」慢 30 秒。
// 排查清楚真机崩溃的确切原因之后，再决定是加 .where() 限定范围恢复，还是改走云函数推送。
const LIVE_ENABLED = false;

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
      try { reload(); } catch (e) { console.error('实时刷新失败', e); }
    }, DEBOUNCE_MS);
  };
  const poll = function () {
    if (h.dead || h.timer) return;
    h.timer = setInterval(fire, POLL_MS);
  };
  // 盯两个集合：orders（单据：盖章/确认/结算/回款）和 plans（计划：客户提、领导批、库管导出）。
  // 以前只盯 orders，待导出页/我的待办里「计划批了、客户提了」这类变化别的手机看不到，
  // 退出再进还可能吃到 12 秒读缓存——就是「点完确认不及时刷新」（2026-09-09 第 21 条）。
  // 任一集合盯不起来（没读权限、基础库老、断网）就退回 30 秒轮询兜底，另一个照盯。
  if (!LIVE_ENABLED) { poll(); return h; }   // 真机闪退排查中，暂走轮询
  ['orders', 'plans'].forEach(function (coll) {
    try {
      const db = wx.cloud.database();
      const w = db.collection(coll).watch({
        onChange: function (snap) {
          // 第一包是全量初始化快照，不是变化，不触发重取
          if (snap && snap.type === 'init') return;
          fire();
        },
        onError: function (err) {
          console.warn(coll + ' 实时订阅断开，改为轮询', (err && err.errMsg) || err);
          poll();
        }
      });
      h.watchers.push(w);
    } catch (e) {
      console.warn(coll + ' 实时订阅不可用，改为轮询', (e && e.errMsg) || e);
      poll();
    }
  });
  return h;
}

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

module.exports = { start, stop, touch, typing };
