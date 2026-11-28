// -*- coding: utf-8 -*-
// d6490 · 问815 我的页「业务工具」全格彩色玻璃图标（预览 /Volumes/尿袋/渲染/问815/问815-三版并排-375.png 方案三）
// 判据：每个工具格有 --c 色；底块染色玻璃 rgba(var(--c),.16)＋白描边；线稿走 --ic 遮罩 ::before 同色；icons.wxss 的 --ic 与 background-image 并存；吉祥物格不动。
// 反证：去掉染色、去掉遮罩、去掉某个色、把实心色块写回、icons 去 --ic，对应断言变红。
const L = require('./lib_d313x');
const W = 'miniprogram/pages/mine/index.wxss', I = 'miniprogram/styles/icons.wxss';
L.mutate({
  tint: [W, 'background-color:rgba(var(--c),.16)', 'background-color:rgba(var(--c),1)'],
  mask: [W, '-webkit-mask:var(--ic) center/36rpx 36rpx no-repeat;mask:var(--ic) center/36rpx 36rpx no-repeat', ''],
  color: [W, '.tgi .mic.gmore{--c:110,140,160}', ''],
  edge: [W, 'border:1rpx solid var(--white-a11);background-color', 'border:0;background-color'],
  ic: [I, '.mic.gprice{--ic:', '.mic.gprice{--icx:'],
  // 问828 三条更严判据的反证
  extra: [W, '.tgi .mic.gnotice{--c:214,160,58}', '.tgi .mic.gnotice{--c:214,160,58}.tgi .mic.gnew{--c:1,2,3}'],
  wrong: [W, '.tgi .mic.gmore{--c:110,140,160}', '.tgi .mic.gmore{--c:111,140,160}'],
  other: ['miniprogram/pages/add/index.wxss', '/* ===== 出入库 · 普通 WebView 实底版 ===== */', '/* ===== 出入库 · 普通 WebView 实底版 ===== */\n.mic.gprice{--c:1,2,3}']
});
const css = L.src(W), ic = L.src(I);
const names = ['gprice', 'gquote', 'gappr', 'gsettle', 'gbill', 'gclimit', 'gsfc', 'gbinder', 'grpt', 'grep', 'grecap', 'gext', 'gmine', 'gmore', 'gnotice'];
const miss = names.filter(n => !new RegExp('\\.tgi \\.mic\\.' + n + '[,{][^}]*\\{?').test(css) || !new RegExp('\\.mic\\.' + n + '\\{--ic:url\\("data:image/svg\\+xml,').test(ic));
L.ok(miss.length === 0, '01 15 个工具格都有 --c 色与 --ic 线稿：缺 ' + miss.join(','));
L.ok(/background-color:rgba\(var\(--c\),\.16\)/.test(css) && /border:1rpx solid var\(--white-a11\)/.test(css), '02 底块染色玻璃：rgba(var(--c),.16)＋白描边');
L.ok(/mask:var\(--ic\) center\/36rpx 36rpx no-repeat/.test(css) && /background:rgb\(var\(--c\)\)/.test(css), '03 线稿 ::before 遮罩同色，不用实心色块');
L.ok(/background-image:none/.test(css), '04 底块不再叠墨色线稿');
L.ok(/\.mic\.gprice[^{]*\{background-image:var\(--ic\)\}/.test(ic), '05 其他页的 .mic 仍由 background-image:var(--ic) 出图');
L.ok(/\.tgi \.mic:not\(\.gai\)/.test(css), '06 吉祥物格 .gai 不受影响');
// 问828(a)：mine 页 --c 色值逐个钉死成定稿预览方案三那组色，多／少／错一个都红
const WANT = { gprice: '210,122,84', gquote: '210,122,84', gappr: '194,139,58', gsettle: '143,138,60', gbill: '197,98,126', gclimit: '181,88,143', gsfc: '63,127,191', gbinder: '63,127,191', grpt: '63,127,191', grep: '63,127,191', grecap: '138,116,176', gext: '168,118,74', gmine: '90,158,122', gmore: '110,140,160', gnotice: '214,160,58' };
const got = {};
(css.match(/(?:\.tgi \.mic\.g\w+,?)+\{--c:\d+,\d+,\d+\}/g) || []).forEach(r => { const col = r.match(/--c:([\d,]+)/)[1]; (r.match(/\.mic\.(g\w+)/g) || []).forEach(x => { got[x.slice(5)] = col; }); });
const diff = Object.keys(WANT).filter(k => got[k] !== WANT[k]).concat(Object.keys(got).filter(k => !(k in WANT)));
L.ok(diff.length === 0, '07 mine 页 --c 与定稿预览方案三逐个一致（' + Object.keys(WANT).length + ' 个）：不符 ' + diff.join(','));
// 问828(c)：其他五个样式文件不许出现 .mic.gxxx 彩色规则或 --c 色值
const others = ['app.wxss', 'pages/add/index.wxss', 'pages/add-tool/index.wxss', 'pages/aimem/moretools.wxss', 'pages/aimem/toolset.wxss'];
const bad = others.filter(f => /\.mic\.g(?!ai\b)\w+|--c:\d/.test(L.src('miniprogram/' + f)));
L.ok(bad.length === 0, '08 其他五个样式文件无彩色 .mic.gxxx／--c：' + bad.join(','));
L.ok(!/--c:/.test(ic), '09 icons.wxss 不带色值，线稿统一墨色');
L.done(__filename, { tint: 1, mask: 1, color: 1, edge: 1, ic: 1, extra: 1, wrong: 1, other: 1 });
