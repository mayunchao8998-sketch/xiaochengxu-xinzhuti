// -*- coding: utf-8 -*-
// d7394 问1048：全站页面在 640 宽画布（＝320pt）下量横向溢出，只列有溢出的页，不改代码。数据取页面默认空数据（有数据才出现的行没覆盖）。用法：node lab/d7394_q1048_overflow_sweep.js [页关键字]
'use strict';
const fs = require('fs'), path = require('path'), Module = require('module');
const srcPath = path.join(__dirname, 'e5b_expand.js');
const m = new Module(srcPath, module); m.filename = srcPath; m.paths = Module._nodeModulePaths(__dirname);
m._compile(fs.readFileSync(srcPath, 'utf8').replace(/\n(if \(require\.main[\s\S]*)$/, '\n') + '\nmodule.exports.pageHtml = pageHtml;', srcPath);
const { pageHtml } = m.exports;
const { scaleHtml } = require('./_scalepx.js');
const { prep, renderBatch } = require('./d2433_render_lib.js');
const app = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'miniprogram', 'app.json'), 'utf8'));
let pages = app.pages.slice(); (app.subpackages || app.subPackages || []).forEach(s => s.pages.forEach(p => pages.push(s.root + '/' + p)));
const only = process.argv[2];
pages = pages.filter(p => !/^pages\/(wxtask|aiask)\//.test(p) && (!only || p.indexOf(only) >= 0));
const jobs = [], fail = [];
const tmp = '/Volumes/尿袋/草稿/d7394_tmp';
pages.forEach(p => {
  let h; try { h = pageHtml(p, {}, true); } catch (e) { fail.push(p + ' 展开失败'); return; }
  h = scaleHtml(h, 750);   // 问1048：先把 rpx 按 1:1 写成 px；窄屏缩放只交给 prep 里的 _rpxfit（问1049），这里不再缩，否则二次缩会被 fit 拒
  jobs.push({ tag: p.replace(/\//g, '_'), w: 640, html: prep(h, 640) });
});
renderBatch(jobs, tmp).then(got => {
  fs.rmSync(tmp, { recursive: true, force: true });
  const hit = got.filter(g => g.res.overN > 0 || g.res.scrollW > 640);
  hit.forEach(g => console.log('溢出', g.tag, JSON.stringify((g.res.over || []).slice(0, 6)).slice(0, 400), 'overN=' + g.res.overN, 'scrollW=' + g.res.scrollW, 'wide=' + JSON.stringify(g.res.wide).slice(0, 200)));
  console.log('共扫 ' + got.length + ' 页（展开失败 ' + fail.length + '），有横向溢出 ' + hit.length + ' 页'); fail.forEach(f => console.log('  ' + f));
}).catch(e => { console.log('扫描失败', e.message); process.exit(1); });
