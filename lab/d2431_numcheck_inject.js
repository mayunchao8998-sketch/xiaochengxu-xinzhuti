// 数字节点检查（压测渲染页内运行；d2431 同用）：返回 { n, wrap, overlap, clip }
// ① wrap：数字节点占多于一行（数字一律完整显示、不许断行）
// ② overlap：同一层（同一个固定定位祖先）里两个数字节点的包围盒相交
// ③ clip：数字节点右（左）边超出父元素、或超出任一裁剪祖先（overflow 非 visible，横滑 scroll-view 除外）、或超出页宽
function numCheck() {
  var re = /^[+\-−¥]?\d[\d,]*(\.\d+)?\s?(%|万|吨|元|次|笔|条|单|件|车|天|个|token|\+)?$/;
  var out = { n: 0, wrap: [], overlap: [], clip: [], squeeze: [] }, nodes = [], W = document.documentElement.clientWidth;
  function nm(e) { return String(e.className && e.className.baseVal === undefined ? e.className : e.tagName).slice(0, 24); }
  function fixedOf(e) { for (var a = e; a && a !== document.body; a = a.parentElement) if (getComputedStyle(a).position === 'fixed') return a; return null; }
  [].slice.call(document.querySelectorAll('body *')).forEach(function (e) {
    if (e.children.length || e.closest('[data-wx=scroll-view]')) return;
    var t = (e.textContent || '').trim(); if (!t || !re.test(t)) return;
    var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    var r = e.getBoundingClientRect(); if (!r.width && !r.height) return;
    var rg0 = document.createRange(); rg0.selectNodeContents(e); var qs = [].slice.call(rg0.getClientRects()).filter(function (q) { return q.width > 0; });
    if (qs.length) r = { left: Math.min.apply(null, qs.map(function (q) { return q.left; })), right: Math.max.apply(null, qs.map(function (q) { return q.right; })), top: Math.min.apply(null, qs.map(function (q) { return q.top; })), bottom: Math.max.apply(null, qs.map(function (q) { return q.bottom; })) }; // 用文字实际占的范围，不用元素盒（文字溢出元素盒时盒子看不出）
    nodes.push({ e: e, t: t, r: r, f: fixedOf(e) });
  });
  out.n = nodes.length;
  nodes.forEach(function (o) {
    var rg = document.createRange(); rg.selectNodeContents(o.e);
    var tops = []; [].slice.call(rg.getClientRects()).forEach(function (q) { if (q.width > 0 && !tops.some(function (x) { return Math.abs(x - q.top) < 3; })) tops.push(q.top); });
    if (tops.length > 1) out.wrap.push(nm(o.e) + ' "' + o.t + '" ' + tops.length + '行');
    var p = o.e.parentElement, pr = p && p.getBoundingClientRect();
    var er = o.e.getBoundingClientRect(); if (o.r.right > er.right + 1 && !out.wrap.some(function (x) { return x.indexOf(nm(o.e)) === 0; })) out.clip.push(nm(o.e) + ' "' + o.t + '" 文字出自身盒 ' + Math.round(o.r.right) + '>' + Math.round(er.right));
    if (pr && (o.r.right > pr.right + 1 || o.r.left < pr.left - 1)) out.clip.push(nm(o.e) + ' "' + o.t + '" 出父 ' + nm(p) + ' ' + Math.round(o.r.right) + '>' + Math.round(pr.right));
    else {
      for (var a = p; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
        var ac = getComputedStyle(a); if (ac.overflowX === 'visible') continue;
        var ar = a.getBoundingClientRect(); if (o.r.right > ar.right + 1 || o.r.left < ar.left - 1) { out.clip.push(nm(o.e) + ' "' + o.t + '" 被裁于 ' + nm(a) + ' ' + Math.round(o.r.right) + '>' + Math.round(ar.right)); break; }
      }
    }
    if (o.r.right > W + 1 || o.r.left < -1) out.clip.push(nm(o.e) + ' "' + o.t + '" 出页 ' + Math.round(o.r.right) + '>' + W);
  });
  for (var i = 0; i < nodes.length; i++) for (var j = i + 1; j < nodes.length; j++) {
    var a = nodes[i], b = nodes[j]; if (a.f !== b.f) continue;
    var w = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), h = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (w > 1.5 && h > 1.5) out.overlap.push(nm(a.e) + ' "' + a.t + '" × ' + nm(b.e) + ' "' + b.t + '"');
  }
  // ④ squeeze：文字叶子 >=4 字、盒宽 <2.2 个字号却占 >=3 行（左列被挤成一字一行）
  [].slice.call(document.querySelectorAll('body *')).forEach(function (e) {
    if (e.children.length || e.closest('[data-wx=scroll-view]')) return;
    var t = (e.textContent || '').trim(); if (t.length < 4) return;
    var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    var rg = document.createRange(); rg.selectNodeContents(e);
    var qs = [].slice.call(rg.getClientRects()).filter(function (q) { return q.width > 0; }); if (!qs.length) return;
    var tops = []; qs.forEach(function (q) { if (!tops.some(function (x) { return Math.abs(x - q.top) < 3; })) tops.push(q.top); });
    var w = Math.max.apply(null, qs.map(function (q) { return q.right; })) - Math.min.apply(null, qs.map(function (q) { return q.left; }));
    if (tops.length >= 3 && w < 2.2 * parseFloat(cs.fontSize)) out.squeeze.push(nm(e) + ' "' + t.slice(0, 12) + '" ' + tops.length + '行 宽' + Math.round(w));
  });
  return out;
}
if (typeof module !== 'undefined') module.exports = { src: numCheck.toString() };
