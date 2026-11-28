// -*- coding: utf-8 -*-
// d6500 · 问819 毛利「怎么算的」半屏按规格成组（预览 /Volumes/尿袋/渲染/问819/）＋ monthtrial/diff「差异最大」同款
// 判据：组间无横线；批次逐条下发（bs）；拆分前后各批合计不变；滚动区底留白 32rpx；diff 组距 48 且无分隔线。
// 反证：把横线加回、批次并回一条、批次出吨数写成整组、底留白撤掉、diff 组距改 32／分隔线加回，对应断言变红。
const L = require('./lib_d313x');
L.mutate({
  line: ['miniprogram/pages/report/index.wxss', '.g9p{margin-top:48rpx;}', '.g9p{margin-top:48rpx;border-top:1rpx solid var(--sand-a4);}'],
  gap: ['miniprogram/pages/report/index.wxss', '.g9p{margin-top:48rpx;}', '.g9p{margin-top:32rpx;}'],
  one: ['miniprogram/pages/report/fifohow.js', 'const bs = ins.map(', 'const bs = ins.slice(0, 1).map('],
  sum: ['miniprogram/pages/report/fifohow.js', "cells: [{ k: '出（吨）', v: tons(y.milli) }", "cells: [{ k: '出（吨）', v: tons(x.milli) }"],
  pad: ['miniprogram/pages/report/index.wxss', '.fq{padding-bottom:32rpx;}', '.fq{padding-bottom:0;}'],
  dgap: ['miniprogram/pages/monthtrial/diff.wxss', '.fx-t{margin-top:48rpx;}', '.fx-t{margin-top:32rpx;}'],
  dline: ['miniprogram/pages/monthtrial/diff.wxss', '.fx-t{margin-top:48rpx;}', '.fx-t{margin-top:48rpx;border-top:1rpx solid var(--line);}']
});
// 撤修补丁必须真能改动文本：锚点在现文件里只出现一次、替换前后不同（问1081-38：锚点失配即反证空转）
['miniprogram/pages/report/index.wxss', 'miniprogram/pages/monthtrial/diff.wxss'].forEach(f => {
  const txt = require('fs').readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  [['.g9p{margin-top:48rpx;}', '.g9p{margin-top:32rpx;}'], ['.fq{padding-bottom:32rpx;}', '.fq{padding-bottom:0;}'], ['.fx-t{margin-top:48rpx;}', '.fx-t{margin-top:32rpx;}']].forEach(([o, n]) => {
    if (txt.indexOf(o) >= 0) { if (txt.split(o).length !== 2 || txt.split(o).join(n) === txt) { console.log('撤修锚点不唯一或替换无效 ' + f + ' ' + o); process.exit(3); } }
  });
});
const FH = require('../miniprogram/pages/report/fifohow.js');
const css = L.src('miniprogram/pages/report/index.wxss'), wx = L.src('miniprogram/pages/report/index.wxml');
const dcss = L.src('miniprogram/pages/monthtrial/diff.wxss');
const rule = (t, sel) => { const m = t.match(new RegExp('(?:^|\\n)' + sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*\\{([^}]*)\\}')); return m ? m[1] : null; };
// 数据：一组三批（先出用尽、再出用尽、再出未尽）、一组单批
const D = [
  { inRef: 'RK-A', inDate: '2026-09-01', outRef: 'CK-1', outLine: 0, outDate: '2026-10-12', quantityMilli: 4936, saleFen: 1000000, cogsFen: 900000 },
  { inRef: 'RK-B', inDate: '2026-09-10', outRef: 'CK-1', outLine: 0, outDate: '2026-10-12', quantityMilli: 3000, saleFen: 600000, cogsFen: 560000 },
  { inRef: 'RK-C', inDate: '2026-09-20', outRef: 'CK-1', outLine: 0, outDate: '2026-10-12', quantityMilli: 4404, saleFen: 900000, cogsFen: 800000 },
  { inRef: 'RK-D', inDate: '2026-10-01', outRef: 'CK-2', outLine: 0, outDate: '2026-10-01', quantityMilli: 5905, saleFen: 2000000, cogsFen: 1900000 }];
const I = { fifoLayers: { rows: [{ batch: 'RK-C', date: '2026-09-20', leftMilli: 27148, leftFen: 1 }, { batch: 'RK-D', date: '2026-10-01', leftMilli: 23560, leftFen: 1 }], rest: null } };
const gr = FH.gross([{ specKey: 's', details: D }], I, k => '规格');
const g3 = gr.lines[0], g1 = gr.lines[1];
const t2n = v => Math.round(parseFloat(v.replace(/,/g, '')) * 1000);
// 1 组间无横线
const gsel = ['.g9p', '.g9b', '.g9h', '.g9p .lyh', '.g9p > .nmg', '.g9i .nmg'];
L.ok(gsel.every(s => rule(css, s) !== null) && gsel.every(s => !/border(?!-radius)/.test(rule(css, s))), '1 毛利半屏成组各规则存在，组与组、组与批次块之间不画横线（无 border）');
L.ok(!/class="fqhr"|class="ly"/.test(wx.split('<block wx:else>')[1].split('slot="foot"')[0]), '2 毛利分支 wxml 不再用 .ly 横线块和 .fqhr');
L.ok(/margin-top:48rpx/.test(rule(css, '.g9p')) && /margin-top:16rpx/.test(rule(css, '.g9p:first-child')), '3 规格组距 48rpx（块距 16 的 3 倍）');
// 2 批次逐条下发
L.ok(gr.lines.length === 2 && g3.bs.length === 3 && g1.bs.length === 1 && g3.bs.every(b => b.cells.length === 2 && b.cells[0].k === '出（吨）' && b.cells[1].k === '批次余（吨）'), '4 批次逐条下发：三批出三条、单批一条，每条「出（吨）」「批次余（吨）」两格');
L.ok(g3.bs.map(b => b.head).join('｜') === '先出 RK-A　用尽｜再出 RK-B　用尽｜再出 RK-C' && g1.bs[0].head === '出自 RK-D', '5 先出…用尽 再出… 拆成各自一条，不再折行；单批写「出自」');
L.ok(g3.cells.map(c => c.k).join() === '售价（元/吨）,成本（万元）,毛利（万元）' && g3.head === '规格　出库 12.340 吨' && g3.cells[2].c === 'vc', '6 规格头下接售价、成本、毛利三格，数值口径不变');
// 3 数值守恒
L.ok(g3.bs.reduce((n, b) => n + t2n(b.cells[0].v), 0) === 12340 && t2n(g3.head.match(/([\d.]+) 吨/)[1]) === 12340 && g1.bs.reduce((n, b) => n + t2n(b.cells[0].v), 0) === 5905, '7 拆分前后各批合计不变：4.936+3.000+4.404＝12.340，规格头出库吨数同数');
L.ok(g3.bs.map(b => b.cells[1].v).join() === '0.000,0.000,27.148' && g1.bs[0].cells[1].v === '23.560', '8 批次余口径不变：用尽 0.000、在库批取层上剩余');
L.ok(g3.cells.map(c => c.v).join() === '2,025.93,2.260,0.240', '9 规格头数格数值同口径（售价 250 万分÷12.340 吨、成本 226 万分）');
// 批次块
const b9 = rule(css, '.g9b'), i9 = rule(css, '.g9i .nmc');
L.ok(/background:rgba\(255,255,255,\.5\)/.test(b9) && !/92,170,172|gradient|border(?!-radius)|box-shadow/.test(b9), '10 批次块中性白玻璃：不染色、无线、不加阴影，不套卡边');
L.ok(/flex:0 0 33\.333%/.test(i9) && /padding-left:0/.test(i9) && /font-size:var\(--fs-1\)/.test(rule(css, '.g9h')) && /color:var\(--gray\)/.test(rule(css, '.g9h')), '11 批次格宽 1/3 与规格三格列线对齐；批次号灰色小字 fs-1');
L.ok(/font-size:var\(--fs-3\)/.test(rule(css, '.g9p .lyh')) && /font-weight:600/.test(rule(css, '.g9p .lyh')), '12 规格头 fs-3 加粗');
// 4 底留白
L.ok(/padding-bottom:32rpx/.test(rule(css, '.fq')), '13 滚动区底部留白 32rpx，最后一个批次块能完整滚到操作钮上面');
L.ok(/class="g9p" wx:for="\{\{fq\.lines\}\}"/.test(wx) && /wx:for="\{\{item\.bs\}\}"/.test(wx), '14 wxml 按规格成组、逐条渲染 bs');
const sp = ['.g9p', '.g9p:first-child', '.g9b', '.g9i + .g9i', '.g9i .nmg', '.g9p > .nmg'].map(s => rule(css, s)).join(' ').match(/(\d+)rpx/g);
L.ok(sp && sp.length >= 8 && sp.every(x => parseInt(x, 10) % 8 === 0), '15 新增间距 rpx 全取 8 的倍数：' + (sp || []).length + ' 处');
// monthtrial/diff
const ft = rule(dcss, '.fx-t');
L.ok(ft !== null && /margin-top:48rpx/.test(ft) && !/border/.test(ft) && !/padding/.test(ft) && /margin-top:16rpx/.test(rule(dcss, '.fx-t .nmg')), '16 monthtrial/diff「差异最大」每规格一组：组距 48rpx、无分隔线（无 border）、头与数格距 16');
L.ok(/class="fx-t" wx:for="\{\{fx\.top\}\}"/.test(L.src('miniprogram/pages/monthtrial/diff.wxml')), '17 diff 页每个规格一个 .fx-t 组');
L.done(__filename, { line: 1, gap: 1, one: 1, sum: 1, pad: 1, dgap: 1, dline: 1 });
