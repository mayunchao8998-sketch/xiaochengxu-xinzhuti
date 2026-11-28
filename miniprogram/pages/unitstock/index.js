// 问1184-03：旧通知里的寄存货页路径已不存在，这里只做跳转壳，不放任何界面和文案。
// 跳去「我的」页签（页签页由 go.js 的 goTab 走 switchTab，失败有兜底）。
Page({ onLoad() { require('../../utils/go.js').goTab('/pages/mine/index'); } });
