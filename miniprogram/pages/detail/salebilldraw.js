// 在 canvas 上把销售结算单画出来，版式跟导出的 Excel 一模一样。
// 数据来自 export 云函数的 salebilldata（跟 Excel 同一个 saleBillHead），
// **不含税单价、不含税金额、税额这三个数不在这里算**——只算一处，两个出口不许各算各的。
//
// 画布 2400×1700，约等于 A4 横向 3 倍图；发微信、打印都不糊。
const COLS = [
  { k: 'no',        t: '序号',        w: 5,  a: 'c' },
  { k: 'product',   t: '产品名称',    w: 14, a: 'c' },
  { k: 'spec',      t: '规格材质',    w: 15, a: 'c' },
  { k: 'brand',     t: '品牌',        w: 7,  a: 'c' },
  { k: 'unit',      t: '单位',        w: 5,  a: 'c' },
  { k: 'weight',    t: '数量',        w: 9,  a: 'r', d: 3 },
  { k: 'base',      t: '基准价\n+浮动价', w: 12, a: 'r', d: 2 },
  { k: 'fee',       t: '服务费',      w: 9,  a: 'r', d: 2 },
  { k: 'freight',   t: '运费',        w: 9,  a: 'r', d: 2 },
  { k: 'up',        t: '上浮金额',    w: 10, a: 'r', d: 2 },
  { k: 'priceTax',  t: '含税',        w: 10, a: 'r', d: 2, g: '结算单价（元）' },
  { k: 'priceNo',   t: '不含税',      w: 11, a: 'r', d: 2, g: '结算单价（元）' },
  { k: 'amtTax',    t: '含税',        w: 12, a: 'r', d: 2, g: '金额（元）' },
  { k: 'amtNo',     t: '不含税',      w: 12, a: 'r', d: 2, g: '金额（元）' },
  { k: 'taxRate',   t: '税率',        w: 6,  a: 'c' },
  { k: 'tax',       t: '税额',        w: 11, a: 'r', d: 2 },
  { k: 'shipDate',  t: '发货日',      w: 11, a: 'c' },
  { k: 'arriveDate',t: '到货日',      w: 11, a: 'c' },
  { k: 'dueDate',   t: '到期日',      w: 11, a: 'c' },
  { k: 'wType',     t: '计量方式',    w: 8,  a: 'c' },
  { k: 'note',      t: '备注',        w: 16, a: 'c' },
  { k: 'code',      t: '提货单号',    w: 17, a: 'c' },
  { k: 'truck',     t: '车号',        w: 11, a: 'c' }
];
const INK = '#1F1E1D', LINE = '#4A4438', SOFT = '#9A948A', PAPER = '#FEFDFA';

function fmt(v, d) {
  if (v === undefined || v === null || v === '') return '';
  if (d === undefined) return String(v);
  if (isNaN(Number(v))) return String(v);   // 走查 E14：「待定」这类非数字原样输出，不显示成 0.00
  const n = Number(v);
  const s = n.toFixed(d);
  const p = s.split('.');
  return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (p[1] ? '.' + p[1] : '');
}
// 一行字塞不下就缩字号，绝不让它压到隔壁格
function fitText(ctx, text, x, y, maxW, align, size) {
  let sz = size;
  ctx.font = sz + 'px sans-serif';
  // 走查 E5：最小字号从 12 提到 16——12px 在 A4 上缩完基本看不清；
  // 实在塞不下宁可让它压到格边，也不要缩成蚂蚁字
  while (ctx.measureText(text).width > maxW && sz > 16) {
    sz -= 1; ctx.font = sz + 'px sans-serif';
  }
  ctx.textAlign = align === 'r' ? 'right' : (align === 'c' ? 'center' : 'left');
  ctx.fillText(text, x, y);
  ctx.font = size + 'px sans-serif';
}

// 版面常量：算高度和画图共用一份，改一处两边都跟着
// 走查 E3/E4：FOOT 150→220 给印章和导出时间留位；抬头拆成三行，TOP0 162→196
const M = 60, H1 = 54, H2 = 38, RH = 46, TOP0 = 196, FOOT = 220;
// 这张单该多高。**画布高度必须按内容算**——固定 2400×1700 的话，
// 两行明细的单子下面会空掉一大半，包进 A4 后表格被缩得很小（2026-08-30 出样张时发现）。
function billHeight(d) {
  const n = Math.max((d.rows || []).length, 5);
  return M + TOP0 + H1 + H2 + n * RH + RH + FOOT;
}

