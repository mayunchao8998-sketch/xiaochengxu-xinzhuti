// 问142：半屏开着的计数（模块单例，各组件共用）。底部渐进模糊（components/fade-blur）看到 n>0 就不出层，
// 半屏后面不许有任何模糊带或渐变伸进来。components/sheet 挂上时 +1、收起或卸载时 -1。
module.exports = { n: 0 };
