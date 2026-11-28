// -*- coding: utf-8 -*-
// 问088 L103：密集表（建龙钢厂库存表 mill）先裁到单据范围，再按识别服务读得清的分辨率送，太长就分块读、读完拼回。
//   裁剪范围＝第一遍整图识别出的文字外接框（外扩一圈），不靠模型；超长边按 MAX_SIDE 缩；高于 TILE_H 的按行间空隙切块，块间重叠 OVERLAP，
//   各块文字坐标折回原图坐标，重叠区同字同位置的格只留一个，再交给 ocr.toLines 按行拼。
//   开关：调用方传 tileRead:true 才走（默认关）；成本＝多 OCR 调用（裁剪一次重读 ＋ 每块一次），不多调模型；任何一步出错都退回整图原样识别。
//   局限：块切在文字行之间，一行的格不会被切断；跨块的合并单元格抬头只在上一块里。真样本未验，MAX_SIDE／TILE_H 是取值假设，上线前要用真图复核。
'use strict';
const MAX_SIDE = 3000;      // 像素：长边超过它先缩
const TILE_H = 1800;        // 像素：裁后高度超过它才分块
const OVERLAP = 120;        // 像素：块间重叠
const PAD_X = 0.03, PAD_Y = 0.04;   // 与拍照裁剪默认框同一比例（miniprogram/pages/aiask/imgq.js）
const SKIP_AREA = 0.85;     // 文字外接框占整图面积达到它＝本来就是整张单据，不裁

// 文字格 → 外接框（原图像素）。cells：[{x,y,w,h}]；没有格返回 null
function contentBox(cells, W, H) {
  const cs = (cells || []).filter(c => c && c.w > 0 && c.h > 0);
  if (!cs.length || !(W > 0 && H > 0)) return null;
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  cs.forEach(c => { l = Math.min(l, c.x); t = Math.min(t, c.y); r = Math.max(r, c.x + c.w); b = Math.max(b, c.y + c.h); });
  const px = Math.round(W * PAD_X), py = Math.round(H * PAD_Y);
  l = Math.max(0, Math.floor(l - px)); t = Math.max(0, Math.floor(t - py));
  r = Math.min(W, Math.ceil(r + px)); b = Math.min(H, Math.ceil(b + py));
  if (r - l < 8 || b - t < 8) return null;
  return { x: l, y: t, w: r - l, h: b - t };
}
// 缩放倍数：长边不超过 maxSide（只缩不放）
function scaleOf(w, h, maxSide) { const m = Math.max(w, h); return m > (maxSide || MAX_SIDE) ? (maxSide || MAX_SIDE) / m : 1; }
// 在 [lo, hi] 里找不压任何文字格的横线（从 hi 往 lo 找）；找不到返回 hi
function gapCut(cells, lo, hi) {
  const bands = (cells || []).filter(c => c.y + c.h > lo && c.y < hi).map(c => [c.y, c.y + c.h]).sort((a, b) => a[0] - b[0]);
  let y = hi;
  for (let i = bands.length - 1; i >= 0; i--) {
    if (y > bands[i][1]) return y;      // y 在这行下面的空隙里
    if (y >= bands[i][0]) y = bands[i][0] - 1;   // 压着这一行：挪到它上沿之上
  }
  return y >= lo ? y : hi;
}
// 竖向分块：[{y0,y1}]（原图像素，含重叠）。H 不超过 tileH 就一块。cells 用来把切线放在行间空隙
function tilePlan(y0, y1, cells, tileH, overlap) {
  tileH = tileH || TILE_H; overlap = overlap === undefined ? OVERLAP : overlap;
  const out = []; let pos = y0;
  while (y1 - pos > tileH) {
    const cut = gapCut(cells, pos + Math.round(tileH * 0.6), pos + tileH);
    out.push({ y0: pos, y1: Math.min(y1, cut + overlap) });
    pos = cut;
  }
  out.push({ y0: pos, y1: y1 });
  return out;
}
// 合并各块文字格：同字、中心点相近（重叠区里两块都读到的）只留一个
function mergeCells(list) {
  const out = [];
  (list || []).forEach(c => {
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2;
    const dup = out.some(o => o.text === c.text && Math.abs(o.x + o.w / 2 - cx) <= Math.max(10, c.w * 0.3) && Math.abs(o.y + o.h / 2 - cy) <= Math.max(8, c.h * 0.6));
    if (!dup) out.push(c);
  });
  return out;
}

let Jimp = null;
function jimp() { if (!Jimp) { const m = require('jimp'); Jimp = m.Jimp || m.default || m; } return Jimp; }

// 主流程：buf 原图，readFn(buf)→Promise<cells>（调用方传 OCR）。返回 { cells, tiles, cropped, scale, via }；via='whole' 表示没动（退回整图结果）
async function read(buf, readFn) {
  const first = await readFn(buf);   // 第一遍整图：定范围；出错交给调用方（和不开开关时一样）
  try {
    const J = jimp();
    const img = await J.read(buf);
    const W = img.bitmap.width, H = img.bitmap.height;
    const box = contentBox(first, W, H);
    if (!box) return { cells: first, tiles: 1, cropped: false, scale: 1, via: 'whole' };
    const area = box.w * box.h / (W * H), k = scaleOf(box.w, box.h, MAX_SIDE);
    const plan = tilePlan(box.y, box.y + box.h, first, TILE_H / k, OVERLAP / k);
    if (area >= SKIP_AREA && k === 1 && plan.length === 1) return { cells: first, tiles: 1, cropped: false, scale: 1, via: 'whole' };
    const parts = [];
    for (let i = 0; i < plan.length; i++) {
      const p = plan[i], tile = img.clone().crop(box.x, p.y0, box.w, Math.max(1, p.y1 - p.y0));
      if (k < 1) tile.resize(Math.max(1, Math.round(box.w * k)), Math.max(1, Math.round((p.y1 - p.y0) * k)));
      const tb = await tile.quality(92).getBufferAsync(J.MIME_JPEG);
      const cs = await readFn(tb);
      cs.forEach(c => parts.push(Object.assign({}, c, { x: c.x / k + box.x, y: c.y / k + p.y0, w: c.w / k, h: c.h / k })));
    }
    if (!parts.length) return { cells: first, tiles: 1, cropped: false, scale: 1, via: 'whole' };
    return { cells: mergeCells(parts), tiles: plan.length, cropped: area < SKIP_AREA, scale: k, via: 'tile' };
  } catch (e) {
    return { cells: first, tiles: 1, cropped: false, scale: 1, via: 'whole', err: String((e && e.message) || e).slice(0, 80) };
  }
}
module.exports = { MAX_SIDE, TILE_H, OVERLAP, SKIP_AREA, contentBox, scaleOf, gapCut, tilePlan, mergeCells, read };
