// d2034 · J08b 问 AI 数格：金额字符数 ≥9 时整行缩字（.gv.s，30rpx、不换行），短数不缩，格间不挤贴
// REVERT=shape（不打 s 标记）／REVERT=wxss（不加 .gv.s 规则）／REVERT=row（只缩长的那格，不整行）：必须红
'use strict';
const fs = require('fs'), path = require('path');
const { pageHtml } = require('./e5b_expand');
const MP = path.join(__dirname, '..', 'miniprogram'), REV = process.env.REVERT;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
let js = fs.readFileSync(path.join(MP, 'pages/aiask/index.js'), 'utf8'), wxss = fs.readFileSync(path.join(MP, 'pages/aiask/index.wxss'), 'utf8');
if (REV === 'shape') js = js.replace('const longRow = cells.some(g => String(g.v).length >= 9);', 'const longRow = false;');
if (REV === 'row') js = js.replace("cells.forEach((g, i) => { cells[i] = Object.assign({}, g, { s: true }); });", "cells.forEach((g, i) => { if (String(g.v).length >= 9) cells[i] = Object.assign({}, g, { s: true }); });");
if (REV === 'wxss') wxss = wxss.replace(/\.gv\.s, [^\n]*\n/, '');
// 取 shape（页里是模块内函数，抠出来跑）
const m = js.match(/function shape\(d\) \{[\s\S]*?\n\}\n/), mf = js.match(/function fmtCell\(label, v\) \{[\s\S]*?\n\}\n/), sh = new Function('mkWk', 'shapeSell', 'shapePc', 'aiText', mf[0] + m[0] + '; return shape;')(() => null, () => null, () => null, require(path.join(MP, 'pages/aiask/aiText.js')));
const mk = (vs) => sh({ table: vs.map((v, i) => ({ 项目: '项' + i, 金额: v })) }).grid;
(async () => {
  console.log('\n【d2034】J08b 数格长数缩字');
  const lg = mk(['¥1,234,567', '¥890', '¥12,000']), shrt = mk(['¥1,234', '¥890', '¥12,000']), edge = mk(['¥1,234.5', '¥8']);   // 「¥1,234.5」＝8 字、「¥12,345.6」＝9 字
  ok(lg.every(g => g.s === true), '1 一格 ≥9 字：整行三格都带 s');
  ok(shrt.every(g => !g.s), '2 都不到 9 字：不缩');
  ok(edge.every(g => !g.s) && mk(['¥12,345.6', '¥8']).every(g => g.s), '3 边界：8 字不缩、9 字缩');
  const base = { lite: false, role: 'sales', msgs: [{ id: 'm1', who: 'ai', kind: 'answer', text: '好', blocks: [], done: true, grid: lg, rows: [], origin: '', typing: false }] };
  const dat = JSON.parse(fs.readFileSync(path.join(__dirname, 'render_out/ai_t/_data/p23n_aiask_chat.json'), 'utf8')).data;
  const html = pageHtml('pages/aiask/index', Object.assign({}, dat, base, { msgs: [Object.assign({}, dat.msgs.filter(x => x.who === 'ai')[0] || {}, base.msgs[0])] }));
  const html2 = pageHtml('pages/aiask/index', Object.assign({}, dat, { msgs: [Object.assign({}, dat.msgs.filter(x => x.who === 'ai')[0] || {}, base.msgs[0], { grid: shrt })] }));
  ok((html.match(/class="gv s"/g) || []).length === 3, '4 渲染：长数行三格都是 .gv.s（' + (html.match(/class="gv s"/g) || []).length + '）');
  ok(!/class="gv s"/.test(html2) && /class="gv"/.test(html2), '5 渲染：短数行不带 s');
  const rule = (wxss.match(/\.gv\.s, [^{]*\{[^}]*\}/) || [''])[0];
  ok(/font-size:32rpx/.test(rule) && /white-space:nowrap/.test(rule) && /\.page\.v8 \.grid \.gc > \.gv\.s/.test(rule), '6 样式：.gv.s ＝32rpx＋nowrap，且压得过 v8 数格 44rpx 的写法');
  ok(/\.gc \.gv\.s\{[^}]*padding-left:8rpx[^}]*padding-right:8rpx/.test(wxss), '7 样式：缩字格左右各留 8rpx，不挤贴');
  const w = fs.readFileSync(path.join(MP, 'pages/aiask/index.wxml'), 'utf8');
  // 2026-10-17 审核：N08（9b1ed280）数格加 am 类；N10-N14（8ec907b4）回答页排版多出第三处数格（答案下数格），三处都要认 s
  ok((w.match(/class="gv \{\{g\.s \? 's' : ''\}\}[^"]*"/g) || []).length === 3, '8 wxml：三处数格（对话卡、答案下、全屏面板）都认 s');
  console.log(bad ? 'd2034 ❌ ' + bad + ' 项不过' : 'd2034 ✅ 全过'); process.exit(bad ? 1 : 0);
})();
