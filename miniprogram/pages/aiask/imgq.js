// 问088 L088／L101：拍单据上传前的图像质量门（太糊、太小、歪斜）与裁剪默认框。
// 纯函数部分可在本机演练；读像素走离屏画布，读不出来一律放行（宁可放过，不误拦）。
const MIN_SIDE = 200;      // 像素：宽或高小于它＝太小
const BLUR_MIN = 40;       // 拉普拉斯方差低于它＝太糊（分析图最长边缩到 ANA 像素后）
const TILT_MAX = 10;       // 度：倾斜角绝对值达到它＝歪斜
const ANA = 480;

// 灰度（长度 w*h）→ 拉普拉斯方差
function sharpness(g, w, h) {
  if (!g || w < 3 || h < 3) return 1e9;
  let s = 0, s2 = 0, n = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      const v = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w];
      s += v; s2 += v * v; n++;
    }
  }
  const m = s / n;
  return s2 / n - m * m;
}

// 灰度 → 倾斜角（度，-30..30）：把「偏暗的点」按各角度投影到行，行和方差最大的角度就是文字行的走向
function tiltAngle(g, w, h) {
  if (!g || w < 8 || h < 8) return 0;
  let sum = 0; for (let i = 0; i < g.length; i++) sum += g[i];
  const thr = sum / g.length * 0.85;
  const pts = [];
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) if (g[y * w + x] < thr) pts.push(x, y);
  if (pts.length < 40) return 0;
  const cx = w / 2, cy = h / 2;
  let best = 0, bestV = -1;
  const rows = Math.ceil(Math.sqrt(w * w + h * h)) + 2, off = Math.floor(rows / 2);
  const score = deg => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    const bin = new Array(rows).fill(0);
    for (let i = 0; i < pts.length; i += 2) {
      const yy = (pts[i + 1] - cy) * c - (pts[i] - cx) * s;
      bin[Math.max(0, Math.min(rows - 1, Math.round(yy) + off))]++;
    }
    let m = 0; bin.forEach(v => { m += v; }); m /= rows;
    let v = 0; bin.forEach(b => { v += (b - m) * (b - m); });
    return v;
  };
  for (let d = -30; d <= 30; d += 2) { const v = score(d); if (v > bestV) { bestV = v; best = d; } }
  for (let d = best - 1; d <= best + 1; d += 1) { const v = score(d); if (v > bestV) { bestV = v; best = d; } }
  return best;
}

const thou = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

// 判定：info＝{width,height}；px＝{sharp, tilt}（读不出来传 null）。返回 null＝放行
function gate(info, px) {
  const w = Number(info && info.width) || 0, h = Number(info && info.height) || 0;
  if (!(w > 0 && h > 0)) return null;
  const wc = { k: '宽（像素）', v: thou(w) }, hc = { k: '高（像素）', v: thou(h) };
  const side = Math.min(w, h);
  if (side < MIN_SIDE) return { code: 'small', tag: '太小', tone: 'rd', cells: [wc, hc, { k: '最短边（像素）', v: thou(side) }] };
  if (px && px.sharp < BLUR_MIN) return { code: 'blur', tag: '太糊', tone: 'am', cells: [wc, hc, { k: '清晰度', v: '低' }] };
  if (px && Math.abs(px.tilt) >= TILT_MAX) return { code: 'tilt', tag: '歪斜', tone: 'am', cells: [wc, hc, { k: '倾斜角（度）', v: String(Math.abs(Math.round(px.tilt))) }] };
  return null;
}

// 读像素：成功 {sharp,tilt}，失败 null（放行）
function analyze(fp, info, timeoutMs) {
  return new Promise(resolve => {
    let done = false;
    const fin = v => { if (!done) { done = true; resolve(v); } };
    setTimeout(() => fin(null), timeoutMs || 4000);
    try {
      const w0 = info.width, h0 = info.height, k = Math.min(1, ANA / Math.max(w0, h0));
      const w = Math.max(8, Math.round(w0 * k)), h = Math.max(8, Math.round(h0 * k));
      const cv = wx.createOffscreenCanvas({ type: '2d', width: w, height: h });
      const ctx = cv.getContext('2d');
      const im = cv.createImage();
      im.onload = () => {
        try {
          ctx.drawImage(im, 0, 0, w, h);
          const d = ctx.getImageData(0, 0, w, h).data, g = new Uint8Array(w * h);
          for (let i = 0; i < g.length; i++) g[i] = (d[i * 4] * 77 + d[i * 4 + 1] * 150 + d[i * 4 + 2] * 29) >> 8;
          fin({ sharp: sharpness(g, w, h), tilt: tiltAngle(g, w, h) });
        } catch (e) { fin(null); }
      };
      im.onerror = () => fin(null);
      im.src = fp;
    } catch (e) { fin(null); }
  });
}

// ---- L101：裁剪默认框（比例 0..1）。默认框必须整张单据都在里面，含抬头和编号，不居中放大 ----
const PAD_X = 0.03, PAD_Y = 0.04;
function defaultBox() { return { l: PAD_X, t: PAD_Y, r: 1 - PAD_X, b: 1 - PAD_Y }; }
function isDefaultBox(b) {
  const d = defaultBox();
  return !!b && Math.abs(b.l - d.l) < 1e-6 && Math.abs(b.t - d.t) < 1e-6 && Math.abs(b.r - d.r) < 1e-6 && Math.abs(b.b - d.b) < 1e-6;
}
// 拖角：corner 为 'lt'|'rt'|'lb'|'rb'，nx/ny 为目标位置（比例），框不小于 minFrac
function dragBox(b, corner, nx, ny, minFrac) {
  const m = minFrac > 0 ? minFrac : 0.2, c = v => Math.max(0, Math.min(1, v));
  const o = { l: b.l, t: b.t, r: b.r, b: b.b };
  if (corner.indexOf('l') >= 0) o.l = Math.min(c(nx), o.r - m);
  if (corner.indexOf('r') >= 0) o.r = Math.max(c(nx), o.l + m);
  if (corner.indexOf('t') >= 0) o.t = Math.min(c(ny), o.b - m);
  if (corner.indexOf('b') >= 0) o.b = Math.max(c(ny), o.t + m);
  return o;
}

// 按比例框裁出一张新图（原图宽高 info），失败 reject；框是默认框时调用方不要调用（直接用原图）
function cropTo(fp, info, box) {
  return new Promise((resolve, reject) => {
    try {
      const W = info.width, H = info.height;
      const sx = Math.round(box.l * W), sy = Math.round(box.t * H), sw = Math.max(1, Math.round((box.r - box.l) * W)), sh = Math.max(1, Math.round((box.b - box.t) * H));
      const k = Math.min(1, 4096 / Math.max(sw, sh)), dw = Math.max(1, Math.round(sw * k)), dh = Math.max(1, Math.round(sh * k));
      const cv = wx.createOffscreenCanvas({ type: '2d', width: dw, height: dh });
      const ctx = cv.getContext('2d'), im = cv.createImage();
      im.onload = () => {
        try {
          ctx.drawImage(im, sx, sy, sw, sh, 0, 0, dw, dh);
          wx.canvasToTempFilePath({ canvas: cv, fileType: 'jpg', quality: 0.92, success: r => resolve(r.tempFilePath), fail: reject });
        } catch (e) { reject(e); }
      };
      im.onerror = reject;
      im.src = fp;
    } catch (e) { reject(e); }
  });
}

module.exports = { cropTo, MIN_SIDE, BLUR_MIN, TILT_MAX, sharpness, tiltAngle, gate, analyze, defaultBox, isDefaultBox, dragBox };
