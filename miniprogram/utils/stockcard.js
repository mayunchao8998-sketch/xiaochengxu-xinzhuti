// 一键导出库存图。canvas 画一张能直接发微信的现货清单。
//
// 三条口径，都是用户定的：
//   · **不出现任何价格**（2026-08-31）：导出的、对外的、图片这一类一律不带价，
//     只有结算单/采购单/定价单那种本来就讲钱的单据才带。所以这里连均价都不画。
//   · 色板严格用 app.wxss 那一套暖调，不另起炉灶（--card/--numink/--gray/--line/--warnfg）。
//   · 日期画成撕页日历，跟建龙厂库存页那件是同一个拟物件。
//
// 只画有货的规格；按定尺分组（12 米 / 9 米 / 盘螺），组内按直径从小到大（2026-09-09 第 29 条，原来按吨数），并标件数（第 30 条）。
const C = {
  paper1: '#FFFDFA', paper2: '#FAF7F0', paper3: '#F6F2E9',
  ink: '#1F1E1D', numink: '#2A251C', gray: '#766F65', gray2: '#A8A199',
  line: '#EBE6DD', warnbg1: '#FDF6EA', warnbg2: '#FBF1E3', warnfg: '#96601F',
  in: '#436E4D', calTop1: '#BC6152', calTop2: '#A8503F', calInk: '#FFF4F0'
};
const W = 1500;                       // 750rpx 的两倍图，发微信清楚、不糊
const PAD = 56;

const { tonsPieces } = require('./specs.js');
const { isCoil } = require('./speckey.js');   // 库存图标件数（09-09 第 30 条）

function groupOf(spec) {
  const s = String(spec || '');
  if (s.indexOf('盘螺') >= 0 || s.indexOf('高线') >= 0) return 2;
  if (s.indexOf('×12000') >= 0) return 0;
  return 1;
}
// 规格里的直径：Φ12×9000 → 12；盘螺Φ6 → 6。认不出的排最后。
function diaOf(spec) {
  const m = String(spec || '').match(/(\d+(?:\.\d+)?)/);
  return m ? Number(m[1]) : 0;
}
// 2026-10-16 X14：规格名按可用宽度截断（超长规格原来会压到右边的吨数上）。measure(str) 返回像素宽，画布与演练各传各的
function fitText(measure, text, maxW) {
  let t = String(text || '');
  if (measure(t) <= maxW) return t;
  while (t.length > 1 && measure(t + '…') > maxW) t = t.slice(0, -1);
  return t + '…';
}
// 2026-10-16 X14：抬头按图里实际合并了哪些库来写，不再写死「闻喜承岳库」
function titleOf(houseNames) {
  const names = (houseNames || []).filter(Boolean);
  if (names.length === 1) return names[0] + ' · 现货清单';
  if (names.length > 1) return '现货清单 · ' + names.length + ' 个库合并';
  return '现货清单';
}
function shortSpec(s) {
  return String(s || '').replace('×9000', '×9米').replace('×12000', '×12米').replace('（盘螺）', '');
}

