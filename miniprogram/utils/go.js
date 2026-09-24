// 跳转兜底（2026-09-20）。**全项目只留这一份。**
//
// 由来：全项目 90 多处 `wx.navigateTo / switchTab / reLaunch`，原来只有 9 处写了 `fail`。
// 微信这三个 API **失败时不抛异常、不报错、什么都不发生** —— 页面栈满 10 层、目标页 json 写错、
// tabBar 页误用 navigateTo，全是这个样子。人看到的就是「点了没反应」，而他只会以为是自己手机卡。
// 实拍到过一次：落地页「登录 / 注册」点下去，屏幕「动一下、回来了」，此外什么都没有。
//
// ★ 为什么不在 app.js 里 monkey-patch `wx.navigateTo` 统一加一句兜底（审核提过，已否）：
//   **那是把"失败了这个人会怎样"这个判断整个跳过去了。**
//   九十多处里，有的失败了他只是没看成一张报表（说一声就行），
//   有的失败了他就卡在半道上办不成事（必须说清楚 + 给一条退路）。
//   同一句兜底话对这两种都不合适：对前者太吵，对后者太轻。
//   所以判断留在**调用点**，这里只提供两档现成的说法。
//
// 两档怎么分（审核 2026-09-20 定）：
//   · hard（关键入口：登录、注册、审批、结算、开单、改单、详情）→ 弹框说清 + 给退路；
//   · 默认（查看类、统计类：报表、指导价、库存查询、协议）→ 一句 toast 就够。

function fail(hard, what, fn, url) {
  return function (err) {
    console.error('[go] ' + fn + ' 失败', url, err);
    if (!hard) {
      wx.showToast({ title: '没能打开' + (what || '这一页') + '，请重试', icon: 'none', duration: 2500 });
      return;
    }
    const o = {
      title: '没能打开' + (what || '这一页'),
      // 说三件事：发生了什么、现在怎么办、还不行找谁。不说错误码 —— 那是给我们看的。
      content: '请退出小程序重新进入，再点一次。还是不行就把这句话给运维看：' + fn + ' 失败 · ' + url,
      showCancel: false, confirmText: '知道了', warn: true
    };
    // 弹窗按钮色走 utils/api.js 那一份（preflight 第三十一条）。延迟 require 免得绕回来。
    try { require('./api.js').modal(o); }
    catch (e) { delete o.warn; wx.showModal(o); }
  };
}

// go('navigateTo', '/pages/xxx/index', { what: '结算页', hard: true })
function go(fn, url, opt) {
  const o = opt || {};
  wx[fn]({ url: url, fail: fail(!!o.hard, o.what, fn, url) });
}

module.exports = { go: go };
