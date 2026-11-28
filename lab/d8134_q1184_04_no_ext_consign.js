// -*- coding: utf-8 -*-
// d8134 · 问1184-04 外部寄存撤：提计划无货主行、单位半屏只剩自营／集采／本部（无组名、无「寄存」小标）、更多工具无寄存入口
const run = require('./_a7lib.js');
const chk = (rd, ok) => {
  const none = (s, re) => !re.test(s);
  ['pages/plan/index.wxml', 'pages/add-tool/pg-plan/index.wxml', 'pages/add/index.wxml', 'pages/add-tool/index.wxml', 'pages/import/index.wxml'].forEach(f => {
    const s = rd(f);
    ok(none(s, /ows-t/) && none(s, /ows-h/) && none(s, /item\.ext/) && none(s, /owners\[ownerIdx\]\.ext/), f + '：无「寄存」小标、无组名、无外部全称分支');
  });
  ok(none(rd('pages/plan/index.wxml'), /ownerExt\}\}" bindtap="ownerOpen"/), '提计划：货主行不存在');
  ['pages/add/index.js', 'pages/add-tool/logic.js', 'pages/import/index.js'].forEach(f => {
    const s = rd(f);
    ok(/stockOwners : \[\]\)\.filter\(x => !\(x && x\.ext\)\)/.test(s), f + '：货主名单滤掉外部寄存方');
    ok(none(s, /r\.hd\s*=/) && none(s, /seenExt/), f + '：不再造组名');
  });
  ['pages/plan/index.js', 'pages/add-tool/logic-plan.js'].forEach(f => {
    ok(/d\.stockOwners = d\.stockOwners\.filter\(x => !\(x && x\.ext\)\)/.test(rd(f)) && /const hasExt = false;/.test(rd(f)), f + '：提计划货源滤掉外部寄存方');
  });
  ok(none(rd('pages/aimem/moretools.wxml'), /class="gt">[^<]*寄存/) && none(rd('pages/aimem/moretools.wxml'), /bindtap="go(Ext|Unit|Consign)/) && none(rd('pages/aimem/moretools.js'), /go(Ext|UnitStock|Consign)\(/), '更多工具：无外部寄存／寄存货入口');
};
const sw = (n, f, a, b) => ({ name: n, fn: (file, s) => file === f ? s.split(a).join(b) : s });
run('d8134 问1184-04 外部寄存撤', chk, [
  sw('货主名单不滤外部', 'pages/add/index.js', '.filter(x => !(x && x.ext))', ''),
  sw('提计划货源不滤外部', 'pages/plan/index.js', 'd.stockOwners = d.stockOwners.filter(x => !(x && x.ext));', ''),
  sw('半屏带回寄存小标', 'pages/add/index.wxml', '</block><!--SLOTHOST-->', '<text class="ows-t">寄存</text></block><!--SLOTHOST-->'),
  sw('plan 加回货主行', 'pages/plan/index.wxml', '<wxs module="rg">', '<view wx:if="{{ownerExt}}" bindtap="ownerOpen">货主</view><wxs module="rg">')
]);
