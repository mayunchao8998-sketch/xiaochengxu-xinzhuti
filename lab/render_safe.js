// -*- coding: utf-8 -*-
// 问571：出图只走这一道——先在渲染页里跑实渲自检（d2433_page_check：undefined 打字、文字被盖、可点／文字框两两相交…），
// 有问题就抛错、不出图；干净才截图。避免「返回箭头压住钟表、写着导出undefined」还交出去。
// 用法：const RS = require('./render_safe'); const b = await RS.open(); const r = await RS.shot(b, html, { w:750, png, tag }); await b.close();
//   html 是 pageHtml 整形后的完整页（750 画布，rpx 已换 px）。自检不过 shot 抛错；RS.check(b, html, w) 只自检不截图（演练反证用）。
const fs = require('fs'), os = require('os'), path = require('path');
require('./_tmpclean.js');   // 问1090-03：临时目录退出／被信号杀都清
const { launch } = require('./cdp_lib');
const CHK = require('./d2433_page_check.js').src();
const { fit } = require('./_rpxfit.js');   // 问1049：640（320pt）按 1rpx＝640÷750 px 缩
async function open() { return launch(); }
function problems(c) {
  const out = [];
  if (c.badN) out.push('文字里有 undefined／NaN 等：' + c.bad.join('；'));
  if (c.phN) out.push('模板占位／空插值残留：' + c.ph.join('；'));
  if (c.hideN) out.push('文字被盖住：' + c.hide.join('；'));
  if (c.ovlN) out.push("可点元素/文字框相交：" + c.ovl.slice(0,4).join("；"));
  return out;
}
async function run(b, html, w, png, allow) {
  html = fit(html, w || 750);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rs-')), f = path.join(tmp, 'p.html');
  fs.writeFileSync(f, ('<style>[data-wx="template"]{display:none!important}</style>' + html).replace('</body>', '<script>' + CHK + '</script></body>').replace(/$/, html.includes('</body>') ? '' : '<script>' + CHK + '</script>'));
  const pg = await b.page(w || 750, 1700);
  try {
    await pg.load(f);
    let c = JSON.parse(await pg.eval('JSON.stringify(pageCheck())'));
    await pg.resize(w || 750, Math.max(900, c.scrollH));
    c = JSON.parse(await pg.eval('JSON.stringify(pageCheck())'));
    if (png && (allow || !problems(c).length)) { fs.mkdirSync(path.dirname(png), { recursive: true }); await pg.shot(png); }
    return c;
  } finally { try { await pg.close(); } catch (e) {} fs.rmSync(tmp, { recursive: true, force: true }); }
}
const check = (b, html, w) => run(b, html, w, null);
async function shot(b, html, o) {
  const c = await run(b, html, o.w, o.png, o.allowBad), pr = problems(c);
  if (pr.length && o.allowBad) { console.log('（改前图：自检如实报出——' + pr.join(' ｜ ').slice(0, 120) + '）'); }
  else if (pr.length) throw new Error('出图自检不过（' + (o.tag || o.png) + '）：' + pr.join(' ｜ '));
  if (!fs.existsSync(o.png)) throw new Error('没截出图 ' + o.png);
  return { png: o.png, chk: c };
}
module.exports = { open, check, shot, problems };
