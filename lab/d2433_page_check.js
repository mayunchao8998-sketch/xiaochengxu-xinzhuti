// 页面实渲检查（在渲染页内运行；压测渲染与 P72 实渲同用）。1 渲染像素＝1rpx。返回对象：
//  over/wide  横向溢出（元素出页宽、内部裁剪容器内容比盒宽）          overN/wide
//  num        数字节点：断行/重叠/出框/挤字（沿用 d2431）
//  bad        文字叶子等于或含 undefined／NaN／null／true／false／[object …]（模板把变量原样打出来）
//  hide       文字被别的元素盖住（取文字框中心 elementFromPoint；遮罩层 *mask 下的整页变暗不算）
//  cut        文字在 overflow 非 visible 的祖先里被硬切（超出祖先右/下边；text-overflow:ellipsis 且单行的整字省略不算）
//  sp         （margin 左右大于 100 的是 auto 居中／推到行尾，由静态扫描 spacing_scan.py 管声明值）margin／padding／gap 渲染值非 0 且不是 8 的倍数（元素:属性:值）
//  bars/lastBottom/occluded  固定底条与最后一块内容的垂直关系
function pageCheck() {
  var NUM = __NUMCHECK__;
  var W = document.documentElement.clientWidth, H = window.innerHeight, all = [].slice.call(document.querySelectorAll('body *'));
  function nm(e) { return String(e.className && e.className.baseVal === undefined ? e.className : e.tagName).slice(0, 28); }
  function vis(e) { var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return false; var r = e.getBoundingClientRect(); return r.width > 0 || r.height > 0; }
  function inSV(e) { return !!e.closest('[data-wx=scroll-view]'); }
  var modal = document.querySelector('.rsheet,.qsheet');   // 半屏打开时页面本体被半屏盖住是设计，只查半屏里的文字
  var DECO = /(^| )(bglow|bgin|cap)( |$)/;   // 背景光晕、玻璃胶囊的高光层比盒大是装饰，不算内容溢出
  var over = [], fixed = [], leaves = [], wide = [], bad = [], hide = [], cut = [], sp = [];
  var BAD = /(^|[^A-Za-z])(undefined|NaN|null)([^A-Za-z]|$)|\[object |^(true|false)$/;
  all.forEach(function (e) {
    var cs = getComputedStyle(e);
    if (!DECO.test(nm(e)) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0 && cs.overflowX !== 'visible' && !inSV(e) && cs.textOverflow !== 'ellipsis') wide.push(nm(e) + ':' + e.clientWidth + '<' + e.scrollWidth);
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    var r = e.getBoundingClientRect(); if (r.width === 0 && r.height === 0) return;
    var cls = nm(e);
    ['marginTop', 'marginRight', 'marginBottom', 'marginLeft', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'rowGap', 'columnGap'].forEach(function (k) {
      var v = parseFloat(cs[k]); if (!isNaN(v) && v !== 0 && !(/margin(Left|Right)/.test(k) && v > 100) && Math.abs(Math.round(v) % 8) > 0.01 && Math.abs(v - Math.round(v / 8) * 8) > 0.01 && e.tagName !== 'BUTTON') sp.push(cls + ':' + k + ':' + v);
    });
    if (cs.position === 'fixed') { if (r.right > W + 1 || r.left < -1) over.push('FIXED ' + cls + ':' + Math.round(r.left) + '~' + Math.round(r.right)); fixed.push({ cls: cls, top: Math.round(r.top), bottom: Math.round(r.bottom), h: Math.round(r.height), w: Math.round(r.width) }); }
    else if ((r.right > W + 1 || r.left < -1) && !inSV(e) && !DECO.test(nm(e))) over.push(cls + ':' + Math.round(r.left) + '~' + Math.round(r.right));
    if (!e.children.length && (e.textContent || '').trim()) {
      var t = e.textContent.trim();
      if (BAD.test(t)) bad.push(cls + ' "' + t.slice(0, 24) + '"');
      if (!e.closest('[style*=fixed]')) leaves.push(r.bottom);
      var rg = document.createRange(); rg.selectNodeContents(e);
      var qs = [].slice.call(rg.getClientRects()).filter(function (q) { return q.width > 0 && q.height > 0; });
      if (qs.length) {
        var L = Math.min.apply(null, qs.map(function (q) { return q.left; })), R = Math.max.apply(null, qs.map(function (q) { return q.right; })), T = Math.min.apply(null, qs.map(function (q) { return q.top; })), B = Math.max.apply(null, qs.map(function (q) { return q.bottom; }));
        var cx = (L + R) / 2, cy = (T + B) / 2;
        if (cx >= 0 && cx < W && cy >= 0 && cy < H && !(modal && !modal.contains(e))) {
          var top = document.elementFromPoint(cx, cy);
          if (top && top !== e && !e.contains(top) && !top.contains(e) && !/mask/.test(nm(top))) hide.push(cls + ' "' + t.slice(0, 14) + '" 被 ' + nm(top) + ' 盖住');
        }
        for (var a = e.parentElement; a && a !== document.body; a = a.parentElement) {
          var ac = getComputedStyle(a); if (ac.overflowX === 'visible' && ac.overflowY === 'visible') continue; if (inSV(a)) break;
          var ar = a.getBoundingClientRect();
          var ell = ac.textOverflow === 'ellipsis' && qs.length === 1 && a === e.parentElement || (cs.textOverflow === 'ellipsis');
          if ((R > ar.right + 1 || L < ar.left - 1 || B > ar.bottom + 1 || T < ar.top - 1) && !ell) cut.push(cls + ' "' + t.slice(0, 14) + '" 被硬切于 ' + nm(a));
          break;
        }
      }
    }
  });
  // 问571：可点元素（data-tap）与文字叶子两两相交就报（祖先／后代不算；固定层与流内容之间的压盖由 occluded 管；相交面积须 >2×2）
  var ovl = [];
  (function () {
    var bx = [];
    all.forEach(function (e) {
      var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
      var tap = e.getAttribute('data-tap') === '1', tx = !e.children.length && (e.textContent || '').trim();
      if (!tap && !tx) return;
      var r = e.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return;
      if (modal && !modal.contains(e)) return;
      if (e.closest('[data-wx="template"]')) return; // 模板定义不是真页面内容
      if (tx && !tap) { var rg = document.createRange(); rg.selectNodeContents(e); var q = [].slice.call(rg.getClientRects()).filter(function (z) { return z.width > 0 && z.height > 0; }); if (!q.length) return; r = { left: Math.min.apply(null, q.map(function (z) { return z.left; })), right: Math.max.apply(null, q.map(function (z) { return z.right; })), top: Math.min.apply(null, q.map(function (z) { return z.top; })), bottom: Math.max.apply(null, q.map(function (z) { return z.bottom; })) }; }
      var fx0 = false; for (var a = e; a && a !== document.body; a = a.parentElement) { if (getComputedStyle(a).position === 'fixed') { fx0 = true; break; } }
      bx.push({ e: e, r: r, fx: fx0, tap: tap });
    });
    for (var i = 0; i < bx.length; i++) for (var j = i + 1; j < bx.length; j++) {
      var A = bx[i], B = bx[j]; if (A.e.contains(B.e) || B.e.contains(A.e) || A.e.parentElement === B.e.parentElement) continue;
      var w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left), h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
      if (w > 2 && h > 2) ovl.push(nm(A.e) + (A.tap ? '[可点]' : '"' + (A.e.textContent || '').trim().slice(0, 8) + '"') + ' × ' + nm(B.e) + (B.tap ? '[可点]' : '"' + (B.e.textContent || '').trim().slice(0, 8) + '"') + ' ' + Math.round(w) + '×' + Math.round(h));
    }
  })();
  // 问571 审核退回：模板占位／空插值（示例名称、示例文字、「已查 项」缺数字、残留花括号）也不许出图；wx:if 为假的块要么不排、要么就是数据没给全
  var ph = [];
  all.forEach(function (e) {
    if (e.children.length) return; var t = (e.textContent || '').trim(); if (!t) return;
    var cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    if (e.closest('[data-wx="template"]')) return;
    if (/示例名称|示例文字|\{\{|\}\}/.test(t) || /(已查|共|查了|合计|第|约|待)\s+(项|条|笔|张|吨|元|天)/.test(t)) ph.push(nm(e) + ' "' + t.slice(0, 12) + '"');
  });
  var fx = fixed.filter(function (f) { return f.h < H * 0.5 && f.w > W * 0.3 && f.top > H * 0.4 && !/mask|sheet/.test(f.cls); });
  var lastBottom = leaves.length ? Math.max.apply(null, leaves) : 0;
  var nc = NUM(); var u = function (a) { return a.slice(0, 6); };
  var res = { num: { n: nc.n, wrap: u(nc.wrap), overlap: u(nc.overlap), clip: u(nc.clip), wrapN: nc.wrap.length, overlapN: nc.overlap.length, clipN: nc.clip.length, squeeze: u(nc.squeeze), squeezeN: nc.squeeze.length },
    W: W, scrollW: document.documentElement.scrollWidth, scrollH: document.documentElement.scrollHeight, over: over.slice(0, 8), overN: over.length, wide: wide.slice(0, 8), bars: fx, lastBottom: Math.round(lastBottom),
    bad: bad.slice(0, 8), badN: bad.length, hide: hide.slice(0, 8), hideN: hide.length, cut: cut.slice(0, 8), cutN: cut.length, ovl: ovl.slice(0, 8), ovlN: ovl.length, ph: ph.slice(0, 8), phN: ph.length, sp: sp.slice(0, 12), spN: sp.length };
  res.occluded = fx.some(function (f) { return lastBottom > f.top + 1; });
  return res;
}
if (typeof module !== 'undefined') module.exports = { src: function () { return 'var __numSrc=' + JSON.stringify(require('./d2431_numcheck_inject.js').src) + ';' + pageCheck.toString().replace('__NUMCHECK__', '(new Function(__numSrc+";return numCheck;"))()'); } };

