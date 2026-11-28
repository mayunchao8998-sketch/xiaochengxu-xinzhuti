// -*- coding: utf-8 -*-
// d5501 · 问426 乙渲染核：看板预付额度合一块的四态（有额度领导／无各批／暂不可用／.lite 降级）＋缺口态。桩数据与 问424-425-426 乙帧同数。
// 用法：node lab/d5501_q426_render.js [输出目录]   只读 miniprogram，不改业务文件。末行「共 N 张」
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const out = path.resolve(process.argv[2] || path.join(__dirname, 'render_out/q426')); fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const ring = pct => 'background-image:url("data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><circle cx="50" cy="50" r="42" fill="none" stroke="#e8e2d8" stroke-width="12"/><circle cx="50" cy="50" r="42" fill="none" stroke="#c9623e" stroke-width="12" stroke-linecap="round" stroke-dasharray="' + (2.64 * pct) + ' 264" transform="rotate(-90 50 50)"/></svg>') + '");background-size:100% 100%';
const fund = { avail: '1.410', used: '793.590', limit: '795.000', availNeg: false, stock: '164.802', sale: '655.581', directAll: '0.000', stockZero: false, saleZero: false, directZero: true, pct: 100, over: false, unavailable: false, empty: false, noPrice: 0, rc: null };
const fbList = [
  { id: 'a', no: 1, date: '2026-08-14', amount: '480.000', used: '480.000', remain: '0.000', pct: 100, done: true, doneDate: '2026-09-12', turnDays: 29 },
  { id: 'b', no: 2, date: '2026-09-10', amount: '130.000', used: '130.000', remain: '0.000', pct: 100, done: true, doneDate: '2026-10-19', turnDays: 39 },
  { id: 'c', no: 3, date: '2026-09-19', amount: '185.000', used: '183.590', remain: '1.410', pct: 99, done: false }];
const base = { fund: fund, ringPct: 100, ringStyle: ring(100), fundSee: true, noMoney: false, isSalesV: false, fbReady: true, fbDown: false, fbList: fbList, fbCur: { no: 3, remain: '1.410' }, fbRemain: '1.410', fbTotal: '795.000', fbOver: '', showCov: false, b4: { lite: false } };
const S = [
  ['A-有额度领导态', base],
  ['B-无各批', Object.assign({}, base, { fbReady: false, fbList: [] })],
  ['C-暂不可用', Object.assign({}, base, { fund: Object.assign({}, fund, { unavailable: true, avail: '--', used: '--', limit: '--' }), fbDown: true, fbList: [], fbCur: null, fbRemain: '', fbTotal: '' })],
  ['D-lite 降级', Object.assign({}, base, { b4: { lite: true } })],
  ['F-各批已用完', Object.assign({}, base, { fbCur: null, fbList: fbList.map(b => Object.assign({}, b, { done: true, pct: 100, remain: '0.000' })), fbRemain: '0.000' })],
  ['E-批次缺口', Object.assign({}, base, { fbOver: '3.200' })]];
const jobs = S.map(([t, d]) => { const w = 750; return { tag: t, w: w, html: prep(pageHtml('pages/stock/index', d, false), w), png: path.join(out, t + '.png') }; });
renderBatch(jobs, path.join(out, '_tmp')).then(got => {
  fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true });
  got.forEach(g => console.log(g.tag, 'scrollW=' + g.res.scrollW, '横溢出' + g.res.overN, '数字断行' + g.res.num.wrapN, '重叠' + g.res.num.overlapN, '出框' + g.res.num.clipN, '挤字' + g.res.num.squeezeN, '非8倍数' + g.res.spN));
  console.log('共 ' + got.length + ' 张');
  process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
