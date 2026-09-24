// 把一张 JPEG 包成单页 PDF。**零依赖、纯字节拼接**，不用任何 PDF 库。
//
// 为什么是图版 PDF（2026-08-30 用户定）：PDF 的目的就是不让客户改。
// 文字版 PDF 用编辑器就能改字；图版要改得 P 图，门槛高得多。
// 代价是字不能选中搜索——这张单是打印出来签字盖章的，用不上那个。
// 另一个好处：云函数一点不用变大（文字版要装 pdfkit 26MB 加中文字体 5-8MB）。
//
// JPEG 直接以 DCTDecode 塞进流里，不解码不重编码，所以又快又不掉画质。
// 唯一的讲究是 **xref 里的偏移必须按字节算**：PDF 是字节格式，
// 拿字符串长度当偏移，遇到二进制段就全错。这里逐段转 Uint8Array 再累加长度。
function ascii(str) {
  const n = str.length;
  const a = new Uint8Array(n);
  for (let i = 0; i < n; i++) a[i] = str.charCodeAt(i) & 0xff;
  return a;
}
function concat(parts) {
  let total = 0;
  for (let i = 0; i < parts.length; i++) total += parts[i].length;
  const out = new Uint8Array(total);
  let at = 0;
  for (let i = 0; i < parts.length; i++) { out.set(parts[i], at); at += parts[i].length; }
  return out;
}
// 走查 E5（2026-09-18）：行数多的结算单原来压成一张长图塞进一页 A4，字被缩到看不清。
// 现在支持多页：传数组就一页一张。单张照旧传一个 Uint8Array，老调用不用改。
// jpegs: Uint8Array 或 [Uint8Array]；imgW/imgH: 图片像素；ptW/ptH: 页面尺寸(pt)，默认 A4 横向 842×595
function jpegToPdf(jpegs, imgW, imgH, ptW, ptH) {
  const list = Array.isArray(jpegs) ? jpegs : [jpegs];
  if (list.length > 1) return multiPdf(list, imgW, imgH, ptW, ptH);
  const jpeg = list[0];
  const W = Math.round(ptW || 842);
  const H = Math.round(ptH || 595);
  // 按比例缩放，绝不拉伸变形；**顶对齐**不居中——
  // 单据就该顶在纸的上部，剩下的是纸的自然留白（居中会让表格浮在半空，不像单子）。
  // PDF 坐标原点在左下角，所以顶对齐是 dy = H − dh。
  const scale = Math.min(W / imgW, H / imgH);
  const dw = Math.round(imgW * scale), dh = Math.round(imgH * scale);
  const dx = Math.round((W - dw) / 2), dy = H - dh;

  const objs = [
    '<</Type/Catalog/Pages 2 0 R>>',
    '<</Type/Pages/Kids[3 0 R]/Count 1>>',
    '<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + W + ' ' + H + ']'
      + '/Resources<</XObject<</Im0 4 0 R>>/ProcSet[/PDF/ImageC]>>/Contents 5 0 R>>'
  ];
  const content = 'q ' + dw + ' 0 0 ' + dh + ' ' + dx + ' ' + dy + ' cm /Im0 Do Q';

  const parts = [], offsets = [];
  let at = 0;
  const push = function (u8) { parts.push(u8); at += u8.length; };

  push(ascii('%PDF-1.4\n'));
  // 二进制标记行：告诉阅读器这文件含二进制，别按文本处理
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  for (let i = 0; i < 3; i++) {
    offsets[i] = at;
    push(ascii((i + 1) + ' 0 obj\n' + objs[i] + '\nendobj\n'));
  }
  offsets[3] = at;
  push(ascii('4 0 obj\n<</Type/XObject/Subtype/Image/Width ' + imgW + '/Height ' + imgH
    + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + jpeg.length + '>>\nstream\n'));
  push(jpeg);
  push(ascii('\nendstream\nendobj\n'));
  offsets[4] = at;
  push(ascii('5 0 obj\n<</Length ' + content.length + '>>\nstream\n' + content + '\nendstream\nendobj\n'));

  // xref 每条必须**正好 20 字节**：10 位偏移 + 空格 + 5 位代数 + 空格 + n + 空格 + 换行
  const xrefAt = at;
  let xref = 'xref\n0 6\n0000000000 65535 f \n';
  for (let i = 0; i < 5; i++) {
    let o = String(offsets[i]);
    while (o.length < 10) o = '0' + o;
    xref += o + ' 00000 n \n';
  }
  push(ascii(xref));
  push(ascii('trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n' + xrefAt + '\n%%EOF\n'));
  return concat(parts);
}
// 多页版：每页一张图，页对象和图对象成对排下去。
// 对象编号：1 目录、2 页表、3..(2+n) 每页的 Page、之后每页两个（图、内容流）。
function multiPdf(list, imgW, imgH, ptW, ptH) {
  const W = Math.round(ptW || 842), H = Math.round(ptH || 595);
  const scale = Math.min(W / imgW, H / imgH);
  const dw = Math.round(imgW * scale), dh = Math.round(imgH * scale);
  const dx = Math.round((W - dw) / 2), dy = H - dh;
  const n = list.length;
  const pageIds = [], objs = [];
  for (let i = 0; i < n; i++) pageIds.push(3 + i);
  objs.push('<</Type/Catalog/Pages 2 0 R>>');
  objs.push('<</Type/Pages/Kids[' + pageIds.map(function (id) { return id + ' 0 R'; }).join(' ') + ']/Count ' + n + '>>');
  for (let i = 0; i < n; i++) {
    const imId = 3 + n + i * 2, ctId = imId + 1;
    objs.push('<</Type/Page/Parent 2 0 R/MediaBox[0 0 ' + W + ' ' + H + ']'
      + '/Resources<</XObject<</Im0 ' + imId + ' 0 R>>/ProcSet[/PDF/ImageC]>>/Contents ' + ctId + ' 0 R>>');
  }
  const parts = [], offsets = [];
  let at = 0;
  const push = function (u8) { parts.push(u8); at += u8.length; };
  push(ascii('%PDF-1.4\n'));
  push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  for (let i = 0; i < objs.length; i++) {
    offsets[i] = at;
    push(ascii((i + 1) + ' 0 obj\n' + objs[i] + '\nendobj\n'));
  }
  const content = 'q ' + dw + ' 0 0 ' + dh + ' ' + dx + ' ' + dy + ' cm /Im0 Do Q';
  for (let i = 0; i < n; i++) {
    const jpeg = list[i];
    const imId = 3 + n + i * 2;
    offsets[imId - 1] = at;
    push(ascii(imId + ' 0 obj\n<</Type/XObject/Subtype/Image/Width ' + imgW + '/Height ' + imgH
      + '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ' + jpeg.length + '>>\nstream\n'));
    push(jpeg);
    push(ascii('\nendstream\nendobj\n'));
    offsets[imId] = at;
    push(ascii((imId + 1) + ' 0 obj\n<</Length ' + content.length + '>>\nstream\n' + content + '\nendstream\nendobj\n'));
  }
  const total = 2 + n + n * 2;   // 目录 + 页表 + n 个 Page + n*(图 + 内容)
  const xrefAt = at;
  let xref = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
  for (let i = 0; i < total; i++) {
    let o = String(offsets[i] || 0);
    while (o.length < 10) o = '0' + o;
    xref += o + ' 00000 n \n';
  }
  push(ascii(xref));
  push(ascii('trailer\n<</Size ' + (total + 1) + '/Root 1 0 R>>\nstartxref\n' + xrefAt + '\n%%EOF\n'));
  return concat(parts);
}

module.exports = { jpegToPdf };