// 问1089-06：本文件是「注入渲染页的检查函数库」（被 d2433_render_lib／render_safe 引用），原先单独 node 跑不出任何输出、也不判定。
// 直接运行时改为自检：①src() 能生成并通过语法编译；②真 Chrome 里喂一张「干净页」必须全 0，一张「毛病页」（横向出屏、文字 undefined、文字被盖住）必须各自报出来——
// 检查函数哪天失灵（漏报）本自检就红。末行「d2433 自检：全过 / 有 N 处不对」。
if (typeof require !== 'undefined' && require.main === module) {
  (async function () {
    var fs = require('fs'), path = require('path'), os = require('os'), bad = 0;
    require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
    var ok = function (c, m) { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
    console.log('【d2433】页面实渲检查函数自检');
    var code = module.exports.src();
    var compiled = true; try { new Function(code + ';return pageCheck;'); } catch (e) { compiled = false; console.log(String(e.message)); }
    ok(typeof code === 'string' && code.length > 2000 && /function pageCheck/.test(code) && !/__NUMCHECK__/.test(code), 'src() 生成完整（占位已替换、函数在）');
    ok(compiled, 'src() 通过语法编译');
    var head = '<!doctype html><meta charset="utf-8"><style>body{margin:0;width:750px;font-size:28px}.a{width:200px;height:48px;margin:16px}</style>';
    var clean = head + '<body><div class="a">本部库存 12.500</div><div class="a">合计 3,456.00</div>';
    var dirty = head + '<body><div class="a">状态 undefined</div><div class="a" style="width:900px;white-space:nowrap">很长很长的一行文字撑出页宽</div>'
      + '<div class="a" style="position:relative">被盖住的字</div><div style="position:absolute;left:0;top:16px;width:300px;height:60px;background:#fff">盖板</div>';
    var tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'd2433-'));
    var b = null;
    try {
      var cdp = require('./cdp_lib.js'); b = await cdp.launch();
      var run = async function (name, html) {
        var f = path.join(tmp, name + '.html');
        fs.writeFileSync(f, html + '<script>' + code + '</script></body>');
        var pg = await b.page(750, 1200); await pg.load(f, 500);
        return JSON.parse(await pg.eval('JSON.stringify(pageCheck())'));
      };
      var c = await run('clean', clean), d = await run('dirty', dirty);
      ok(c.badN === 0 && c.overN === 0 && c.hideN === 0 && c.cutN === 0, '干净页：bad／over／hide／cut 全 0（' + [c.badN, c.overN, c.hideN, c.cutN].join('／') + '）');
      ok(d.badN >= 1, '毛病页：文字叶子含 undefined 被报出（bad ' + d.badN + '）');
      ok(d.overN >= 1, '毛病页：元素出页宽被报出（over ' + d.overN + '）');
      ok(d.hideN >= 1, '毛病页：文字被盖住被报出（hide ' + d.hideN + '）');
    } catch (e) { ok(false, '起 Chrome 或渲染失败：' + String(e.message).slice(0, 120)); }
    try { if (b) await b.close(); } catch (e) {}
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) {}
    console.log(bad ? '\n❌ d2433 自检：有 ' + bad + ' 处不对' : '\n✅ d2433 自检：全过');
    process.exit(bad ? 1 : 0);
  })();
}
