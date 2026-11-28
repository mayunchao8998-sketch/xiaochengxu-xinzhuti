// 问1081-02 探针：价差 103（＝93 运费＋10 让价）字面量定义。
// 判据：①所有「价差」定义换算成分后必须相等＝10300；②所有「运费」定义必须＝9300；③10300 ＝ 9300 ＋ 1000；
//       ④定义总数不得超过已登记的 10 处（第 11 处出现即红，须先并为单一来源再改本数）。
'use strict';
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..');
function walk(d, out) {
  fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    if (e.name === 'node_modules' || e.name === 'runtime' || e.name.startsWith('.')) return;
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p, out); else if (/\.js$/.test(e.name)) out.push(p);
  });
}
const files = []; ['cloudfunctions/api', 'miniprogram/pages', 'miniprogram/utils'].forEach(d => walk(path.join(R, d), files));
const spread = [], freight = [];
files.forEach(f => fs.readFileSync(f, 'utf8').split('\n').forEach((s, i) => {
  if (/^\s*(\/\/|\*)/.test(s)) return;
  const at = path.relative(R, f) + ':' + (i + 1);
  let m;
  if ((m = s.match(/\bspread:\s*'(\d+(?:\.\d+)?)'/)) || (m = s.match(/\bSTD_SPREAD\s*=\s*(\d+(?:\.\d+)?)\b/)) || (m = s.match(/\binitRows\((\d+)\)/)) || (m = s.match(/\|\|\s*(103)\b/)) || (m = s.match(/\blet spread\s*=\s*(\d+(?:\.\d+)?)\b/))) spread.push([at, Math.round(Number(m[1]) * 100)]);
  if ((m = s.match(/\b[A-Z0-9_]*FREIGHT[A-Z_]*_FEN\s*=\s*(\d+)\b/))) freight.push([at, Number(m[1])]);
  // 问1081-45-26：单一来源常量（price.js 一处）——运费元、让价元换算成分后并入判据；价差＝运费＋让价
  { const fy = s.match(/\bFREIGHT_YUAN\s*=\s*(\d+)\b/), gy = s.match(/\bGIVE_YUAN\s*=\s*(\d+)\b/);
    if (fy) freight.push([at, Number(fy[1]) * 100]);
    if (fy && gy) spread.push([at, (Number(fy[1]) + Number(gy[1])) * 100]); }
}));
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('不过 ' + m); } else console.log('通过 ' + m); };
ok(spread.length >= 1 && spread.every(x => x[1] === 10300), '价差定义全等于 10300 分（' + spread.map(x => x[0] + '=' + x[1]).join(' ') + '）');
ok(freight.length >= 1 && freight.every(x => x[1] === 9300), '运费定义全等于 9300 分（' + freight.map(x => x[0] + '=' + x[1]).join(' ') + '）');
ok(10300 === 9300 + 1000, '价差 ＝ 运费 93 ＋ 让价 10');
ok(spread.length + freight.length <= 10, '定义总数 ' + (spread.length + freight.length) + ' ≤ 已登记 10 处（第 11 处即红）');
console.log(bad ? '共不过 ' + bad : '通过 全部');
process.exit(bad ? 1 : 0);
