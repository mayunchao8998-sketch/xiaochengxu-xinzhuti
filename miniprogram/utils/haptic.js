// 2026-10-18 问068 轻触感：发送＝轻、提交成功／审批通过＝中、拦截报错＝重。
// 只在 AI 页、新增单、审批页调用；取不到接口或调用失败当没震，不影响业务。
function buzz(type) {
  try {
    if (typeof wx !== 'undefined' && wx.vibrateShort) wx.vibrateShort({ type: type, fail: function () {} });
  } catch (e) {}
}
module.exports = {
  light: function () { buzz('light'); },
  medium: function () { buzz('medium'); },
  heavy: function () { buzz('heavy'); }
};
