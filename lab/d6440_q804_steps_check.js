// -*- coding: utf-8 -*-
// d6440 · 问804 流水→出库半屏「这一车的单据」步骤列：done 用细线对勾（非实心点）、done 步骤不写「待XX」、顶行吨数带标签、表头不写「吨（吨）」
const L = require('./lib_d313x');
const { ok } = L;
const FVJ = 'miniprogram/pages/list/flowview.js', WX = 'miniprogram/pages/list/index.wxml', SS = 'miniprogram/pages/list/index.wxss';
// SVG 背景是 base64：反证的锚点／替换文本由当前样式里解出的 SVG 现算
const _ss = require('fs').readFileSync(require('path').join(L.ROOT, 'miniprogram/pages/list/index.wxss'), 'utf8');
const _b64 = sel => { const m = _ss.match(new RegExp(sel.replace(/[.]/g, '\\.') + '\\{[^}]*?url\\("data:image/svg\\+xml;base64,([A-Za-z0-9+/=]+)"\\)')); return m ? m[1] : 'NOANCHOR'; };
const _re = (sel, a, b) => { const o = _b64(sel); return [SS, o, Buffer.from(Buffer.from(o, 'base64').toString('utf8').replace(a, b)).toString('base64')]; };
const MUTS = {
  chkWidth: _re('.tlbead.done', 'stroke-width="2.5"', 'stroke-width="3"'),
  chkColor: _re('.tlbead.done', '#3D3A35', '#1F1E1D'),
  curColor: _re('.tlbead.cur', '#429296', '#1F5A5C'),
  baseDash: _re('.tlbead', 'stroke-dasharray="3 5"', 'stroke-dasharray="6 4"'),
  baseColor: _re('.tlbead', '#B9B3A8', '#80848A'),
  dotSize: [SS, 'width:10rpx;height:10rpx;border-radius:50%;background:var(--cel-9)', 'width:14rpx;height:14rpx;border-radius:50%;background:var(--cel-9)'],
  doneWait: [FVJ, "name: s === 'done' ? doneNames[c] : (", "name: ("],
  buyWait: [FVJ, "name: s2 === 'done' ? '采购已结算' : '待采购结算'", "name: '待采购结算'"],
  topNoLabel: [WX, '<text class="sgk">吨数（吨）</text><text class="sgv">{{sheet.weight}}</text></view>', '{{sheet.weight}}<text class="su">吨</text></view>'],
  dupUnit: [WX, '<text class="stc">吨数<text class="stu">(吨)</text></text>', '<text class="stc">吨数（吨）<text class="stu">(吨)</text></text>']   // 问1184-03：表头改成「标签＋小字单位」两段式，反证改成把单位写成两遍
};
L.mutate(MUTS);
const vm = require('vm');
const m = { exports: {} };
vm.runInNewContext(L.src(FVJ), { module: m, exports: m.exports, Date: Date, Math: Math, Number: Number, String: String, isFinite: isFinite, parseFloat: parseFloat, parseInt: parseInt, JSON: JSON, Array: Array, Object: Object, RegExp: RegExp });
const FV = m.exports;
const W = L.src(WX).replace(/<!--[\s\S]*?-->/g, ''), SSS = L.src(SS);
const now = Date.parse('2026-11-08T10:00:00+08:00');
console.log('\n【d6440】问804 步骤列');
// 出库：当前步是「待销售结算」
const o = { _id: 'x1', code: 'CK-1105-032', mode: 'out', date: '2026-11-05', planCode: 'XQ-1104-017', totalWeight: 32.5 };
const st = { code: 'settle_pending', label: '待销售结算', role: 'sales', roleName: '销售', done: false, enteredAt: '2026-11-07T08:00:00+08:00' };
const tl = FV.timeline(o, st, now);
const dones = tl.filter(r => r.st === 'done');
ok(dones.length === 4 && tl.filter(r => r.st === 'cur').length === 1 && tl[tl.length - 1].st === 'wait', '出库时间线：四步已完成、一步当前、一步未到，得 ' + JSON.stringify(tl.map(r => r.st)));
ok(dones.every(r => r.name.indexOf('待') !== 0), '出库：已完成步骤名都不以「待」开头，得 ' + dones.map(r => r.name).join('／'));
ok(dones.map(r => r.name).join('／') === '需用计划／库管已导出／现场已核实／库管已确认', '出库：完成态措辞与预览一致');
ok(tl.filter(r => r.st === 'cur')[0].name === '待销售结算', '出库：当前步仍用状态名「待销售结算」');
// 全部走完：completed 步也是 done，所有名字无「待」
const stDone = { code: 'completed', label: '已完成', done: true };
const tl2 = FV.timeline(Object.assign({}, o, { saleSettleStatus: 'settled' }), stDone, now);
ok(tl2.every(r => r.st === 'done') && tl2.every(r => r.name.indexOf('待') < 0), '出库走完：全部 done 且没有「待」字，得 ' + tl2.map(r => r.name).join('／'));
// 入库
const ib = { _id: 'i1', code: 'RK-1', mode: 'in', date: '2026-11-05', source: 'ship' };
const tl3 = FV.timeline(ib, { code: 'completed', label: '已完成', done: true }, now);
ok(tl3.length === 3 && tl3.every(r => r.st === 'done') && tl3.every(r => r.name.indexOf('待') < 0), '入库走完：没有「待」字，得 ' + tl3.map(r => r.name).join('／'));
const tl4 = FV.timeline(ib, { code: 'purchase_settle', label: '待采购结算', role: 'purchase', roleName: '物采', done: false }, now);
ok(tl4[1].st === 'cur' && tl4[1].name === '待采购结算', '入库：当前步仍是「待采购结算」');
// 样式：问804 退回——步骤标记照预览（SVG 背景：对勾 #3D3A35 线宽 2.5 圆头；当前环 #429296 描边 3、中心点 10；未到虚线圈 #B9B3A8 直径 30、dasharray 3 5）
const svgOf = sel => { const m = SSS.match(new RegExp(sel.replace(/[.]/g, '\\.') + '\\{[^}]*?url\\("data:image\\/svg\\+xml;base64,([A-Za-z0-9+\\/=]+)"\\)')); return m ? Buffer.from(m[1], 'base64').toString('utf8') : ''; };
const sChk = svgOf('.tlbead.done'), sCur = svgOf('.tlbead.cur'), sBase = svgOf('.tlbead'), sStuck = svgOf('.tlbead.cur.stuck');
ok(/stroke="#3D3A35"/.test(sChk) && /stroke-width="2\.5"/.test(sChk) && /stroke-linecap="round"/.test(sChk) && !/\.tlbead\.done::(before|after)/.test(SSS), '样式：done 对勾暖墨 #3D3A35、线宽 2.5、圆头（SVG），不再是 3rpx 条拼');
{ const pts = (sChk.match(/d="([^"]+)"/) || [])[1] || ''; const n = pts.match(/-?[\d.]+/g) || []; const xs = [], ys = []; for (let k = 0; k + 1 < n.length; k += 2) { xs.push(+n[k]); ys.push(+n[k + 1]); } const w = Math.max.apply(null, xs) - Math.min.apply(null, xs) + 2.5, h = Math.max.apply(null, ys) - Math.min.apply(null, ys) + 2.5;
  ok(Math.abs(w - 24) <= 1 && Math.abs(h - 18) <= 1, '样式：对勾宽×高 ' + w.toFixed(1) + '×' + h.toFixed(1) + ' 与预览 24×18 差 ≤1'); }
