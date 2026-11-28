// -*- coding: utf-8 -*-
// d7391 问1029-15 渲染：寄存货货主清单、单位寄存货选择行（物资贸易总部显示为物贸本部），375／320pt。用法：node lab/d7391_q1029_15_render.js <输出目录> <标签>
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
if (!process.argv[2]) { console.log('出图脚本（非断言演练）：须传 <输出目录> <标签>，无参数不出图，跳过（问1081-38 ③环境）'); process.exit(0); }
const out = path.resolve(process.argv[2]); const tagw = process.argv[3] || '图'; fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { scaleHtml } = require('./_scalepx.js');
const { prep, renderBatch } = require('./d2433_render_lib.js');
const row = (name, jc) => ({ name, label: '', jc, zero: false, worth: jc ? '' : '462.300', inW: '2,000.000', outW: '784.200', left: '1,215.800' });
const cases = {
  '货主清单': ['pages/unitstock/owners', { navH: 64, sbH: 20, state: 'ok', owner: '', owners: [row('集采分公司', true), row('物资贸易总部', false)], empty: false, sub: '2 个货主', tot: { left: '1,702.050' }, canIn: true, canOut: true }],
  '单位选择': ['pages/unitstock/index', { navH: 64, sbH: 20, state: 'ok', seg: 'bal', unit: '物资贸易总部', units: ['集采分公司', '物资贸易总部'], unitIdx: 1, bal: [], flow: [] }]
};
const jobs = [];
Object.keys(cases).forEach(k => [750, 640].forEach(w => {
  let h; try { h = pageHtml(cases[k][0], cases[k][1], true); } catch (e) { console.log(k, '展开失败', String(e).slice(0, 200)); return; }
  h = scaleHtml(h, 750);   // 问1048：先把 rpx 按 1:1 写成 px；窄屏缩放只交给 prep 里的 _rpxfit（问1049），这里不再缩，否则二次缩会被 fit 拒
  jobs.push({ tag: k, w, html: prep(h, w), png: path.join(out, '问1029-15-' + k + '-' + (w === 750 ? '375' : '320') + 'pt-' + tagw + '.png') });
}));
renderBatch(jobs, path.join(out, '_tmp')).then(got => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); console.log('出图 ' + got.length + ' 张'); });
