// -*- coding: utf-8 -*-
// 问1093-29 出图与量尺：经营报告「按规格」「谁卖的」两表，表头文字右缘（墨迹）对数字右缘。用法：node lab/render_q1093_29.js <输出目录> <标记：改前|改后>
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand.js');
const fix = require('./d2860_fix.js');
const { fit } = require('./_rpxfit.js');
const { launch } = require('./cdp_lib.js');
const out = path.resolve(process.argv[2] || '/Volumes/尿袋/渲染/问1093'), tag = process.argv[3] || '改后'; fs.mkdirSync(out, { recursive: true });
(async () => {
  const b = await launch();
  for (const w of [750, 640]) {
    const data = JSON.parse(JSON.stringify(fix('report/index', false))); data.kind = 'week'; data.noMoney = false; data.full = true;
    const k = 'week'; data.v = Object.assign({}, data.v || {}, {
      specs: { rows: [{ key: 'a', i: 0, name: 'Φ20×12米', tons: '22.671', gross: '1,314.92', tap: true }], tot: { tons: '22.671', gross: '1,314.92' } },
      managers: [{ key: 'm', name: '李杰', tons: '22.671', gross: '1,314.92', tap: true }] });
    let h = fit(pageHtml('pages/report/index', data, true), w).replace('width:750px', 'width:' + w + 'px').replace(/<canvas[^>]*>/g, '<div>').replace(/<\/canvas>/g, '');
    const hp = path.join(out, tag + '__经营报告两表表头-' + (w === 750 ? 375 : 320) + '.html'); fs.writeFileSync(hp, h);
    const pg = await b.page(w, 1400); await pg.load(hp, 900);
    await pg.eval("(()=>{const e=[...document.querySelectorAll('.bh')].find(x=>x.textContent.indexOf('按规格')===0);if(e)window.scrollTo(0,e.getBoundingClientRect().top+window.scrollY-24);return !!e})()");
    await new Promise(r => setTimeout(r, 250));
    // 量尺：每张表表头最后一个数列的墨迹右缘 与 数据行同列数字右缘（px，含差值）
    const m = await pg.eval("(()=>{const ink=(el)=>{const r=document.createRange();r.selectNodeContents(el);const rc=r.getBoundingClientRect();const cs=getComputedStyle(el);const c=document.createElement('canvas').getContext('2d');c.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;const t=el.textContent.trim();const mm=c.measureText(t);return rc.right-(mm.width-mm.actualBoundingBoxRight)};const res=[];document.querySelectorAll('.tbi').forEach(t=>{const th=t.querySelectorAll('.tr.th .c');const d=t.querySelectorAll('.tr:not(.th) .c');if(!th.length||!d.length)return;const i=th.length-1;res.push({head:th[i].textContent,gap:+(ink(th[i])-ink(d[i])).toFixed(2)})});return JSON.stringify(res)})()");
    console.log(tag, w, m);
    await pg.shot(hp.replace(/\.html$/, '.png')); await pg.close();
  }
  await b.close();
})();
