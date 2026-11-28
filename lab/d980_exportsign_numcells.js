// d980 导出成功戳数格（用户 10-03 定全站数格标准；10-05 放开 components/exportsign，待用户定 §八-51 / §八-41）
//   A 组件结构：戳里的数必须是数格（.cells/.cell/.cl/.cv，标签上数字下），模板里不许出现「 · 」点号串，
//     样式同 pages/unitstock 18 批次明细那套（.cells/.cell/.cl/.cv）。
//   B 调用面：planexport/logic.js（pickup-tool 经 require 共用）调 es.play 不许再拼「 · 」串，数走 cells。
//   C 组件逻辑：play(对象) 出 cells；play(字符串) 老用法不变且 cells 为空；只有一个数时不套数格。
//   D 页面面：用到 exportsign 的页面清单固定为 planexport、pickup-tool。
// 用法：node lab/d980_exportsign_numcells.js     反证：D980_MUT=dots 把点号串塞回去，必须变红
const fs = require('fs'), path = require('path');
const M = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D980_MUT || '';
const rd = (p) => fs.readFileSync(path.join(M, p), 'utf8');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } else console.log('✓ ' + m); };

let wxml = rd('pages/pickup-tool/exportsign/index.wxml'), js = rd('pages/pickup-tool/exportsign/index.js'), wxss = rd('pages/pickup-tool/exportsign/index.wxss');
let logic = rd('pages/pickup-tool/logic.js');
if (MUT === 'dots') { wxml += '\n<view class="est">{{a}} · {{b}} 车</view>'; logic += "\nes.play('x · ' + 1 + ' 车 · ' + 2 + ' 吨');"; }

const strip = (s) => s.replace(/<!--[\s\S]*?-->/g, '');
const w = strip(wxml);
ok(!/\}\}\s*[·•]\s*\{\{|[·•]/.test(w), 'A1 组件模板无点号串');
ok(/wx:for="\{\{cells\}\}"/.test(w) && /class="cl"/.test(w) && /class="cv"/.test(w) && /class="cells/.test(w), 'A2 数格结构：cells 循环、标签 .cl 在上、数字 .cv 在下');
ok(w.indexOf('class="cl"') < w.indexOf('class="cv"'), 'A3 标签在数字之上');
ok(/\.cells\s*\{[^}]*display:flex/.test(wxss) && /\.cell\s*\{[^}]*flex:1/.test(wxss) && /border-left:1rpx solid var\(--sand-a4\)/.test(wxss), 'A4 样式同批次明细数格（等宽列、左细线）');
ok(/\.cell\s*\{[^}]*padding:0 24rpx/.test(wxss) && /\.cu\s*\{[^}]*font-size:var\(--fs-1\)/.test(wxss), 'A5b 格内边距 24rpx、单位 24rpx（同 unitstock）');
ok(/\.cu\s*\{[^}]*color:var\(--gray\)[^}]*margin-left:4rpx/.test(wxss) && !/\.cu\s*\{[^}]*font-weight/.test(wxss) && /\.cells\s*\{[^}]*margin-top:16rpx/.test(wxss), 'A5c 单位色 --gray、间距 4rpx（P109 定稿 2px）、无 font-weight；.cells 上边距 16rpx（同 unitstock）');
ok(/\.cl\s*\{[^}]*font-size:var\(--fs-1\)/.test(wxss) && /\.cv\s*\{[^}]*font-size:var\(--fs-3\)[^}]*font-weight:600/.test(wxss), 'A5 标签 24rpx、数字 32rpx 粗');
ok(/wx:if="\{\{cells\.length > 1\}\}"/.test(w), 'A6 两个及以上才套数格');

const call = (logic.match(/es\.play\([^\n]*/g) || []);
ok(call.length >= 1, 'B1 找到 es.play 调用');
ok(call.every((l) => !/[·•]/.test(l) && !/'\s*\+\s*cars/.test(l)), 'B2 调用不拼点号串');
ok(call.some((l) => /cells/.test(l)), 'B3 调用传 cells');

// C 逻辑
const len = (x) => (x && x.length !== undefined ? x.length : -1);
function mk() {
  let def; const sb = { Component: (d) => { def = d; }, wx: { nextTick: () => {} } };
  new Function('Component', 'wx', 'setTimeout', 'clearTimeout', js)(sb.Component, sb.wx, () => 0, () => {});
  const inst = { data: JSON.parse(JSON.stringify(def.data)), setData(o) { Object.assign(this.data, o); }, draw() {}, stop() {} };
  Object.keys(def.methods).forEach((k) => { if (k !== 'draw' && k !== 'stop') inst[k] = def.methods[k].bind(inst); });
  return inst;
}
{
  const a = mk(); a.play({ text: '提货申请单已导出', cells: [{ k: '车数', v: 3, u: '车' }, { k: '吨数', v: '84.359', u: '吨' }] });
  ok(a.data.text === '提货申请单已导出' && len(a.data.cells) === 2 && a.data.cells[1].v === '84.359' && a.data.cells[0].v === '3', 'C1 对象入参：标题与两格');
  const b = mk(); b.play('提货申请单已导出');
  ok(b.data.text === '提货申请单已导出' && len(b.data.cells) === 0, 'C2 字符串老用法：单文案，无数格');
  const c = mk(); c.play({ text: '已导出', cells: [{ k: '车数', v: 3, u: '车' }, { k: '吨数', v: null }, { k: '', v: undefined }] });
  ok(len(c.data.cells) > 0 && c.data.cells.every((x) => x.v !== undefined && x.v !== null && String(x.v) !== 'undefined' && String(x.v) !== 'null'), 'C3 缺值补「—」，无 undefined/null');
  const d = mk(); d.play({ text: '已导出', cells: [{ k: '吨数', v: 5 }] });
  ok(len(d.data.cells) === 1, 'C4 单个数：保持一格，由模板按 >1 才套数格');
}
// D 页面面
const users = [];
(function walk(d) { fs.readdirSync(path.join(M, d)).forEach((n) => { const p = d + '/' + n; const st = fs.statSync(path.join(M, p)); if (st.isDirectory()) walk(p); else if (/\.json$/.test(n) && /pickup-tool\/exportsign\/index/.test(rd(p)) && d.indexOf('pages/pickup-tool/exportsign') < 0) users.push(d); }); })('pages');
ok(users.sort().join() === 'pages/pickup-tool,pages/planexport', 'D1 用到 exportsign 的页面固定为 planexport、pickup-tool：' + users.join());
console.log(bad ? ('FAIL ' + bad) : 'PASS');
process.exit(bad ? 1 : 0);
