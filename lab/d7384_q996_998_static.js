// -*- coding: utf-8 -*-
'use strict';
// d7384 问996／997／998：单号整行、提货单两单号格间距、报表单位标签。静态断言，只许加严。
const fs = require('fs'), path = require('path');
const MP = path.join(__dirname, '..', 'miniprogram');
const rd = f => fs.readFileSync(path.join(MP, f), 'utf8');
let bad = 0;
function ok(c, m) { if (c) console.log('  ✓ ' + m); else { bad++; console.log('  ✗ ' + m); } }
// 问1184-02：pages/ext 整页已删（寄存货取消），问996 的 ext/mine 单号整行断言随页退役
const ws = rd('pages/planexport/index.wxss'), wp = rd('pages/pickup-tool/index.wxss');
ok(/\.bp-stub\{[^}]*flex-direction:column/.test(ws), '问997 planexport 两个单号格上下排');
ok(/\.bp-sk\{[^}]*min-height:88rpx/.test(ws), '问997 单号格热区 ≥88rpx');
ok(/\.bp-sk \+ \.bp-sk\{[^}]*border-top/.test(ws), '问997 两格之间有分隔');
ok(/\.bp-stub\{[^}]*flex-direction:column/.test(wp), '问997 pickup-tool 生成物同步');
ok(/金额（元）/.test(rd('pages/monthtrial/diff.wxml')), '问998 差异表金额列标签写单位');
ok(/k: '吨数（吨）'/.test(rd('pages/report/index.js')), '问998 报表吨数列标签写单位');
console.log(bad ? '✗ 共 ' + bad + ' 条' : '✅ 全部通过');
process.exit(bad ? 1 : 0);
