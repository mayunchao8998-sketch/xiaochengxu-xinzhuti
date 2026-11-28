// -*- coding: utf-8 -*-
// 问571：问568 经营报告「亏损风险规格」名次出图（改前＝097e36391 之前的样式；现状＝灰色等宽右对齐）。走 render_safe 自检。
// 用法：node lab/render_q571_d5922.js <输出目录> [后缀]
// 问589-⑥：原名 d5922_q571_report_rank.js，是出图脚本不是演练（默认写 /Volumes/尿袋/渲染/问571/），照 d5918／d5923 办法改名出 d*.js 清单
const path = require('path'), fs = require('fs');
process.chdir(path.join(__dirname, '..'));
const { pageHtml } = require('./e5b_expand');
const RS = require('./render_safe');
const OUT = process.argv[2] || '/Volumes/尿袋/渲染/问571', TAG = process.argv[3] || '';
const rows = [['Φ25 HRB400E 9m', 1, '86.420', '90 天以上', '−186,240.00'], ['Φ32 HRB400E 12m', 2, '52.180', '60～90 天', '−97,415.00'], ['Φ20 HRB400E 9m', 3, '31.760', '30～60 天', '−41,872.00'], ['Φ16 盘螺', 4, '18.305', '30～60 天', '−12,630.00']].map(r => ({ k: r[0], spec: r[0], rank: r[1], tons: r[2], band: r[3], floatYuan: r[4] }));
const data = { loading: false, v: { stamps: { full: true }, cards: [], alerts: [] }, ready: true, noMoney: false, lossN: 0, kind: 'week', rk: { nRows: 4, asOf: '截至 11-03 日结', rows, sp: null }, sl: null };
const KEEP = '<style>[data-wx="template"],[data-host]{display:none!important}</style><script>(function(){var h=[].slice.call(document.querySelectorAll(".bh")).filter(function(e){return /亏损风险规格/.test(e.textContent)})[0];if(!h)return;var p=h.parentNode;while(p.firstChild&&p.firstChild!==h){p.removeChild(p.firstChild)}})()</script>';
(async () => {
  const b = await RS.open();
  try {
    let html = pageHtml('pages/report/index', Object.assign({ sbH: 94, navH: 174, capR: 204 }, data), true).replace(/style="([^"]*)"/g, (m, t) => 'style="' + t.replace(/(-?[\d.]+)rpx/g, (_, n) => n + 'px') + '"') + KEEP;
    fs.mkdirSync(OUT, { recursive: true });
    // 三方案：改前＝097e36391 之前（粗体深色）；A＝灰色等宽右对齐（现状）；B＝A 的名次数字改青瓷色（--cel-ink）。只差 .rkn
    const A = '.rkn{display:inline-block;width:48px;min-width:0;margin-right:16px;text-align:right;font-weight:400;color:var(--gray);font-variant-numeric:tabular-nums}';
    const V = [['改前', ''], ['A灰色等宽', A], ['B青瓷', A + '.rkn{color:var(--cel-ink)}']];
    const imgs = [];
    for (const v of V) {
      const png = path.join(OUT, '问568-' + v[0] + '-375.png');
      const r = await RS.shot(b, html + '<style>' + v[1] + '</style>', { w: 750, png, tag: '568' + v[0], allowBad: false });
      console.log('已渲染 ' + png + ' 相交' + r.chk.ovlN + ' undefined' + r.chk.badN + ' 占位' + r.chk.phN + ' 被盖' + r.chk.hideN);
      imgs.push(png);
    }
    // 并排：把三张已自检的真图并成一张（每栏上标方案名）
    const cols = imgs.map((f, i) => '<div style="width:750px"><div style="font:600 28px -apple-system,sans-serif;padding:16px 0;text-align:center;color:#222">' + V[i][0] + '</div><img style="width:750px;display:block" src="data:image/png;base64,' + fs.readFileSync(f).toString('base64') + '"></div>').join('');
    const out = path.join(OUT, '问568-改前A B三方案并排.png');
    await RS.shot(b, '<body style="margin:0;background:#fff"><div style="display:flex;gap:32px;width:2326px">' + cols + '</div></body>', { w: 2326, png: out, tag: '568并排', allowBad: true });
    console.log('已渲染 ' + out);
  } finally { await b.close(); }
})().catch(e => { console.log('被自检拦下：' + e.message.slice(0, 400)); process.exit(1); });
