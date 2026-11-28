// 问1157 主包瘦身：销售结算单图版 PDF 的本体（画单、拼 PDF）挪进 detail 分包，主包 utils/salebillpdf.js 留同名薄壳（require.async 取）。逻辑一字不改，只换位置；salebilldraw.js、pdf.js 同挪。
// 销售结算单 · 图版 PDF。云函数只给数据（salebilldata，跟 Excel 同源的 saleBillHead），
// 画和打包都在端上做。
//
// 抽成公用模块的原因（2026-08-31）：流水页和「计划单待导出」页都要出 PDF。
// 各写一份的话，版式改一次就得改两处，早晚分叉——这条在自检表 3.55 里已经栽过一次。
// 用法：页面 wxml 里放一个 <canvas type="2d" id="billCv" class="billcv"></canvas>，
//      然后 makeSaleBillPdf(this, orderId)。
const { jpegToPdf } = require('./pdf.js');
const { drawSaleBill, billHeight } = require('./salebilldraw.js');
const { modal } = require('../../utils/api.js');

// 走查 E5（2026-09-18）：行数多时整单压成一张长图塞进一页 A4，字被缩到看不清。
// 现在每页最多 25 行，分页画、分页出图，最后合成多页 PDF。头尾每页都画，页脚标「第 x / y 页」。
const ROWS_PER_PAGE = 25;
function splitPages(d) {
  const rows = (d.rows || []);
  if (rows.length <= ROWS_PER_PAGE) return [d];
  const out = [];
  for (let i = 0; i < rows.length; i += ROWS_PER_PAGE) {
    const part = Object.assign({}, d, { rows: rows.slice(i, i + ROWS_PER_PAGE) });
    part._page = out.length + 1;
    part._pages = Math.ceil(rows.length / ROWS_PER_PAGE);
    // 合计只印在最后一页，前面几页印「本页小计」，免得每页都出现一个「合计」让人误会
    part._partial = (i + ROWS_PER_PAGE) < rows.length;
    out.push(part);
  }
  return out;
}

function makeSaleBillPdf(page, orderId, canvasId) {
  const CW = 2400;                 // 宽固定，约 A4 横向 3 倍图，发微信、打印都不糊
  let CH = 1700;                   // 高按内容算；固定高会让短单子空掉一大半
  const sel = '#' + (canvasId || 'billCv');
  wx.showLoading({ title: '生成 PDF', mask: true });
  return wx.cloud.callFunction({ name: 'export', data: { type: 'salebilldata', orderId: orderId } })
    .then(function (r) {
      const res = r.result || {};
      if (!res.ok) throw new Error(res.msg || '取数失败');
      const d = res.data;
      const pages = splitPages(d);
      // 画布节点取一次，逐页复用：每页重设尺寸、重画、出图
      return new Promise(function (resolve, reject) {
        wx.createSelectorQuery().in(page).select(sel).fields({ node: true, size: true }).exec(function (q) {
          const node = q && q[0] && q[0].node;
          if (!node) { reject(new Error('画布没准备好，退出这页再进一次试试')); return; }
          const img = node.createImage();
          const go = function (seal) {
            const jpgs = [];
            let maxH = 0;
            const one = function (k) {
              if (k >= pages.length) { resolve({ jpgs: jpgs, d: d, h: maxH }); return; }
              const pd = pages[k];
              const ctx = node.getContext('2d');
              CH = billHeight(pd);
              maxH = Math.max(maxH, CH);
              node.width = CW; node.height = CH;
              try { drawSaleBill(ctx, pd, CW, CH, seal); } catch (e) { reject(e); return; }
              wx.canvasToTempFilePath({
                canvas: node, fileType: 'jpg', quality: 0.94, destWidth: CW, destHeight: CH,
                success: function (r2) { jpgs.push({ path: r2.tempFilePath, h: CH }); one(k + 1); },
                fail: reject
              });
            };
            one(0);
          };
          // 章加载不出来也要出单，不能因为一张图卡住整个导出
          img.onload = function () { go(img); };
          img.onerror = function () { go(null); };
          img.src = '/images/seal-wei.png';
        });
      });
    })
    .then(function (x) {
      const fs = wx.getFileSystemManager();
      // 多页时各页高度可能不同（最后一页行数少），统一按最高的那页排版，短页下方自然留白
      const bufs = x.jpgs.map(function (j) { return new Uint8Array(fs.readFileSync(j.path)); });
      const pdf = jpegToPdf(bufs.length > 1 ? bufs : bufs[0], CW, x.jpgs[0].h);
      // 走查 E18：单号里的 / : 等字符会让保存失败
      const name = '销售结算单-' + String(x.d.saleNo || '').replace(/[\/:*?"<>|]/g, '-') + '.pdf';
      const out = wx.env.USER_DATA_PATH + '/' + name;
      fs.writeFileSync(out, pdf.buffer, 'binary');
      wx.hideLoading();
      return new Promise(function (resolve, reject) {
        wx.openDocument({ filePath: out, fileType: 'pdf', showMenu: true, success: resolve, fail: reject });
      });
    })
    .catch(function (err) {
      wx.hideLoading();
      modal({ title: 'PDF 生成失败',
        content: String(err.errMsg || err.message || err), showCancel: false });
    });
}

module.exports = { makeSaleBillPdf };
