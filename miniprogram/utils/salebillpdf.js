// 销售结算单 · 图版 PDF 的入口（薄壳）。问1157 主包瘦身：本体（画单 salebilldraw、拼 PDF pdf）在 detail 分包 lazy-salepdf.js，按需异步取。
// 用法不变：页面 wxml 里放 <canvas type="2d" id="billCv" class="billcv"></canvas>，然后 makeSaleBillPdf(this, orderId)；返回的 Promise 与本体一致。
function makeSaleBillPdf(page, orderId, canvasId) {
  return require.async('../pages/detail/lazy-salepdf.js').then(function (m) {
    return m.makeSaleBillPdf(page, orderId, canvasId);
  }, function () {
    wx.showToast({ title: '加载失败，请重试', icon: 'none' });
  });
}

module.exports = { makeSaleBillPdf };