// d: 云函数 salebilldata 返回的对象；seal: 已 load 好的印章图（可为 null）
function drawSaleBill(ctx, d, W, H, seal) {
  const TW = W - M * 2;
  const totalW = COLS.reduce(function (a, c) { return a + c.w; }, 0);
  const unit = TW / totalW;
  const xs = []; let x = M;
  COLS.forEach(function (c) { xs.push(x); x += c.w * unit; });
  xs.push(x);

  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = INK; ctx.textBaseline = 'middle';

  // 标题
  ctx.font = 'bold 46px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(d.title, W / 2, M + 30);
  // 抬头两行
  // 抬头四项照样表原样：购货单位 / 项目名称 / 编号 / 系统编号（见 export 里同一处注释）
  // 走查 E4：一行塞四项会画出画布——拆成两行、每行两项，各自限宽
  const HW = TW / 2 - 24;
  ctx.fillStyle = INK;
  fitText(ctx, '购货单位：' + d.party, M, M + 88, HW, 'l', 24);
  fitText(ctx, '项目名称：' + d.project, M + TW / 2, M + 88, HW, 'l', 24);
  fitText(ctx, '编号：' + d.saleNo, M, M + 124, HW, 'l', 24);
  fitText(ctx, '系统编号：' + d.code, M + TW / 2, M + 124, HW, 'l', 24);
  fitText(ctx, '结算日期：' + d.settleDate + '　　　　付款期限：0　　　　发票种类：增值税专用发票', M, M + 160, TW, 'l', 24);

  const top = M + TOP0, h1 = H1, h2 = H2, rh = RH;
  const rows = d.rows || [];
  const n = Math.max(rows.length, 5);
  const bodyTop = top + h1 + h2;
  const subTop = bodyTop + n * rh;
  const bottom = subTop + rh;

  // 表头底纹
  ctx.fillStyle = '#F0EDE6'; ctx.fillRect(M, top, TW, h1 + h2);
  ctx.fillStyle = INK;

  // 表头文字
  ctx.font = 'bold 20px sans-serif';
  for (let i = 0; i < COLS.length; i++) {
    const c = COLS[i], cx = (xs[i] + xs[i + 1]) / 2, cw = xs[i + 1] - xs[i] - 8;
    if (c.g) {
      // 二级表头：上格是组名（跨两列，只在组的第一列画），下格是含税/不含税
      if (!COLS[i - 1] || COLS[i - 1].g !== c.g) {
        const gx = (xs[i] + xs[i + 2]) / 2;
        fitText(ctx, c.g, gx, top + h1 / 2, (xs[i + 2] - xs[i]) - 8, 'c', 20);
      }
      fitText(ctx, c.t, cx, top + h1 + h2 / 2, cw, 'c', 18);
    } else {
      const lines = c.t.split('\n');
      if (lines.length > 1) {
        fitText(ctx, lines[0], cx, top + (h1 + h2) / 2 - 15, cw, 'c', 19);
        fitText(ctx, lines[1], cx, top + (h1 + h2) / 2 + 15, cw, 'c', 19);
      } else {
        fitText(ctx, c.t, cx, top + (h1 + h2) / 2, cw, 'c', 20);
      }
    }
  }

  // 明细
  ctx.font = '20px sans-serif';
  for (let r = 0; r < n; r++) {
    const row = rows[r];
    if (!row) continue;
    const y = bodyTop + r * rh + rh / 2;
    for (let i = 0; i < COLS.length; i++) {
      const c = COLS[i];
      const v = fmt((c.k === 'weight' && row.weightShow !== undefined) ? row.weightShow : row[c.k], c.d);   // 吨数没数留空，见 saleBillRows.weightShow
      if (v === '') continue;
      const pad = 10;
      const cx = c.a === 'r' ? xs[i + 1] - pad : (xs[i] + xs[i + 1]) / 2;
      fitText(ctx, v, cx, y, xs[i + 1] - xs[i] - pad * 2, c.a, 20);
    }
  }

  // 小计
  ctx.font = 'bold 21px sans-serif';
  fitText(ctx, '小计', (xs[0] + xs[5]) / 2, subTop + rh / 2, xs[5] - xs[0] - 16, 'c', 21);
  const subs = [[5, fmt(d.totW, 3)], [12, fmt(d.totTax, 2)], [13, fmt(d.totNo, 2)], [15, fmt(d.totTaxAmt, 2)]];
  subs.forEach(function (p) {
    fitText(ctx, p[1], xs[p[0] + 1] - 10, subTop + rh / 2, xs[p[0] + 1] - xs[p[0]] - 20, 'r', 21);
  });

  // 网格线
  ctx.strokeStyle = LINE; ctx.lineWidth = 2;
  ctx.strokeRect(M, top, TW, bottom - top);
  ctx.lineWidth = 1.2; ctx.strokeStyle = SOFT;
  // 横线
  [top + h1, top + h1 + h2].forEach(function (y) {
    ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(M + TW, y); ctx.stroke();
  });
  for (let r = 1; r <= n; r++) {
    const y = bodyTop + r * rh;
    ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(M + TW, y); ctx.stroke();
  }
  // 竖线：表头组内那一条只画到二级表头
  for (let i = 1; i < COLS.length; i++) {
    const c = COLS[i], prev = COLS[i - 1];
    const inGroup = c.g && prev.g === c.g;
    ctx.beginPath();
    ctx.moveTo(xs[i], inGroup ? top + h1 : top);
    ctx.lineTo(xs[i], i >= 1 && i <= 4 ? subTop : bottom);   // 小计跨 A:E，那几条不下到最后
    ctx.stroke();
  }
  // 小计行上沿加粗
  ctx.strokeStyle = LINE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(M, subTop); ctx.lineTo(M + TW, subTop); ctx.stroke();

  // 大写金额 + 签字
  ctx.fillStyle = INK; ctx.font = '24px sans-serif'; ctx.textAlign = 'left';
  // 走查 E5：分页时前几页只印本页小计，「价格合计（大写）」只印在最后一页，
  // 免得每页都出现一个「合计」让人以为是整单金额
  if (d._partial) {
    ctx.fillText('本页小计：' + fmt(d.totTax, 2) + '　（共 ' + d._pages + ' 页，合计见末页）', M, bottom + 40);
  } else {
    ctx.fillText('价格合计（大写）：' + d.cnTotal + '　　　　小写：' + fmt(d.totTax, 2), M, bottom + 40);
  }
  // 页码：只有分页时才印
  if (d._pages > 1) {
    ctx.save(); ctx.font = '20px sans-serif'; ctx.fillStyle = '#766F65'; ctx.textAlign = 'right';
    ctx.fillText('第 ' + d._page + ' / ' + d._pages + ' 页', M + TW, bottom + 40);
    ctx.restore();
  }
  ctx.fillText('购货项目对账人：　　　　　　　电　话：', M, bottom + 96);
  ctx.fillText('销售单位对账人：　　　　　　　电　话：', M + TW * 0.52, bottom + 96);

  // 盖章：右下角，歪 8 度。有章的单子最难伪造，这也是走图版 PDF 的用意之一
  if (seal) {
    const sw = 190;
    // 走查 E2：按原图比例画，不压成正方形
    const sh = (seal.width > 0 && seal.height > 0) ? sw * seal.height / seal.width : sw;
    ctx.save();
    ctx.translate(M + TW - sw / 2 - 40, bottom + 78);
    ctx.rotate(-8 * Math.PI / 180);
    ctx.globalAlpha = 0.88;
    ctx.drawImage(seal, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  }
  // 走查 E17：脚注加导出时间（北京时间）
  const t = new Date(Date.now() + 8 * 3600000);
  const p2 = function (n) { return (n < 10 ? '0' : '') + n; };
  ctx.fillStyle = '#766F65'; ctx.font = '20px sans-serif'; ctx.textAlign = 'left';
  ctx.fillText('导出 ' + t.getUTCFullYear() + '-' + p2(t.getUTCMonth() + 1) + '-' + p2(t.getUTCDate())
    + ' ' + p2(t.getUTCHours()) + ':' + p2(t.getUTCMinutes()), M, bottom + 170);
}
module.exports = { drawSaleBill, billHeight };
