// -*- coding: utf-8 -*-
// d7383 问996／997／998 渲染：ext/mine 流水、planexport 提货票、monthtrial/diff 差异表，带数据，375 与 320 两宽出图，一像素＝一 rpx。
// 用法：node lab/d7383_q996_998_render.js <输出目录> <标签：改前|改后>    只读 miniprogram；改前＝在 m1113-hb 克隆里跑，改后＝在 m1113-q1025fe 里跑
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
if (!process.argv[2]) { console.log('出图脚本（非断言演练）：须传 <输出目录> <标签>，无参数不出图，跳过（问1081-38 ③环境）'); process.exit(0); }
const out = path.resolve(process.argv[2]); const tagw = process.argv[3] || '图'; fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const D = {
  'pages/ext/mine/index': { mine: { name: '示例单位' }, tab: 'flow', month: '', flows: [
    { k: '1', kind: '入库', out: false, spec: 'HRB400E φ18', tons: '62.480', pieces: 120, date: '2026-10-15', code: 'RK20261015-001', truck: '晋A·8K231', coil: false },
    { k: '2', kind: '出库', out: true, spec: 'HRB400E φ25', tons: '88.915', pieces: 86, date: '2026-10-18', code: 'CK20261018-007', truck: '晋A·6F905', coil: false },
    { k: '3', kind: '入库', out: false, spec: '盘螺 φ8', tons: '41.075', pieces: 0, date: '2026-10-21', code: 'RK20261021-003', truck: '晋C·2D417', coil: true }] },
  'pages/planexport/index': { noMoney: false, list: [{ _id: 'a', orderId: 'a', code: 'TH-20261112-005', saleCode: 'SJTH-20261112-005', rows: [
    { disp: 'HRB400E φ18', grade: 'HRB400E', reachDate: '11-10', wText: '62.480' }, { disp: 'HRB400E φ25', grade: 'HRB400E', reachDate: '11-10', wText: '88.915' }], cars: [] }] },
  'pages/monthtrial/diff': { monthText: '2026年10月', list: [
    { tag: '漏记', doc: 'RK20261008-002', occ: '10-08', recv: '', adj: '10 月', amount: '12,860.50' },
    { tag: '冲销', doc: 'RK20261012-004', occ: '10-12', recv: '11-03', adj: '11 月', amount: '-3,420.00' }], foot: null }
};
const jobs = [];
Object.keys(D).forEach(route => [750, 640].forEach(w => {
  let h; try { h = pageHtml(route, Object.assign({ navH: 64, sbH: 20 }, D[route]), true); } catch (e) { console.log(route, '展开失败', String(e).slice(0, 160)); return; }
  h = h.replace(/style="([^"]*)"/g, (a, v) => 'style="' + v.replace(/(\d+(?:\.\d+)?)rpx/g, '$1px') + '"');
  jobs.push({ tag: route.replace(/\//g, '-'), w, html: prep(h, w), png: path.join(out, route.replace(/\//g, '-') + '-' + (w === 750 ? '375' : '320') + '-' + tagw + '.png') });
}));
renderBatch(jobs, path.join(out, '_tmp')).then(got => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); console.log('出图 ' + got.length + ' 张'); }).catch(e => { console.error(e); process.exit(1); });
