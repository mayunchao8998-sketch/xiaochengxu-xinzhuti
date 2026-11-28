// -*- coding: utf-8 -*-
// 问1073／问1074：长文件名拆头尾（不再孤字）、提交时间当年省年份／跨年带年。反证：断言写死期望串。
const fs = require('fs'), path = require('path');
let bad = 0;
function ok(c, m) { console.log((c ? '  ✓ ' : '  ❌ ') + m); if (!c) bad++; }
const W = require(path.resolve(__dirname, '../miniprogram/pages/import/fn.wxs'));
const name = '建龙每日报价-2026-11-14-终版二次修.xlsx';
ok(W.head(name) + W.tail(name) === name, '头＋尾拼回全名');
ok(W.tail(name) === '二次修.xlsx'.slice(-8) && W.tail(name).length === 8 && /\.xlsx$/.test(W.tail(name)), '尾＝末 8 字含扩展名：' + W.tail(name));
ok(W.tail(name) !== 'x', '不再孤字「x」');
const short = '发货表.xlsx';
ok(W.head(short) === short && W.tail(short) === '', '≤14 字不拆');
const edge = '12345678901234';
ok(W.head(edge) === edge && W.tail(edge) === '', '恰 14 字不拆');
ok(W.tail(edge + 'a').length === 8, '15 字开始拆');
const wxml = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/import/index.wxml'), 'utf8');
ok(/class="pn pn-f"[^>]*><text class="pn-h">\{\{fn\.head\(fileName\)\}\}<\/text><text class="pn-t">\{\{fn\.tail\(fileName\)\}\}<\/text>/.test(wxml) && /<wxs src="\.\/fn\.wxs" module="fn"/.test(wxml), 'wxml 用头尾两段');
const wxss = fs.readFileSync(path.resolve(__dirname, '../miniprogram/pages/import/index.wxss'), 'utf8');
ok(/\.pn-f\{display:flex;justify-content:center;max-width:100%;\}/.test(wxss) && /\.pn-h\{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;\}/.test(wxss) && /\.pn-t\{flex:none;white-space:nowrap;\}/.test(wxss), '三条 CSS 原样');
// 问1184-03：pages/ext 已删，原 atShort 五条断言随页面退役（原文见 docs/问1184-03-演练退役清单-D组.md）
console.log(bad ? '\n❌ d7337 有 ' + bad + ' 处不对' : '\n✅ d7337 全部通过');
process.exit(bad ? 1 : 0);
