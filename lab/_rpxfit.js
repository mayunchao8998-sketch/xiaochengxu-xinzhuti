// 问1049：窄屏渲染的 rpx 换算共用件。
// 真机口径：屏宽恒为 750rpx，1rpx＝屏宽（物理像素）÷750；320pt 屏＝640 渲染像素 → 1rpx＝640÷750≈0.8533px。
// 旧做法把 640 画布当 640rpx 宽（1rpx＝1px），窄屏比真机少 110rpx，排版偏紧，断言按错的尺度量。
// 本件：fit(html, w) 把整页 css（<style> 里和 style="…" 内）的 px 一律按 w÷750 缩（页面生成器把 rpx 以 1:1 写成 px），
// @media 条件里的设备宽不缩（调用方自己乘 2）；w 为 750 及以上原样返回（860＝430pt 同样有此偏差，不在问1049 范围，另报）。
// 量到的是物理像素：要与 rpx 阈值比较，用 px2rpx(px, w) 折回 rpx；要把 rpx 阈值换成 px，用 rpx2px(rpx, w)。
const DESIGN_RPX = 750;
const scaleOf = w => (w < DESIGN_RPX ? w / DESIGN_RPX : 1);
const rpx2px = (r, w) => r * scaleOf(w);
const px2rpx = (p, w) => p / scaleOf(w);
const fmt = n => String(Math.round(n * 1000) / 1000);
function scalePx(str, s) { return str.replace(/(-?\d*\.?\d+)px\b/g, (m, n) => fmt(parseFloat(n) * s) + 'px'); }
function scaleCss(css, s) {   // 跳过 @media 条件行，其余的 px 按 s 缩
  return css.split(/(@media[^{]*\{)/).map(seg => (/^@media/.test(seg) ? seg : scalePx(seg, s))).join('');
}
const MARK = '/*rpxfit*/';
function fit(html, w, lenient) {
  const s = scaleOf(w); if (s === 1) return html;
  if (html.indexOf(MARK) >= 0) return html;   // 已缩过，幂等（prep、RS.shot、e5b_cdp 可叠用）
  if (html.indexOf('width:750px') < 0 && lenient) return html;   // 出图工具里自带缩放的老页（如 render_q377）原样放过
  if (html.indexOf('width:750px') < 0) throw new Error('rpxfit：页面不是 750 画布底（没有 body width:750px，可能调用方已改宽），不能按 ' + w + ' 缩');
  let h = html.replace(/(<style[^>]*>)([\s\S]*?)(<\/style>)/g, (m, a, css, c) => a + scaleCss(css, s) + c);
  h = h.replace(/(\sstyle=")([^"]*)(")/g, (m, a, v, c) => a + scalePx(v, s) + c);
  return h.replace('<style>', '<style>' + MARK);
}
module.exports = { DESIGN_RPX, scaleOf, rpx2px, px2rpx, fit };
