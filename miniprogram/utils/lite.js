// 降级帧判定：全站只这一处（规格「新版视觉-tokens与组件规格」§6、P084：Android 一律 .lite，不做机型阈值；低端机 benchmarkLevel 0～19 同样 .lite）。
// app.js 取一次注入每个页面 / 组件的 data.lite（页面自带的 lite 不再各算各的）；看板首屏冻结，仍用 utils/board4.js 自己那份，不连带。
// iOS「减少动态效果」小程序取不到开关，样式里用 @media (prefers-reduced-motion:reduce) 收动效（app.wxss 新版作用域段）。
function lite() {
  try {
    const d = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync();
    const b = d.benchmarkLevel;
    return d.platform === 'android' || (b >= 0 && b < 20);
  } catch (e) { return false; }
}
// 问1024-02：动效三档。frame（.lite 降级帧）不变；动效另分：low＝benchmarkLevel<20 只留淡入（静态档），
// mid＝Android 且性能够（benchmarkLevel≥20 或取不到）保留 4 件轻动效，high＝iOS 与高性能（全开，不是 lite）。
function motion() {
  try {
    const d = wx.getDeviceInfo ? wx.getDeviceInfo() : wx.getSystemInfoSync();
    const b = d.benchmarkLevel;
    if (b >= 0 && b < 20) return 'low';
    return d.platform === 'android' ? 'mid' : 'high';
  } catch (e) { return 'high'; }
}
// 挂在页面根上的类名：高档不加；mid／low 加 mo-mid／mo-low（样式只在 .lite 下用）
function motionCls() { const m = motion(); return m === 'high' ? '' : 'mo-' + m; }
module.exports = { lite: lite, motion: motion, motionCls: motionCls };
