// -*- coding: utf-8 -*-
// d6531 问875 渲染：经营报告半屏 ①结算没核 ②暂估入库 ③成本层 的真页面 wxml/wxss 在 375 宽出图（一像素＝一 rpx），带页检查（出界、重叠、挤字）
// 用法：node lab/d6531_q875_render.js [输出目录]    只读 miniprogram
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const out = path.resolve(process.argv[2] || path.join(__dirname, 'render_out/q875')); fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const { mkPage } = require('./mpload');
const pg = mkPage('pages/report/index.js', { call: async () => ({}) });
pg.setData = o => Object.assign(pg.data, o);
pg.data.kind = 'week';
const L = o => Object.assign({ inDate: '2026-10-31', outDate: '2026-11-10', inId: 'IN1', quantityMilli: 22671, cogsFen: 22671 * 368700 / 1000, saleFen: 22671 * 398000 / 1000, grossFen: 22671 * 29300 / 1000 }, o);
const SC = {
  '①结算没核': () => { pg._r = { bottlenecks: [{ code: 'SALE_SETTLEMENT_PENDING', count: 1, ref: { ids: ['s1'], total: 1 }, rows: [{ id: 's1', date: '2026-11-10', spec: 'Φ20×12米', quantityMilli: 22671, saleFen: 43180000, batches: ['RK20261031-002', 'RK20261031-007'] }] }] }; pg.stuckTap({ currentTarget: { dataset: { k: 'settle' } } }); },
  '②暂估入库': () => { pg._r = { bottlenecks: [{ code: 'ESTIMATE_NOT_SETTLED', quantityMilli: 22671, ref: { ids: ['e1'], total: 1 }, rows: [{ id: 'e1', code: 'RK20261030-004', date: '2026-10-30', spec: 'Φ20×12米', quantityMilli: 22671, priceFenPerTon: 398000 }] }] }; pg.stuckTap({ currentTarget: { dataset: { k: 'est' } } }); },
  '③成本层': () => { pg._r = { specs: [{ specKey: 'Φ20×12米', quantityMilli: 50000, saleFen: 1, cogsFen: 1, grossFen: 1, details: [L({}), L({ inDate: '2026-10-22', outDate: '2026-11-03', quantityMilli: 18400, cogsFen: 18400 * 370250 / 1000, saleFen: 18400 * 398000 / 1000, grossFen: 18400 * 27750 / 1000, estimated: true }), { inDate: '2026-08-15', outDate: '2026-10-30', inId: 'IN3', quantityMilli: 9150 }] }] }; pg.dtOpen({ currentTarget: { dataset: { k: 'spec', i: 0 } } }); }
};
const jobs = [];
Object.keys(SC).forEach(name => {
  SC[name]();
  const data = Object.assign({}, pg.data, { dtShow: true, dtFold: true, navH: 64, sbH: 20, lite: false });
  jobs.push({ tag: name, w: 750, html: prep(pageHtml('pages/report/index', data, false).replace(/style="([^"]*)"/g, (a, v) => 'style="' + v.replace(/(\d+(?:\.\d+)?)rpx/g, '$1px') + '"'), 750), png: path.join(out, '问875-落地-' + name + '-375.png') });
});
renderBatch(jobs, path.join(out, '_tmp')).then(got => {
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  let bad = 0;
  got.forEach(g => { const r = g.res; console.log(g.tag, JSON.stringify({ over: r.overN, num: r.num && [r.num.wrapN, r.num.overlapN, r.num.clipN, r.num.squeezeN], bad: r.bad, hide: (r.hide || []).length, cut: (r.cut || []).length }).slice(0, 400)); });
  console.log('出图完成 ' + got.length + ' 张');
}).catch(e => { console.error(e); process.exit(1); });
