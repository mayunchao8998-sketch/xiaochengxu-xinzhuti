// -*- coding: utf-8 -*-
// d5480 · 问420→问438：问AI「＋添加」半屏。问438（用户已过）取代问420，本演练改钉问438 定稿——
// 半屏底略灰、拍照／相册／文件三块纯白大按钮配单色线条图标、回答方式与无痕两行纯白、无分隔线无紫方块、不加底色；
// 问420 的 .plusfl 一套样式已清，钉其不再回来。末行「共 N 项，通过 M，失败 K」。每组带撤修反证，判据只许更严。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const MP = path.join(__dirname, '..', 'miniprogram', 'pages', 'aiask');
const rd = p => fs.readFileSync(p, 'utf8');
const wxml = rd(path.join(MP, 'index.wxml')), wxss = rd(path.join(MP, 'index.wxss')), js = rd(path.join(MP, 'index.js'));
const X = (() => { const m = { exports: {} }; new Function('module', 'exports', 'require', rd(path.join(MP, 'x1024_l6.js')))(m, m.exports, require); return m.exports; })();

const i0 = wxml.indexOf('<block wx:if="{{plusSheet}}">'), blk = wxml.slice(i0, wxml.indexOf('</block>', i0));
ok(/class="sheet snapsh p438 /.test(blk), '1 添加半屏带 p438 修饰类');
ok(!/p438/.test(wxml.replace(blk, '')), '2 p438 只用在添加半屏（拍单据、上传文件半屏不动）');
ok(!/sheet[^"]*\b(tint|color|bg)\b/.test(blk) && !/p438[^"]*(tint|rose|teal)/.test(blk), '3 半屏不加底色类（问110）');
ok(!/plusfl/.test(wxml) && !/plusfl/.test(wxss) && !/plusfl/.test(js), '4 问420 的 plusfl 类与样式已清，不再回来');
// 入口：每种岗位组合的拍照／相册／文件块都有单色线条图标
const combos = [{ upOk: true, snaps: [{}], cdDirect: true, fx: { deep: true, full: true, mode: true, voice: true }, role: 'boss', memOn: true, incog: false }, { upOk: false, snaps: [{}], role: 'sales', fx: {}, incog: false }, { upOk: true, snaps: [], role: 'guest', fx: {}, incog: false }];
const tileKeys = [...new Set(combos.flatMap(d => X.plusView(d).tiles.map(r => r.k)))];
ok(tileKeys.length === 0, '5 问946：三块大按钮整块不出（' + tileKeys.join('、') + '）');
const iconRule = k => { const re = new RegExp('\\.p438 \\.p4i-(?:[a-z]+, \\.p438 \\.p4i-)*' + k + '(?:, \\.p438 \\.p4i-[a-z]+)*\\{[^}]*background-image:url\\("data:image/svg\\+xml;base64,([A-Za-z0-9+/=]+)"\\)'); const m = wxss.match(re); return m ? Buffer.from(m[1], 'base64').toString() : ''; };
['photo', 'album', 'file', 'snap'].forEach((k, i) => { const s = iconRule(k); ok(/stroke='#3A3F45'/.test(s) && /fill='none'/.test(s) && /stroke-width='1\.7'/.test(s), (6 + i) + ' ' + k + ' 有单色线条图标（描边 #3A3F45、不填充、线宽 1.7）'); });
const sec = wxss.slice(wxss.indexOf('.sheet.p438{'), wxss.indexOf('.page.v8.lite .sheet.p438{') + 80);
const secPlain = sec.replace(/base64,[A-Za-z0-9+/=]+/g, '');
ok(/\.sheet\.p438\{ background:#F1F0ED;/.test(wxss), '10 半屏底略灰 #F1F0ED，不用玻璃渐变');
ok(/\.p438 \.p4b\{[^}]*background:#FFFFFF;/.test(wxss) && /\.p4r\{[^}]*background:#FFFFFF;/.test(wxss), '11 三块大按钮与两行设置行纯白');
ok(!/linear-gradient|radial-gradient/.test(secPlain), '12 添加半屏样式里没有渐变（无紫方块）');
ok(!/border-top\s*:\s*[0-9.]+(rpx|px)\s+solid|border-bottom\s*:\s*[0-9.]+(rpx|px)\s+solid/.test(secPlain.replace(/\.sheet\.p438\{[^}]*\}/, '')), '13 添加半屏内部无分隔线（组间靠间距）');
ok(/\.p438 \.p4rs\{ display:flex; flex-direction:column; gap:16rpx; \}/.test(wxss), '14 设置行之间靠 16rpx 间距分开');
ok(/\.p438 \.p4x::after\{ content:''; position:absolute; left:-8rpx; right:-8rpx; top:-8rpx; bottom:-8rpx; \}/.test(wxss) && /\.p438 \.p4x\{[^}]*width:72rpx; height:72rpx;/.test(wxss), '15 关闭钮 72＋外扩 8 到 88 热区');
ok(/\.p4r\{[^}]*min-height:104rpx;/.test(wxss), '16 设置行高 ≥ 104rpx（热区 ≥ 88）');
ok(/\.page\.v8\.lite \.sheet\.p438\{ box-shadow:none; \}/.test(wxss), '17 lite 降级去阴影');
const nonFont = (secPlain.match(/(?:width|height|min-height|margin[a-z-]*|padding|gap|left|right|top|bottom)\s*:\s*[^;}]*/g) || []).join(' ');
const rp = nonFont.match(/-?\d+rpx/g) || [];
ok(rp.length > 0 && rp.every(x => Math.abs(parseInt(x, 10)) % 8 === 0), '18 添加半屏的尺寸、间距 rpx 值取 8 的倍数（字号除外）');
const solid = secPlain.match(/#[0-9A-Fa-f]{6}\b/g) || [];
ok(solid.every(c => ['#F1F0ED', '#FFFFFF', '#23272B', '#1F5A5C'].includes(c.toUpperCase())), '19 实色只有定稿四色（略灰底、纯白、墨色、青瓷开关）：' + [...new Set(solid)].join('、'));
ok(/\.p4sw\.on\{ background:#1F5A5C; \}/.test(wxss), '20 无痕开关打开用青瓷，不用品牌紫');
// 反证：改坏了必红
ok(!/class="sheet snapsh p438 /.test(blk.replace('snapsh p438', 'snapsh')), '21 撤修反证：去掉 p438 后第 1 项会变红');
ok(/plusfl/.test(wxss + '.snapsh.plusfl .sni{}'), '22 撤修反证：把 plusfl 样式加回来后第 4 项会变红');
ok(/linear-gradient/.test(secPlain + 'background:linear-gradient(135deg,#A9C6F3,#B9A9F0)'), '23 撤修反证：换回渐变方块后第 12 项会变红');
ok(/border-top\s*:\s*[0-9.]+rpx\s+solid/.test('.p4r{ border-top:1rpx solid #ddd; }'), '24 撤修反证：恢复分隔线后第 13 项会变红');
ok(!(iconRule('photo').replace("stroke='#3A3F45'", "stroke='#7B61FF'")).includes("stroke='#3A3F45'"), '25 撤修反证：描边换色后图标项会变红');
ok(!(rp.concat(['30rpx']).every(x => parseInt(x, 10) % 8 === 0)), '26 撤修反证：混进 30rpx 后第 18 项会变红');
console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
process.exit(K ? 1 : 0);
