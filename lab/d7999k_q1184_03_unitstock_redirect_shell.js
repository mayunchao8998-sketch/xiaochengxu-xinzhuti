// -*- coding: utf-8 -*-
// d7999k · 问1184-03 审核裁：旧通知落地页 pages/unitstock/index 保留为只跳转的空壳（已注册、会跳转、无界面元素）
const run = require('./_a7lib.js');
const chk = (rd, ok) => {
  const app = JSON.parse(rd('app.json'));
  const all = (app.pages || []).concat((app.subpackages || []).reduce((a, s) => a.concat((s.pages || []).map(x => s.root + '/' + x)), []));
  ok(all.indexOf('pages/unitstock/index') >= 0, '01 pages/unitstock/index 已在 app.json 注册');
  const js = rd('pages/unitstock/index.js');
  ok(/onLoad\s*\(\s*\)\s*\{[\s\S]*goTab\(\s*'\/pages\/mine\/index'\s*\)/.test(js), '02 onLoad 经 go.js 的 goTab 跳去 pages/mine/index（页签页走 switchTab，失败有兜底）');
  ok(rd('pages/unitstock/index.wxml').trim() === '', '03 wxml 为空：无任何界面和文案');
  ok(rd('pages/unitstock/index.wxss').trim() === '', '04 wxss 为空');
  ok(!/usingComponents/.test(rd('pages/unitstock/index.json')), '05 json 不引组件');
  ok(!/setData|<text|<view/.test(js), '06 js 无渲染数据');
};
run('d7999k 问1184-03 unitstock 跳转壳', chk, [
  { name: '删掉跳转', fn: (file, s) => file === 'pages/unitstock/index.js' ? s.replace(/goTab\([^)]*\);?/, '') : s },
  { name: '壳里放界面', fn: (file, s) => file === 'pages/unitstock/index.wxml' ? '<view>寄存货</view>' : s },
  { name: '取消注册', fn: (file, s) => file === 'app.json' ? s.replace('{ "root": "pages/unitstock", "pages": ["index"] },', '') : s }
]);
