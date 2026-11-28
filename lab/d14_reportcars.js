// d14 · 经营报告的车数
//
// 验的是**真本里那段代码本身**：从 pages/report/index.js 把 PLATE_RE + carsOf 原文抠出来
// 放进 vm 执行，不是在这里重抄一遍。抄一遍只能证明我今天想得对，
// 证明不了真本里写的是这个 —— 2026-08-28 之前踩过「验的是副本不是真本」的亏。
const fs = require('fs'), path = require('path'), vm = require('vm');

const SRC = path.join(__dirname, '..', 'miniprogram', 'pages', 'report', 'index.js');
const src = fs.readFileSync(SRC, 'utf8');

// 口径已收进 utils/cars.js（2026-08-28）。直接 require 真本模块，
// 不再从页面源码里抠文本——同一个指标只准有一份算法。
const carsOf = require(path.join(__dirname, '..', 'miniprogram', 'utils', 'cars.js')).carsOfOrder;
if (!/call\('qWeeklyReport'/.test(src)) {
  console.log('✗ 新周报未从权威服务取数');
  process.exit(1);
}

const cases = [
  ['001 单头单车',        { truck: '晋M05377D', items: [{}, {}] }, 1],
  ['002 旧版两车挤一格',  { truck: '晋M05377D 晋 M06865D',
                            items: [{ truck: '晋M05377D 晋 M06865D' }, { truck: '晋M05377D 晋 M06865D' }] }, 2],
  ['大表顿号写法',        { truck: '晋M05377D、晋M06865D', items: [] }, 2],
  ['新版逐行落车牌',      { truck: '晋M05377D 等 2 车',
                            items: [{ truck: '晋M05377D' }, { truck: '晋M06865D' }] }, 2],
  ['只写了等 N 车',       { truck: '晋M05377D 等 3 车', items: [{ truck: '晋M05377D' }] }, 3],
  ['车牌没填',            { truck: '', items: [{}, {}] }, 1],
  ['占位「待补」',        { truck: '待补', items: [] }, 1],
  ['新能源 6 位',         { truck: '晋AD12345', items: [] }, 1],
  ['同一车拉两个规格',    { truck: '晋M05377D',
                            items: [{ truck: '晋M05377D' }, { truck: '晋M05377D' }] }, 1],
];

let bad = 0;
cases.forEach(([name, o, exp]) => {
  const got = carsOf(o);
  const ok = got === exp;
  if (!ok) bad++;
  console.log((ok ? '  ✓ ' : '  ✗ ') + name + '　得 ' + got + ' / 期 ' + exp);
});

// 三笔真单加起来：001 一车 + 002 两车 = 3 车次
const real = [cases[0][1], cases[1][1]].reduce((n, o) => n + carsOf(o), 0);
const okSum = real === 3;
if (!okSum) bad++;
console.log((okSum ? '  ✓ ' : '  ✗ ') + '8-26 与 8-27 两单合计　得 ' + real + ' 车 / 期 3 车');

// 老写法不许留在真本里
const legacy = /outCars\+\+|inCars\+\+|dCars\+\+/.test(src);
if (legacy) bad++;
console.log((legacy ? '  ✗ ' : '  ✓ ') + '真本里没有残留的「一单加一车」老写法');

// 变价明细：报出来的「N 次」必须能自证是哪几次
const wx = fs.readFileSync(path.join(__dirname, '..', 'miniprogram',
  'pages', 'report', 'index.wxml'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'miniprogram',
  'pages', 'report', 'index.wxss'), 'utf8');
[
  // 18号定稿撤掉旧指导价变价块，以成本层详情看入库和出库价。
  ['新版保留成本层详情入口', /dtSpec\s*\(/.test(src)],
  // 2026-10-09 用户令删掉「账面成本层…」固定灰字（不写说明性提示语）
  ['批次明细不再挂成本层说明灰字', !/账面成本层，不等于实物批次/.test(wx)],
  ['入库成本与出库售价分别显示', /进价（元\/吨）/.test(src) && /售价（元\/吨）/.test(src)],
  ['旧变价steps不再由前端重复推导', !/steps\.push\(\{\s*d:/.test(src)],
].forEach(([n, ok]) => { if (!ok) bad++; console.log((ok ? '  ✓ ' : '  ✗ ') + n); });

console.log(bad ? `d14 不通过：${bad} 项` : 'd14 通过');
process.exit(bad ? 1 : 0);
