// -*- coding: utf-8 -*-
'use strict';
// 问1048：窄屏渲染的 rpx 换算。真机 1rpx＝屏宽÷750；本渲染 2 倍屏（750 画布＝375pt，640 画布＝320pt），所以画布宽 w 下 1rpx＝w÷750 像素。
// 旧写法在 640 画布上仍按 1rpx＝1px 算（比真机宽了 17%），会把本来放得下的页面画成「溢出」。
// scaleHtml(h, w)：行内 style 里的 rpx 与 <style> 里已展开的 px，一律乘 w/750（@media 条件里的设备宽不乘，由 prep 另行换算）。w＝750 时原样返回。
function scaleHtml(h, w) {
  const k = w / 750;
  const num = (s) => s.replace(/(-?\d*\.?\d+)(rpx|px)\b/g, (a, n) => (Math.round(parseFloat(n) * k * 1000) / 1000) + 'px');
  h = h.replace(/style="([^"]*)"/g, (a, v) => 'style="' + (k === 1 ? v.replace(/(\d+(?:\.\d+)?)rpx/g, '$1px') : num(v)) + '"');
  if (k === 1) return h;
  return h.replace(/<style[^>]*>([\s\S]*?)<\/style>/g, (a, css) => a.replace(css, css.split(/(@media[^{]*\{)/).map((seg, i) => /^@media/.test(seg) ? seg : num(seg)).join('')));
}
module.exports = { scaleHtml };
