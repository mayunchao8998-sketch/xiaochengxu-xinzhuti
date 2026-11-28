// -*- coding: utf-8 -*-
// d7385 问1004-70 渲染（custbook 首页数格）：ext/mine 流水、planexport 提货票、monthtrial/diff 差异表，带数据，375 与 320 两宽出图，一像素＝一 rpx。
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
  'pages/custbook/index': { mineOnly: false, seg: 'all', shown: [
    { key: 'k1', name: '示例客户甲', flag: 'near', tag: '接近', books: [{ t: '赊销', k1: '额度', v1: '300.000', k2: '已占用＋应收', v2: '256.480', v3: '43.520', f: '' }] },
    { key: 'k2', name: '示例客户乙', flag: '', tag: '', books: [{ t: '预付', k1: '已打款', v1: '120.000', k2: '已占用', v2: '88.915', v3: '31.085', f: '' }] }] }
};
const jobs = [];
Object.keys(D).forEach(route => [750, 640].forEach(w => {
  let h; try { h = pageHtml(route, Object.assign({ navH: 64, sbH: 20 }, D[route]), true); } catch (e) { console.log(route, '展开失败', String(e).slice(0, 160)); return; }
  h = h.replace(/style="([^"]*)"/g, (a, v) => 'style="' + v.replace(/(\d+(?:\.\d+)?)rpx/g, '$1px') + '"');
  jobs.push({ tag: route.replace(/\//g, '-'), w, html: prep(h, w), png: path.join(out, route.replace(/\//g, '-') + '-' + (w === 750 ? '375' : '320') + '-' + tagw + '.png') });
}));
renderBatch(jobs, path.join(out, '_tmp')).then(got => { fs.rmSync(path.join(out, '_tmp'), { recursive: true, force: true }); console.log('出图 ' + got.length + ' 张'); }).catch(e => { console.error(e); process.exit(1); });
