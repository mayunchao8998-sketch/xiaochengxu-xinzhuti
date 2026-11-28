// -*- coding: utf-8 -*-
// d7388 问1025 渲染：手动录入半屏货主胶囊——贸易分公司员工（贸易分公司｜本部）对比集采员工（只集采分公司），375 与 320 两宽，一像素＝一 rpx。
// 用法：node lab/d7388_q1025_manualin_render.js <输出目录> <标签>    只读 miniprogram
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
if (!process.argv[2]) { console.log('出图脚本（非断言演练）：须传 <输出目录> <标签>，无参数不出图，跳过（问1081-38 ③环境）'); process.exit(0); }
const out = path.resolve(process.argv[2]); const tagw = process.argv[3] || '图'; fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const MI = require('../miniprogram/pages/add-tool/sheets/manualin-sheet/mi.js');
const R = 'pages/add-tool/sheets/manualin-sheet/index';
const base = { show: true, lite: false, warehouses: ['示例库房'], suppliers: ['示例供货方'], owner: '', spec: 'HRB400E 12', specNames: ['HRB400E 12'], coil: false, pieces: '', tons: '', date: '2026-11-13', maxDate: '2026-11-13', truck: '', whIdx: 0, spIdx: 0, busy: false, ok: false, focus: '', mine: { name: '示例单位' } };
const cases = { '贸易员工': MI.ownersFor({ role: 'keeper', orgUnit: '贸易分公司' }), '集采员工': MI.ownersFor({ role: 'keeper', orgUnit: '集采分公司' }) };
const jobs = [];
Object.keys(cases).forEach(k => [750, 640].forEach(w => {
  let h; try { h = pageHtml(R, Object.assign({ navH: 64, sbH: 20 }, base, { owners: cases[k] }), true); } catch (e) { console.log(k, '展开失败', String(e).slice(0, 200)); return; }
  h = h.replace(/style="([^"]*)"/g, (a, v) => 'style="' + v.replace(/(\d+(?:\.\d+)?)rpx/g, '$1px') + '"');
  jobs.push({ tag: k, w, html: prep(h, w), png: path.join(out, '问1025-手动录入-' + k + '-' + (w === 750 ? '375' : '320') + 'pt-' + tagw + '.png') });
}));
renderBatch(jobs, path.join(out, '_tmp')).then(got => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); console.log('出图 ' + got.length + ' 张'); }).catch(e => { console.error('渲染失败', e); process.exit(1); });
