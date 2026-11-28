// -*- coding: utf-8 -*-
// d6521 · 问840「一键导出运营报告」：375／320 两档真渲染——入口按钮、半屏标题都用新文案，页检（重叠、undefined、被遮、横向溢出）零项；截图放 /Volumes/尿袋/渲染/问839/。
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
const { prep, renderBatch } = require('./d2433_render_lib.js');
const out = process.env.RENDER_OUT || '/Volumes/尿袋/渲染/问839';
fs.mkdirSync(out, { recursive: true });
let FAIL = 0; const ok = (c, m) => { if (!c) FAIL++; console.log((c ? '  ✔ ' : '  ❌ ') + m); };
(async () => {
  const base = fix('report/index', false);
  const jobs = [];
  for (const [pt, w] of [[375, 750], [320, 640]]) for (const sheet of [false, true]) {
    const d = JSON.parse(JSON.stringify(base)); d.kind = 'week'; d.narrow = w < 680;
    if (sheet) { d.expShow = true; d.expOpts = [{ k: 'lastWeek', name: '上周', range: '11-02 至 11-08', sealed: true }, { k: 'lastMonth', name: '上月', range: '10-01 至 10-31', sealed: true }, { k: 'month', name: '本月至今', range: '11-01 至 11-09', sealed: false }, { k: 'custom', name: '自选', range: '最长 31 天', sealed: false }]; d.expKind = 'lastWeek'; d.expOk = true; d.expDays = 0; }
    const html = pageHtml('pages/report/index', d, true);
    ok(html.indexOf('一键导出运营报告') >= 0 && !/(^|[^键])导出运营报告/.test(html.replace(/<style[\s\S]*?<\/style>/g, '')), pt + (sheet ? ' 半屏开' : ' 页面') + '：新文案在、旧文案不留');
    jobs.push({ tag: 'q840-' + (sheet ? 'sheet' : 'page'), w, html: prep(html, w), png: path.join(out, 'q840-' + (sheet ? '半屏' : '页面') + '-' + pt + '.png'), badge: null });
  }
  const res = await renderBatch(jobs, path.join(out, '_tmp'));
  res.forEach(r => { const s = JSON.stringify(r.res); const x = r.res, ex = (x.over || []).concat(x.squeeze || []).filter(t => /exp|ttl|trow/.test(t)); console.log(r.tag, r.w, 'scrollW', x.scrollW, '入口相关越界/挤', JSON.stringify(ex)); ok(x.scrollW <= r.w && !ex.length, r.tag + ' ' + r.w + '：无横向溢出、入口与标题不挤不截'); });
  console.log(FAIL ? '\n❌ d6521 失败 ' + FAIL + ' 项' : '\n✅ d6521 通过');
  process.exit(FAIL ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
