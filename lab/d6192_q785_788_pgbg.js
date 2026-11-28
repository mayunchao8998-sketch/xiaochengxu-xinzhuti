// -*- coding: utf-8 -*-
// 问788 子页背景固定全屏底层，滚动不断缝
// 用法：UNITSTOCK_LEGACY_NEW=1 node lab/d6192_q785_788_pgbg.js
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram');
const rd = p => fs.readFileSync(path.join(R, p), 'utf8');
let pass = 0, fail = 0; const ok = (c, m) => { if (c) pass++; else { fail++; console.log('✗ ' + m); } };
const bad = (c, m) => ok(!c, '反证 ' + m);   // 反证：被破坏的版本必须判红
const A = 'pages/aiask/';
const js = rd(A + 'index.js'), wxml = rd(A + 'index.wxml'), wxss = rd(A + 'index.wxss');

const pages = ['hist/index', 'hist/sess/index', 'snap/index'];
const good = (xw, xs) => /^<view class="pgbg"><\/view>/.test(xw) && /\.pgbg\{[^}]*position:fixed[^}]*left:0[^}]*top:0[^}]*right:0[^}]*bottom:0[^}]*z-index:-1[^}]*linear-gradient\(160deg,#DCE0EA 0%,#EDEAE8 38%,#EDE9E3 70%,#DCE4DC 100%\)/.test(xs) && !/page\{[^}]*min-height:100vh/.test(xs);
pages.forEach(p => {
  const xw = rd(A + p + '.wxml'), xs = rd(A + p + '.wxss');
  ok(good(xw, xs), '788：' + p + ' 背景是固定全屏底层、渐变值不变');
  bad(good(xw, xs.replace('position:fixed', 'position:absolute')), '788：' + p + ' 改回非固定必须判红');
  bad(good(xw, xs.replace(/\.pgbg\{/, 'page{min-height:100vh;} .pgbg{')), '788：' + p + ' 回到单屏高必须判红');
});

console.log(fail ? '❌ d6192 ' + fail + ' 条失败' : '✅ d6192 全部通过（共 ' + pass + ' 条）');
process.exit(fail ? 1 : 0);
