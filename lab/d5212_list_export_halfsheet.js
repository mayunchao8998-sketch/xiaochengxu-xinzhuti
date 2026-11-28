'use strict';
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
// d5212 · 问381-2：流水页「导出」入口是自绘半屏，不用 wx.showActionSheet（定稿 list-B）
//   半屏：两行「按日导单」「导出 Excel」，行热区 ≥112，复用 .xmask（背景透明、无模糊无压暗）＋ .xsheet 中性玻璃；无色、无说明灰字
//   台账无 Excel 权限时只剩「按日导单」；.lite 沿用 .xsheet 的平面帧
//   反证：D5212_MUT=sheet 把 exportMenu 改回 wx.showActionSheet；=mask 给遮罩加压暗；=hit 把行热区改成 88；=ledger 去掉 Excel 行的权限条件，必须红
const fs = require('fs'), path = require('path');
const MUT = process.env.D5212_MUT || '';
const dir = path.join(__dirname, '../miniprogram/pages/list');
let js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
let wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
let wxss = fs.readFileSync(path.join(dir, 'index.wxss'), 'utf8');
if (MUT === 'sheet') js = js.replace(/exportMenu\(\) \{[^\n]*\}/, "exportMenu() { wx.showActionSheet({ itemList: ['按日导单'] }); }");
if (MUT === 'mask') wxss += '\n.xmask{ background:rgba(0,0,0,.4); }\n';
if (MUT === 'hit') wxss = wxss.replace('.er{min-height:112rpx', '.er{min-height:88rpx');
if (MUT === 'ledger') wxml = wxml.replace("wx:if=\"{{view !== 'ledger' || canLedgerXls}}\" bindtap=\"expXls\"", 'bindtap="expXls"');
let bad = 0; const ok = (c, t) => { if (!c) bad++; console.log((c ? '  ✅ ' : '  ❌ ') + t); };
const fn = (name) => { const i = js.indexOf('  ' + name + '() {'); return i < 0 ? '' : js.slice(i, js.indexOf('\n', i)); };
ok(fn('exportMenu') && !/showActionSheet/.test(fn('exportMenu')), 'exportMenu 不用 wx.showActionSheet');
ok(/expOpen:\s*true/.test(fn('exportMenu')), 'exportMenu 打开自绘半屏');
ok(!/wx\.showActionSheet\([^)]*(导出|按日导单)/.test(js), '流水页没有别的 showActionSheet 当导出入口');
const sh = (wxml.match(/<view class="xmask" wx:if="\{\{expOpen\}\}"[\s\S]*?\n  <\/view>\n/) || [''])[0];
ok(/按日导单/.test(sh) && /导出 Excel/.test(sh), '半屏有「按日导单」「导出 Excel」两行');
ok(/wx:if="\{\{view !== 'ledger' \|\| canLedgerXls\}\}" bindtap="expXls"/.test(sh), '台账无 Excel 权限时只剩按日导单');
ok(/bindtap="expDoc"/.test(sh) && /bindtap="closeExp"/.test(sh), '点行进按日导单、点空白收起');
const xm = (wxss.match(/\.xmask\{[^}]*\}/g) || []).join(' ');
ok(/background:transparent/.test(xm) && !/backdrop-filter|gradient/.test(xm) && !/rgba\(0,\s*0,\s*0/.test(xm), '遮罩层透明、不压暗（页面不变灰）');
const hit = /\.er\{[^}]*min-height:(\d+)rpx/.exec(wxss);
ok(hit && +hit[1] >= 112, '行热区 ≥112rpx');
ok(!/\.(er|ea)[^{]*\{[^}]*(#[0-9a-fA-F]{3,6}|rgba?\()/.test(wxss), '半屏两行不带色值（中性、不加色）');
ok(/\.lite \.es[^{]*\{[^}]*rgba\(255,255,255,1\)/.test(wxss), '.lite 半屏不透明（不透出下面的字）');
ok(!/class="[^"]*es[\s\S]{0,600}?(class="(desc|tip|hint|gray)[^"]*")/.test(sh), '半屏无说明灰字');
ok(/\.lite \.xsheet[^{]*\{[^}]*backdrop-filter:none[^}]*box-shadow:none/.test(wxss), '.lite 半屏平面（无模糊无阴影）');
console.log(bad ? '❌ d5212 失败 ' + bad + ' 项' : '✅ d5212 全部通过');
process.exit(bad ? 1 : 0);
