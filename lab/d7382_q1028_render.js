// -*- coding: utf-8 -*-
// d7382 问1028 渲染：提货页、入库确认、审批、计划页的真 wxml/wxss（默认数据）375 宽出图，一像素＝一 rpx。
// 用法：node lab/d7382_q1028_render.js <输出目录> <标签：改前|改后>    只读 miniprogram；改前＝在 m1113-hb 克隆里跑，改后＝在 m1113-q1025fe 里跑
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
if (!process.argv[2]) { console.log('出图脚本（非断言演练）：须传 <输出目录> <标签>，无参数不出图，跳过（问1081-38 ③环境）'); process.exit(0); }
const out = path.resolve(process.argv[2]); const tagw = process.argv[3] || '图'; fs.mkdirSync(out, { recursive: true });
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { prep, renderBatch } = require('./d2433_render_lib.js');
const PAGES = { '提货页': 'pages/pickup-tool/index', '入库确认': 'pages/binder/index', '审批': 'pages/approve/index', '计划': 'pages/plan/index' };
const jobs = [];
Object.keys(PAGES).forEach(name => {
  let h; try { h = pageHtml(PAGES[name], { navH: 64, sbH: 20, lite: false }, false); } catch (e) { console.log(name, '展开失败', String(e).slice(0, 100)); return; }
  h = h.replace(/style="([^"]*)"/g, (a, v) => 'style="' + v.replace(/(\d+(?:\.\d+)?)rpx/g, '$1px') + '"');
  jobs.push({ tag: name, w: 750, html: prep(h, 750), png: path.join(out, name + '-' + tagw + '.png') });
});
renderBatch(jobs, path.join(out, '_tmp')).then(got => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); console.log('出图 ' + got.length + ' 张'); }).catch(e => { console.error(e); process.exit(1); });
