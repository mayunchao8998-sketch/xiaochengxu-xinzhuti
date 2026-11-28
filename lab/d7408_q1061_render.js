// -*- coding: utf-8 -*-
// d7408 问1061 渲染：ext/mybill 有数据 375／320（改自 d7392）；原 d7392 问1047／问1048 渲染：导入页（发货明细预览）、ext/admin 出账半屏，375／320pt，并量页面是否横向溢出。用法：node lab/d7392_q1047_48_render.js <输出目录> <标签> [页]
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
const rows = [
  { uid: 1, ticketNo: 'JL20261112001', truck: '晋A12345', w: '5.000', spec: 'Φ20×12米', pieces: 40, coil: false, priceDate: '2026-11-12' },
  { uid: 2, ticketNo: 'JL20261112002', truck: '晋A67890', w: '4.538', spec: 'Φ25×9米', pieces: 20, coil: false, priceDate: '' }
];
const cases = {
  'ext账单-已出账': ['pages/ext/mybill/index', { loading: false, error: '', lite: false, b: { month: '2026-11', pill: '已出账', pcls: 'ok', noRate: 0, tonDays: '1,286.500', amount: '38,595.00', paidMode: false, issued: '11-30', paid: '', rates: [{ from: '11-01 起', yuan: '0.30 元/吨·天' }], days: [{ d: '11-01', tons: '412.300', yuan: '123.69', hi: false }, { d: '11-02', tons: '430.100', yuan: '129.03', hi: true }] } }],
  'ext账单-已到账': ['pages/ext/mybill/index', { loading: false, error: '', lite: false, b: { month: '2026-10', pill: '已到账', pcls: 'ok', noRate: 2, tonDays: '1,100.000', amount: '33,000.00', paidMode: true, issued: '10-31', paid: '11-05', rates: [{ from: '10-01 起', yuan: '0.30 元/吨·天' }], days: [{ d: '10-01', tons: '400.000', yuan: '120.00', hi: false }] } }]
};
const only = process.argv[4];
const jobs = [];
Object.keys(cases).filter(k => !only || k.indexOf(only) >= 0).forEach(k => [750, 640].forEach(w => {
  let h; try { h = pageHtml(cases[k][0], cases[k][1], true); } catch (e) { console.log(k, '展开失败', String(e).slice(0, 300)); return; }
  h = scaleHtml(h, 750);   // 问1048：先把 rpx 按 1:1 写成 px；窄屏缩放只交给 prep 里的 _rpxfit（问1049），这里不再缩，否则二次缩会被 fit 拒
  jobs.push({ tag: k, w, html: prep(h, w), png: path.join(out, '问1061-' + k + '-' + (w === 750 ? '375' : '320') + 'pt-' + tagw + '.png') });
}));
renderBatch(jobs, path.join(out, '_tmp')).then(got => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); got.forEach(g => console.log(g.tag, g.w, JSON.stringify(g.res).slice(0, 300))); console.log('出图 ' + got.length + ' 张'); });
