// 全局动效：光斑跟手机倾斜（L7）+ 进页转场（T1）
//
// 为什么放在 app.js 的 Page 包装里统一做，而不是每页自己写：
// 这两件事都跟「当前显示的是哪一页」绑定，分散到 30 个页面里迟早漏掉几个，
// 而且监听器忘了关就一直在后台耗电。
//
// L7 的物理依据：iOS 26 的液态玻璃靠陀螺仪实时折光（specular highlights
// responding to device motion）。小程序做不了实时折射，但能让**光源会动**——
// 手一斜，冷蓝和暖橘两团光在玻璃背后挪一下，这是那件事的九成。
// 关键是这一层在 z-index:-1 的固定层上，**不在任何 backdrop-filter 卡里面**，
// 只动 transform，不触发毛玻璃重算。玻璃里面照旧不放常驻动画。

// 只有铺了 .bglow 的页面才需要跟倾斜。列在这儿，比每页往 data 里塞两个字段干净。
const GLOW_PAGES = {
  'pages/stock/index': 1, 'pages/add/index': 1, 'pages/list/index': 1,
  'pages/settle/index': 1, 'pages/mine/index': 1,
  'pages/detail/index': 1, 'pages/planexport/index': 1,
  // 2026-09-05 统一后这三页也铺了同一张背板，倾斜一并给上。
  // welcome 不给 —— 它整屏是用户那张海报，没有背板可倾。
  'pages/browse/index': 1, 'pages/agreement/index': 1, 'pages/millstock/index': 1
};

// switchTab 是硬切，没有系统转场；navigateTo 本身就有系统的推入动画，不用我们补。
// 所以进页转场只给页签页。2026-09-10 结算页已从页签移除，navigateTo 自带推入动画。
const TAB_PAGES = {
  // 2026-09-18：提货页进了 app.json 的 tabBar.list，切进去是硬切、没有系统转场，
  // 所以也要给它补这道进页转场（漏了的话这一页会比别的页签页「硬」）
  'pages/stock/index': 1, 'pages/add/index': 1, 'pages/list/index': 1,
  'pages/planexport/index': 1, 'pages/mine/index': 1
};

var cur = null;        // 当前正在跟倾斜的页面实例
var listening = false;
var lastX = 0, lastY = 0;

// 手机在手里常态是往后仰着拿的，beta 大约 30~45°。拿 35° 当中位，
// 不然一进页光斑就被推到边上，人还没斜手机它已经先歪了。
var BETA_MID = 35;
var RANGE = 25;        // ±25° 映射到满量程
var AMP = 18;          // 满量程 ±18rpx。再大就成了晃，玻璃背板不该抢戏

function clamp(v, m) { return v < -m ? -m : (v > m ? m : v); }

function onMotion(res) {
  if (!cur) return;
  // gamma 左右倾、beta 前后仰。光斑往倾斜的**反**方向挪 —— 光源不动、手机在动
  var gx = -clamp(res.gamma || 0, RANGE) / RANGE * AMP;
  var gy = -clamp((res.beta || 0) - BETA_MID, RANGE) / RANGE * AMP;
  gx = Math.round(gx); gy = Math.round(gy);
  // 抖动过滤：手基本没动就别 setData。回调是 200ms 一次，
  // 真挪 1rpx 也看不出来，白白让页面重算一遍
  if (gx === lastX && gy === lastY) return;
  lastX = gx; lastY = gy;
  try { cur.setData({ gx: gx, gy: gy }); } catch (e) { /* 页面已销毁 */ }
}

// 开发者工具不支持 startDeviceMotionListening，它的失败是 SDK 异步抛的 SystemError，
// 同步 try/catch 拦不住，每次挂监听就刷一次错、把模拟器拖卡。真机正常。
// 所以在 devtools 环境直接不挂陀螺仪（光斑退化成 L8 自漂，功能不受影响）。
var IS_DEVTOOLS = (function () {
  try {
    var p = (wx.getDeviceInfo && wx.getDeviceInfo().platform) ||
            (wx.getSystemInfoSync && wx.getSystemInfoSync().platform) || '';
    return p === 'devtools';
  } catch (e) { return false; }
})();

// 2026-09-07 真机闪退：全局陀螺仪倾斜在真机上导致微信崩溃，先整体关闭。
// 光斑退化为 CSS 的 L8 自漂（功能不受影响），进页转场 T1 不走这里、照常。
// 排查清楚真机崩溃的确切原因（多为 iOS DeviceMotion 权限/兼容）后再决定要不要恢复。
var TILT_ENABLED = false;

function startTilt(page) {
  cur = page;
  if (!TILT_ENABLED) { listening = false; return; }   // 真机闪退，暂关陀螺仪
  if (listening) return;
  if (IS_DEVTOOLS) { listening = false; return; }   // 模拟器不挂，免刷屏卡顿
  try {
    // interval 用 normal（约 200ms 一次）就够——.bglow 上挂了 .5s 的 transition，
    // 补间交给 CSS，JS 这边采样越省越好。用 game/ui 档纯属浪费电
    wx.startDeviceMotionListening({
      interval: 'normal',
      // 真机偶发不支持也别让它抛未捕获错误：fail 里静默降级
      fail: function () { listening = false; }
    });
    wx.onDeviceMotionChange(onMotion);
    listening = true;
  } catch (e) {
    // 设备不支持或用户环境不给：光斑就只剩 L8 那道极慢自漂，页面照常用
    listening = false;
  }
}

function stopTilt() {
  cur = null;
  if (!listening) return;
  try { wx.offDeviceMotionChange(onMotion); wx.stopDeviceMotionListening(); } catch (e) {}
  listening = false;
}

// 进页：起转场 + 挂倾斜
function enter(page, route) {
  if (GLOW_PAGES[route]) startTilt(page);
  if (!TAB_PAGES[route]) return;
  // 先清空再置上，切 tab 回来时页面实例还在、CSS 动画不会自己重放，
  // 得让 class 真的经历一次「没有 → 有」
  // 2026-09-29 审核急件（运维预览客户，现货页看板各块露出来）：pin 上还挂着页面自己的模式类（stock 槽的 preready / spotmode，靠它藏看板），
  // 原来这里直接写 '' / 'pagein' 把模式类冲掉——身份已缓存时 stock 在 onLoad 当场定成 spotmode，紧接着这道转场就把它抹了。页面有 _pinOf 的一律经它拼
  const pinOf = function (a) { return typeof page._pinOf === 'function' ? page._pinOf(a) : a; };
  try {
    page.setData({ pin: pinOf('') });
    wx.nextTick(function () { try { page.setData({ pin: pinOf('pagein') }); } catch (e) {} });
  } catch (e) {}
}

function leave() { stopTilt(); }

module.exports = { enter: enter, leave: leave };
