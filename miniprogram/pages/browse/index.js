// 落地页：只展示品牌介绍与登录入口，不含任何库存/现货数据。
// 未登录即可看（app.js 登录闸里豁免），以规避微信「强制登录」审核；
// 真正的库存吨数、流水、结算，一律注册并通过审批后才可见。
const { go } = require('../../utils/go.js');   // 跳转兜底：失败不许静默（全项目一份）

Page({
  // gx/gy = 光斑跟手机倾斜的位移（L7，由 utils/motion.js 写）。
  // 必须给初值：wxml 里是内联 translate3d({{gx}}rpx,...)，首帧 undefined 会让整条 transform 失效
  data: { lite: false, gx: 0, gy: 0, vmsg: '', vdiag: '', qaKick: false, qaText: '' },

  onLoad() {
    this.setData({ lite: require('../../utils/lite.js').lite() });
    var app = getApp(); var v = app.globalData && app.globalData.lastVerdict;
    if (v) { this.setData({ vmsg: v.msg || '', vdiag: v.diag || '' }); app.globalData.lastVerdict = null; }
    // 问088补 L355：登录失效被踢回来，写明登录后回到刚才的对话；有未发的字就带一条「草稿」
    try { const k = require('../../utils/x088a_local.js').showPeek(); if (k) this.setData({ qaKick: true, qaText: k.text, vmsg: '登录已失效，登录后回到刚才的对话', vdiag: '' }); } catch (e) {}
    try {
      if (!wx.getStorageSync('browse_noticed')) {
        wx.showModal({ title: '山晋国际贸易（海南）有限公司', content: '仅供公司员工与合作客户使用', showCancel: false, confirmText: '知道了' });
        wx.setStorageSync('browse_noticed', 1);
      }
    } catch (e) {}
  },

  // 走查 L32：这页没有数据，下拉刷新已在 json 里关掉
  // 走查 L31：底部协议小链接
  // 协议两条是「看一眼」，失败一句 toast 就够（分档见 utils/go.js）。
  // 下面 goLogin 那颗保留它自己那套话 —— 它是没登录的人**唯一的入口**，
  // 值得说得比通用兜底更具体（「再点一次「登录 / 注册」」）。
  openService() { go('navigateTo', '/pages/agreement/index?type=service', { what: '用户服务协议' }); },
  openPrivacy() { go('navigateTo', '/pages/agreement/index?type=privacy', { what: '隐私政策' }); },

  // 员工登录 / 注册：由用户自行选择，不强制
  // ★ 2026-09-20 加 fail 兜底。实拍到的病根：这颗点下去，屏幕「动一下、回来了」，此外什么都没有。
  // `register` 在 app.json 的 pages 里、路径也没错 —— **所以不是没注册，是跳转失败了没人接**。
  // wx.navigateTo 失败时不抛异常、不报错、什么都不发生（页面栈满 10 层是最常见的一种），
  // 而这是**没登录的人唯一的入口**：它静默一次，人就进不来，还只会以为是自己手机卡。
  // ★ 我第一版在这儿自己写了色号（理由是"落地页尽量不牵别的模块"）——**preflight 第三十一条当场判红，判得对**：
  //   色值各写各的正是那条闸要挡的事，而"未登录页"根本不是免检理由（require 一个纯函数模块不发任何请求）。
  goLogin() {
    go('navigateTo', '/pages/register/index', { what: '注册页', hard: true });   // 2026-09-24 C13-7：走 go.js（同两档提示、栈满 redirectTo）
  }
});
