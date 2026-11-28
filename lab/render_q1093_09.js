// -*- coding: utf-8 -*-
// 问1093-09 出图：经营报告「出账稿」盈亏卡与「亏损风险规格」，375／320 各一张。用法：node lab/render_q1093_09.js <输出目录> <标记：改前|改后>
// 只读；Chrome 一批只起一个（cdp_lib）；改前请在 git stash 了本批改动后跑。
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2] || '/tmp/q1093_09'), tag = process.argv[3] || '改后'; fs.mkdirSync(out, { recursive: true });
const mp = path.join(__dirname, '..', 'miniprogram/pages/report/');
const LD = require(mp + 'ledgerdraft.js'), WR = require(mp + 'weekrisk.js');
const cloud = (o) => Object.assign({ status: 'ok', periodText: '11/09–11/11', basis: '先进先出', src: '封存周报快照', asOfText: '数据截至 2026-11-11 18:12（实时，未封存）',
  cells: [{ k: '收入', v: '531,512' }, { k: '先进先出成本', v: '400,000' }, { k: '毛利', v: '131,512' }], saleFen: 53151200, cogsFen: 40000000, grossFen: 13151200, pendingMilli: 0,
  loss: { status: 'ok', n: 0, rows: [] }, drop: { status: 'ok', totalYuan: -9653, totalFen: -965312, rows: [{ spec: 'Φ28×12000', text: 't', floatYuan: -2823, floatFen: -282345 }] }, unbilled: null, diff: [] }, o || {});
const rkd = { status: 'ok', asOfText: '数据截至 2026-11-11 18:12（实时，未封存）', rows: [
  { spec: 'Φ28×12000', rank: 1, tons: 121.7, band: '0–30 天', floatYuan: -2823, floatFen: -282345 },
  { spec: 'Φ32×12000', rank: 2, tons: 49.98, band: '0–30 天', floatYuan: -1999, floatFen: -199900 }] };
const cases = [
  ['盈亏卡-本周-三格', 'week', '本周', cloud()],
  ['盈亏卡-本月-有未计价吨', 'month', '本月', cloud({ pendingMilli: 12340, loss: { status: 'ok', n: 2, rows: [] } })],
  ['盈亏卡-本月-大数两列', 'month', '本月', cloud({ grossFen: 123456789012, saleFen: 123456789012 + 40000000 })]];
(async () => {
  const b = await launch();
  for (const w of [750, 640]) for (const [name, kind, per, d] of cases) {
    const data = JSON.parse(JSON.stringify(fix('report/index', false))); data.kind = kind; data.noMoney = false; data.full = true;
    data.ld = LD.view(d, per); data.rk = WR.view(rkd); data.rkPer = per; data.lossN = 0;
    let h = fit(pageHtml('pages/report/index', data, true), w).replace('</style>', '*{animation-delay:-9s!important;animation-duration:.01s!important}</style>').replace('width:750px', 'width:' + w + 'px').replace(/<canvas[^>]*>/g, '<div>').replace(/<\/canvas>/g, '');
    const hp = path.join(out, tag + '__' + name + '-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1500); await pg.load(hp, 900);
    for (const [part, key] of [['出账稿', '出账稿'], ['亏损风险规格', '亏损风险规格']]) {
      if (part === '亏损风险规格' && name !== cases[0][0]) continue;
      await pg.eval("(()=>{const e=[...document.querySelectorAll('.bh')].find(x=>x.textContent.indexOf('" + key + "')===0);if(e){window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-24);}return !!e})()");
      await new Promise(r => setTimeout(r, 250));
      await pg.shot(path.join(out, tag + '__' + name + (part === '出账稿' ? '' : '-规格列表') + '-' + (w === 750 ? 375 : 320) + '.png'));
    }
    const m = await pg.eval("(()=>{const bad=[];document.querySelectorAll('.cells .cv,.cells .cl').forEach(e=>{if(e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>document.documentElement.clientWidth)bad.push(e.textContent)});return JSON.stringify({clip:bad})})()");
    console.log(name, w, m); await pg.close();
  }
  await b.close();
})();