ok(/stroke="#429296"/.test(sCur) && /stroke-width="3"/.test(sCur) && /r="14\.5"/.test(sCur) && /\.tlbead\.cur::after\{[^}]*width:10rpx;[^}]*height:10rpx;[^}]*background:var\(--cel-9\)/.test(SSS), '样式：当前步外环 32／描边 3、青瓷 #429296，中心点直径 10');
ok(/stroke="#8F4F43"/.test(sStuck) && /\.tlbead\.cur\.stuck::after\{[^}]*var\(--out\)/.test(SSS), '样式：卡住的当前步环与点用 --out 色');
ok(/stroke="#B9B3A8"/.test(sBase) && /stroke-dasharray="3 5"/.test(sBase) && /r="14"/.test(sBase) && /stroke-width="1\.5"/.test(sBase) && /stroke-linecap="round"/.test(sBase), '样式：未到步虚线圈暖灰 #B9B3A8、直径 30、细短 dasharray 3 5');
ok(!/\.tlbead\.done\{[^}]*background:[^;}]*var\(--in\)/.test(SSS) && /\.tlbead\{[^}]*width:32rpx;[^}]*height:32rpx;[^}]*margin:8rpx 24rpx 0 8rpx/.test(SSS), '样式：不是实心绿点；列位 32／8／24 不变');
// 顶行 / 表头
ok(/class="stons"[^>]*><text class="sgk">吨数（吨）<\/text><text class="sgv">\{\{sheet\.weight\}\}<\/text>/.test(W), '顶行吨数带标签「吨数（吨）」');
ok(!/class="stons">\{\{sheet\.weight\}\}<text class="su">吨<\/text>/.test(W), '顶行没有无标签的裸「0.106 吨」');
ok(W.indexOf('吨（吨）') < 0 || W.indexOf('吨数（吨）') >= 0 && W.replace(/吨数（吨）/g, '').indexOf('吨（吨）') < 0, '流水页没有「吨（吨）」重复写法');
ok(/<text class="stc">吨数<text class="stu">\(吨\)<\/text><\/text><text class="stc">单价<text class="stu">\(元\/吨\)<\/text><\/text>/.test(W) && (W.match(/吨数<text class="stu">/g) || []).length === 1 && W.indexOf('吨数（吨）<text class="stu">') < 0, '规格表头吨列单位只写一次');   // 问1184-03：表头现为「吨数＋小字(吨)」「单价＋小字(元/吨)」，仍只写一次
const PA = require('fs').readFileSync(L.path.join(L.ROOT, 'miniprogram/components/pg-approve/index.wxml'), 'utf8') + require('fs').readFileSync(L.path.join(L.ROOT, 'miniprogram/components/pg-approve/index.wxml'), 'utf8');
ok(PA.indexOf('回池吨（吨）') < 0 && (PA.match(/回池量（吨）/g) || []).length === 2, '审批两处「回池吨（吨）」改为「回池量（吨）」');
L.done(__filename, MUTS);
