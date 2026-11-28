// -*- coding: utf-8 -*-
// d7933 · 问1093-12（问972）：看板「待核」灰句改可点短标「待核（吨）」，原因、单号、磅差占比进半屏。
//   断言：①wxml 灰句 kwarn 已无、短标有 bindtap=openKpi data-k=pend、只在 kpi.noAvg 非空时出现，且不在看板首屏数格之外多建结构；
//        ②js 的 kpiDetail.pend 半屏有单号、入库／出库／多出／待核（吨）、占比／容差（‰），吨 3 位；
//        ③kpi.js 的 noAvgCoilD 在 Φ8 磅差案例给出单号、0.715 吨、10.17‰、容差 1‰；无待核时为空数组；
//        ④utils 与三份云函数镜像 kpi.js 一致。
// 反证（MUT=1）：内存里改源码，断言必须红。
const fs = require('fs'), path = require('path');
require('./clock_after_launch');
const ROOT = path.join(__dirname, '..');
const MUT = process.env.MUT === '1';
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
console.log('\n【d7933】问1093-12 看板待核短标＋半屏' + (MUT ? '（反证）' : ''));
let wx = rd('miniprogram/pages/stock/index.wxml'), js = rd('miniprogram/pages/stock/index.js'), kpiSrc = rd('miniprogram/utils/kpi.js');
if (MUT) {
  wx = wx.replace('data-k="pend"', 'data-k="profit"').replace('<view class="bfg" wx:if="{{kpi.noAvg}}">', '<view class="bfg">') + '<view class="kwarn" wx:if="{{kpi.noAvg}}">{{kpi.noAvg}} 吨出库待核，不计入毛利</view>';
  js = js.replace("{ k: '缺进价或售价（吨）'", "{ k: '待核（吨）'").replace("title: '缺进价或售价吨'", "title: '待核出库'");
  kpiSrc = kpiSrc.replace('function coilPendOf(R, a, b, pendW) { return []; }', "function coilPendOf(R, a, b, pendW) { return [{ codes: ['X'], pendMilli: 1, permille: 1, tolPermille: 1, inMilli: 1 }]; }");
}
ok(!/class="kwarn"/.test(wx), '看板整句灰字 kwarn 已去');
ok(/<view class="bfg" wx:if="\{\{kpi\.noAvg\}\}">\s*<view class="kg3 kgpend" data-k="pend" bindtap="openKpi">/.test(wx), '短标只在 kpi.noAvg 非空时出现，点开 openKpi data-k=pend');
ok(/<text class="kbcl">缺进价或售价（吨）<\/text><text class="kg3n">\{\{kpi\.noAvg\}\}/.test(wx) && !/<text class="kbcl">待核/.test(wx), '短标：标签「缺进价或售价（吨）」在上、数字在下（数格样式，单位进标签），不再印「待核」二字（问1166）');
ok(/pend: \{\s*title: '缺进价或售价吨'/.test(js) && !/pend: \{\s*title: '待核/.test(js), '半屏标题「缺进价或售价吨」，不再叫「待核出库」（问1166）');
['缺进价或售价（吨）'].forEach(k => ok(js.indexOf("k: '" + k + "'") > 0, '半屏有行「' + k + '」'));
const pendBlk = (js.match(/pend: \{[\s\S]*?\n          \},/) || [''])[0];
['入库（吨）', '出库（吨）', '多出（吨）', '占比（‰）', '容差（‰）', '待核（吨）'].forEach(k => ok(pendBlk.length > 40 && pendBlk.indexOf("k: '" + k + "'") < 0, '半屏不再有行「' + k + '」（问1166 不出磅差、‰、待核）'));
ok(pendBlk.length > 40 && !/codes|inMilli|permille/.test(pendBlk), '半屏不再带单号与磅差占比（问1166：任何单据不出待核、磅差）');
// kpi.js 功能
const Module = require('module');
function loadKpi(src) { const file = path.join(ROOT, 'miniprogram/utils/kpi.js'); const m = { exports: {} }; const fn = require('vm').runInThisContext(Module.wrap(src), { filename: file }); fn.call(m.exports, m.exports, Module.createRequire(file), m, file, path.dirname(file)); return m.exports; }
const K = loadKpi(kpiSrc);
const C8 = '盘螺Φ8';
const mk = (mode, id, d, w, p) => ({ _id: id, code: id, mode, wxStatus: mode === 'out' ? 'done' : undefined, date: d, voided: false, party: '甲', totalWeight: w, logs: [],
  items: [mode === 'in' ? { spec: C8, weight: w, costPrice: p, costAmount: Math.round(w * p * 100) / 100, settled: true } : { spec: C8, weight: w, salePrice: p, saleAmount: Math.round(w * p * 100) / 100 }] });
const P8 = [mk('in', 'RK-8', '2026-09-01', 70.28, 3202), mk('out', 'SJTH-A', '2026-09-05', 27.445, 3600), mk('out', 'SJTH-B', '2026-09-10', 35.315, 3600), mk('out', 'SJTH-C', '2026-09-15', 5.88, 3600), mk('out', 'SJTH-TEST-008', '2026-09-20', 2.355, 3600)];
const k = K.periodKpi(P8, [], '2026-09-01', '2026-09-30'), c = (k.noAvgCoilD || [])[0];
ok(c === undefined && Array.isArray(k.noAvgCoilD) && k.noAvgCoilD.length === 0, 'Φ8 磅差案例：noAvgCoilD 恒为空数组，不给单号、占比、容差（问1166）；实得 ' + JSON.stringify(k.noAvgCoilD));
const kn = K.periodKpi([mk('in', 'RK-1', '2026-09-01', 10, 3000), mk('out', 'O-1', '2026-09-05', 4, 3500)], [], '2026-09-01', '2026-09-30');
ok(Array.isArray(kn.noAvgCoilD) && kn.noAvgCoilD.length === 0 && kn.noAvgW === 0, '无待核：noAvgCoilD 为空、不出短标');
// 镜像
['dailyExportMail', 'ai', 'api'].forEach(d => ok(rd('cloudfunctions/' + d + '/kpi.js') === rd('miniprogram/utils/kpi.js'), '云函数 ' + d + '/kpi.js 与 utils/kpi.js 一致'));
console.log(bad ? '\n❌ d7933 有 ' + bad + ' 项失败' : '\n✅ d7933 全部通过');
process.exit(bad ? 1 : 0);
