// -*- coding: utf-8 -*-
// d3492 · 问088 L103：密集表先裁到单据范围、超长分块读、坐标折回原图并去重；开关默认关、只对 mill。
// 纯函数用合成文字格测；接线用源码静态断言；每条各有撤修反证。本文件只写不跑。
const path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
const L = require('./lib_d313x');
L.mutate({
  nopad: ['cloudfunctions/ai/imgfit.js', 'Math.max(0, Math.floor(l - px))', 'Math.max(0, Math.floor(l))'],
  nogap: ['cloudfunctions/ai/imgfit.js', 'if (y >= bands[i][0]) y = bands[i][0] - 1;', ''],
  nodedup: ['cloudfunctions/ai/imgfit.js', 'if (!dup) out.push(c);', 'out.push(c);'],
  noscale: ['cloudfunctions/ai/imgfit.js', 'm > (maxSide || MAX_SIDE) ?', 'false ?'],
  nofall: ['cloudfunctions/ai/imgfit.js', "via: 'whole', err:", "via: 'whole', err0:"],
  gateoff: ['cloudfunctions/ai/index.js', "e.tileRead === true && kind === 'mill'", "kind === 'mill'"],
  allkind: ['cloudfunctions/ai/index.js', "e.tileRead === true && kind === 'mill'", 'e.tileRead === true']
});
const F = require('../cloudfunctions/ai/imgfit.js');
const src = L.src('cloudfunctions/ai/index.js');

// ---------- 裁剪范围 ----------
const b1 = F.contentBox([{ x: 200, y: 300, w: 400, h: 20 }, { x: 300, y: 900, w: 500, h: 30 }], 1000, 1200);
L.ok(b1 && b1.x === 170 && b1.y === 252 && b1.w === 660 && b1.h === 726, '1 范围＝文字外接框外扩 3% 宽、4% 高');
L.ok(F.contentBox([], 1000, 1000) === null && F.contentBox([{ x: 0, y: 0, w: 0, h: 5 }], 1000, 1000) === null, '2 没有文字格不给范围');
const b2 = F.contentBox([{ x: 5, y: 5, w: 990, h: 990 }], 1000, 1000);
L.ok(b2.x === 0 && b2.y === 0 && b2.w === 1000 && b2.h === 1000, '3 外扩不越出图边');

// ---------- 缩放 ----------
L.ok(F.scaleOf(6000, 3000) === 0.5 && F.scaleOf(2000, 1000) === 1, '4 长边超限才缩，只缩不放');

// ---------- 分块 ----------
const rows = []; for (let i = 0; i < 80; i++) rows.push({ x: 50, y: 20 + i * 50, w: 300, h: 30, text: 'r' + i });
const plan = F.tilePlan(0, 4100, rows, 1800, 120);
L.ok(plan.length >= 3 && plan[0].y0 === 0 && plan[plan.length - 1].y1 === 4100, '5 长表分成多块，首尾覆盖整个范围');
L.ok(plan.every((p, i) => i === 0 || p.y0 < plan[i - 1].y1), '6 相邻块有重叠');
L.ok(plan.slice(0, -1).every(p => { const cut = p.y1 - 120; return !rows.some(c => c.y < cut && c.y + c.h > cut); }), '7 切线落在行间空隙，不切断任何一行');
// 7b 块高线正好落在某一行中间（第 35 行占 1770～1800，块高 1790）：必须挪到该行上沿之上，不能在行中间下刀（7 的块高 1800 恰在行底，压不住「挪线」这一句）
const plan2 = F.tilePlan(0, 4100, rows, 1790, 120);
L.ok(plan2.length >= 3 && plan2.slice(0, -1).every(p => { const cut = p.y1 - 120; return !rows.some(c => c.y < cut && c.y + c.h > cut); }) && plan2[0].y1 - 120 === 1769, '7b 块高线落在行中间：切线挪到该行上沿之上（1769），不切断任何一行');
L.ok(F.tilePlan(0, 1500, rows, 1800, 120).length === 1, '8 不高于块高就一块');

// ---------- 合并去重 ----------
const m = F.mergeCells([{ x: 10, y: 100, w: 50, h: 20, text: '3800' }, { x: 12, y: 103, w: 50, h: 20, text: '3800' }, { x: 10, y: 400, w: 50, h: 20, text: '3800' }]);
L.ok(m.length === 2, '9 重叠区同字同位置只留一个；位置不同的同字不误删');

// ---------- 主流程（合成：jimp 读不了假图时退回整图） ----------
(async () => {
  const cells = [{ x: 1, y: 1, w: 5, h: 5, text: 'a' }]; let n = 0;
  const r = await F.read(Buffer.from('not an image'), async () => { n++; return cells; });
  L.ok(r.via === 'whole' && r.cells === cells && n === 1 && r.err, '10 图解不开：退回第一遍整图结果，只调一次识别，带错误说明');
  // ---------- 接线 ----------
  L.ok(/e\.tileRead === true && kind === 'mill'/.test(src) && /imgfit\.js/.test(src), '11 开关默认关：只有传 tileRead:true 且是 mill 才走分块读');
  L.done(__filename, { nopad: 1, nogap: 1, nodedup: 1, noscale: 1, nofall: 1, gateoff: 1, allkind: 1 });
})();