// 排好版再画：先算高度，画布高度不能拍脑袋定（短单子会空掉一大半）
function layout(rows) {
  const gs = [[], [], []];
  rows.filter(r => Number(r.weight) > 0.0005)
      .forEach(r => gs[groupOf(r.spec)].push(r));
  gs.forEach(g => g.sort((a, b) => diaOf(a.spec) - diaOf(b.spec) || Number(b.weight) - Number(a.weight)));
  const blocks = [];
  const NAME = ['12 米定尺', '9 米定尺', '盘螺'];
  gs.forEach((g, i) => { if (g.length) blocks.push({ name: NAME[i], rows: g }); });
  let h = PAD + 196 + 52;                                  // 上边距 + 抬头牌 + 间隔
  blocks.forEach(b => { h += 62 + b.rows.length * 92; });  // 组名 + 行
  h += 40 + 132 + 32 + 90 + PAD;                           // 合计块 + 脚注
  return { blocks, height: Math.round(h) };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawStockCard(ctx, data, H) {
  const { blocks } = data.layout;
  const F = (px, w) => (w || 400) + ' ' + px + 'px -apple-system,"PingFang SC",sans-serif';

  // 页底：app 的暖灰白渐变
  let g = ctx.createLinearGradient(0, 0, W * 0.4, H);
  g.addColorStop(0, '#F2F0EC'); g.addColorStop(0.58, '#EAE7E2'); g.addColorStop(1, '#E3DFD8');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // 纸板
  const bx = PAD, bw = W - PAD * 2, by = PAD, bh = H - PAD * 2;
  ctx.save();
  ctx.shadowColor = 'rgba(70,60,50,.14)'; ctx.shadowBlur = 46; ctx.shadowOffsetY = 22;
  g = ctx.createLinearGradient(0, by, 0, by + bh);
  g.addColorStop(0, C.paper1); g.addColorStop(0.58, C.paper2); g.addColorStop(1, C.paper3);
  ctx.fillStyle = g; roundRect(ctx, bx, by, bw, bh, 72); ctx.fill();
  ctx.restore();
  // 纸纹：极淡的横纹，别抢
  ctx.save(); roundRect(ctx, bx, by, bw, bh, 72); ctx.clip();
  ctx.fillStyle = 'rgba(120,110,96,.016)';
  for (let y = by; y < by + bh; y += 14) ctx.fillRect(bx, y, bw, 6);
  ctx.restore();
  // 四角压痕
  [[bx + 44, by + 44], [bx + bw - 44, by + 44], [bx + 44, by + bh - 44], [bx + bw - 44, by + bh - 44]]
    .forEach(p => {
      ctx.beginPath(); ctx.arc(p[0], p[1], 16, 0, Math.PI * 2);
      ctx.fillStyle = '#EDE7DC'; ctx.fill();
      ctx.strokeStyle = 'rgba(120,110,96,.30)'; ctx.lineWidth = 3; ctx.stroke();
    });

  // 抬头牌：暖琥珀压印
  const hx = bx + 68, hw = bw - 136, hy = by + 62, hh = 148;
  g = ctx.createLinearGradient(0, hy, 0, hy + hh);
  g.addColorStop(0, C.warnbg1); g.addColorStop(1, C.warnbg2);
  ctx.fillStyle = g; roundRect(ctx, hx, hy, hw, hh, 36); ctx.fill();
  ctx.strokeStyle = 'rgba(150,96,31,.16)'; ctx.lineWidth = 2; ctx.stroke();

  // 撕页日历
  const cx = hx + 44, cw = 168, cy = hy + 18, ch = 112;
  ctx.save();
  ctx.shadowColor = 'rgba(70,60,50,.18)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 8;
  ctx.fillStyle = C.paper1; roundRect(ctx, cx, cy, cw, ch, 24); ctx.fill();
  ctx.restore();
  ctx.save(); roundRect(ctx, cx, cy, cw, ch, 24); ctx.clip();
  g = ctx.createLinearGradient(0, cy, 0, cy + 40);
  g.addColorStop(0, C.calTop1); g.addColorStop(1, C.calTop2);
  ctx.fillStyle = g; ctx.fillRect(cx, cy, cw, 40);
  ctx.restore();
  ctx.textAlign = 'center';
  ctx.fillStyle = C.calInk; ctx.font = F(23, 600);
  ctx.fillText(data.calM + ' 月', cx + cw / 2, cy + 28);
  ctx.fillStyle = C.numink; ctx.font = F(58, 700);
  ctx.fillText(data.calD, cx + cw / 2, cy + 100);

  ctx.textAlign = 'left';
  ctx.fillStyle = C.numink; ctx.font = F(34, 600);
  ctx.fillText(data.title, cx + cw + 40, hy + 66);
  ctx.fillStyle = C.warnfg; ctx.font = F(24);
  ctx.fillText(data.org, cx + cw + 40, hy + 108);

  // 明细
  let y = hy + hh + 52;
  const lx = bx + 68, rx = bx + bw - 68;
  blocks.forEach(b => {
    ctx.fillStyle = C.gray2; ctx.font = F(24);
    ctx.fillText(b.name, lx, y + 30); y += 62;
    b.rows.forEach(r => {
      const wtxt = Number(r.weight).toFixed(3);
      // 右侧（件数＋吨数＋单位）先量出占多宽，规格名只能用左边剩下的
      const pcs0 = isCoil(r.spec) ? 0 : tonsPieces(r.spec, Number(r.weight));
      ctx.font = F(34, 600); const nw0 = ctx.measureText(wtxt).width;
      ctx.font = F(23); const uw0 = ctx.measureText('吨').width;
      const pw0 = pcs0 > 0 ? ctx.measureText(pcs0 + ' 件').width + 28 : 0;
      const specMax = (rx - lx) - (uw0 + 12 + nw0 + pw0) - 24;
      ctx.fillStyle = C.ink; ctx.font = F(30);
      ctx.fillText(fitText(t => ctx.measureText(t).width, shortSpec(r.spec), specMax), lx, y + 40);
      ctx.textAlign = 'right';
      ctx.fillStyle = C.gray; ctx.font = F(23);
      ctx.fillText('吨', rx, y + 40);
      ctx.fillStyle = C.numink; ctx.font = F(34, 600);
      ctx.fillText(wtxt, rx - uw0 - 12, y + 42);
      // 件数（第 30 条）：按件重折算，盘螺/高线无捆重不标
      if (pcs0 > 0) {   // 问139：盘螺不设件数（pcs0 已为 0）
        ctx.fillStyle = C.gray; ctx.font = F(23);
        ctx.fillText(pcs0 + ' 件', rx - uw0 - 12 - nw0 - 28, y + 40);
      }
      ctx.textAlign = 'left';
      ctx.strokeStyle = C.line; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(lx, y + 74); ctx.lineTo(rx, y + 74); ctx.stroke();
      y += 92;
    });
  });

  // 合计
  y += 40;
  const tx = bx + 68, tw = bw - 136, th = 132;
  g = ctx.createLinearGradient(0, y, 0, y + th);
  g.addColorStop(0, 'rgba(255,255,255,.72)'); g.addColorStop(1, 'rgba(250,246,238,.5)');
  ctx.fillStyle = g; roundRect(ctx, tx, y, tw, th, 44); ctx.fill();
  ctx.strokeStyle = 'rgba(120,110,96,.12)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(tx + 44, y + th / 2 - 2, 10, 0, Math.PI * 2);
  ctx.fillStyle = C.in; ctx.fill();
  ctx.fillStyle = C.gray; ctx.font = F(25);
  ctx.fillText('现货合计 · ' + data.nSpec + ' 个规格', tx + 70, y + th / 2 + 8);
  ctx.textAlign = 'right';
  ctx.fillStyle = C.gray; ctx.font = F(24);
  ctx.fillText('吨', tx + tw - 40, y + th / 2 + 8);
  const uw2 = ctx.measureText('吨').width;
  ctx.fillStyle = C.numink; ctx.font = F(52, 600);
  ctx.fillText(data.totalText, tx + tw - 40 - uw2 - 14, y + th / 2 + 16);

  // 脚注
  ctx.textAlign = 'center';
  ctx.fillStyle = C.gray2; ctx.font = F(23);
  ctx.fillText('以上为即时库存，实际以发货当日为准', W / 2, y + th + 62);
  ctx.fillText('提货、报价请联系业务经理', W / 2, y + th + 102);
  ctx.textAlign = 'left';
}

// 页面级导出动作：看板「规格结存」和库存页两个入口共用这一份。
// 两处显示的是同一批数字，导出当然该是同一张图；各写一份，迟早一处改了另一处没改。
// rows 由各页自己按本页数据形状归堆好再传进来（[{spec, weight}]，已按规格合并）。
// 问1030/问1045：抬头第二行按「导出时看的那本账」写。账本键 self／集采分公司／物资贸易总部；不传＝自营（显式默认）；自营账但本人是集采／本部的人，写本人单位。不认识的账本写空，不拿山晋顶替。
const BU = require('./bookunits.js'), ORG = { self: BU.SELF_FULL, [BU.CS]: BU.CS, [BU.HQ]: BU.HQ };   // 问1226-01：抬头第二行写单位全称（自营＝我方全称、本部＝物资贸易总部，全称取自 bookunits）   // 问1004-128：键取 bookunits 常量，不手写单位名
function orgOf(b, u) { try { const p = require('./proxy.js').get(); u = u || (p ? p.unit : require('./user.js').peekMe().orgUnit); } catch (e) {} return ORG[b && b !== 'self' ? b : ORG[u] ? u : 'self'] || ''; }
function exportStockImage(page, rows, canvasId, houseNames, book) {
  const { alert } = require('./api.js');
  const good = (rows || []).filter(function (r) { return Number(r.weight) > 0.0005; });
  if (!good.length) { wx.showToast({ title: '现在没有在库现货', icon: 'none' }); return; }

  const lay = layout(good);
  const tot = good.reduce(function (a, r) { return a + Number(r.weight); }, 0);
  const now = new Date(Date.now() + 8 * 3600000);      // 按北京时间取月日
  const data = {
    layout: lay,
    calM: now.getUTCMonth() + 1,
    calD: String(now.getUTCDate()),
    title: houseNames === undefined ? '闻喜承岳库 · 现货清单' : titleOf(houseNames),   // 2026-10-16 X14：库存页传实际合并的库名；看板入口（单库闻喜）不传，沿用原抬头
    org: orgOf(book),
    nSpec: good.length,
    totalText: tot.toFixed(3).replace(/\B(?=(\d{3})+(?!\d))/g, ',')   // 走查 E16：补 g
  };
  wx.showLoading({ title: '生成中', mask: true });
  wx.createSelectorQuery().in(page).select('#' + canvasId).fields({ node: true, size: true }).exec(function (q) {
    const node = q && q[0] && q[0].node;
    if (!node) { wx.hideLoading(); alert('导出失败', '画布没准备好，退出这页再进一次试试'); return; }
    try {
      node.width = W; node.height = lay.height;
      drawStockCard(node.getContext('2d'), data, lay.height);
    } catch (e) { wx.hideLoading(); alert('导出失败', e); return; }
    wx.canvasToTempFilePath({
      canvas: node, fileType: 'jpg', quality: 0.94,
      destWidth: W, destHeight: lay.height,
      success: function (r) {
        wx.hideLoading();
        // 预览而不是直接存相册：长按就能转发给客户，也能存，少一次授权
        wx.previewImage({ urls: [r.tempFilePath], current: r.tempFilePath });
      },
      fail: function (err) { wx.hideLoading(); alert('导出失败', err); }
    });
  });
}

module.exports = { layout, drawStockCard, exportStockImage, orgOf, fitText, titleOf, W };
