// d3132 · 问088 L099：docx 先转纯文字（cloudfunctions/ai/docx.js）；L100：看图通道不另存图片副本。
// 反证：MUT 撤修后必须有断言变红。末行「共 N 项，通过 M，失败 K」。
const L = require('./lib_d313x');
L.mutate({
  no_table_sep: ['cloudfunctions/ai/docx.js', ".replace(/<\\/w:tc>/g, '  ')", ".replace(/<\\/w:tc>/g, '')"],
  no_cap: ['cloudfunctions/ai/docx.js', 'return s.length > MAX ?', 'return false ?'],
  no_wire: ['cloudfunctions/ai/index.js', "require('./docx.js').docxText(", "require('./docx.js').docxTxt("],
  no_ext: ['cloudfunctions/ai/index.js', "'csv', 'docx'];", "'csv'];"],
  copy_img: ['cloudfunctions/ai/ocr.js', "const data = buf || await b64(fileID);\n  try {\n    const r = await client().GeneralBasicOCR", "const data = buf || await b64(fileID); await cloud.uploadFile({ cloudPath: 'copy/' + Date.now() + '.jpg', fileContent: data });\n  try {\n    const r = await client().GeneralBasicOCR"]
});
require('./load');
const zlib = require('zlib');
const { docxText, MAX } = require('../cloudfunctions/ai/docx.js');
// 造一个最小 docx（zip：stored 或 deflate）
function crc(b) { let c, t = [], r = 0xffffffff; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } for (const x of b) r = t[(r ^ x) & 255] ^ (r >>> 8); return (r ^ 0xffffffff) >>> 0; }
function zip(files, deflate) {
  const loc = [], cen = []; let off = 0;
  files.forEach(([name, data]) => {
    const nb = Buffer.from(name), raw = Buffer.from(data), c = deflate ? zlib.deflateRawSync(raw) : raw, m = deflate ? 8 : 0;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(m, 8); h.writeUInt32LE(crc(raw), 14); h.writeUInt32LE(c.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nb.length, 26);
    const ce = Buffer.alloc(46); ce.writeUInt32LE(0x02014b50, 0); ce.writeUInt16LE(20, 4); ce.writeUInt16LE(20, 6); ce.writeUInt16LE(m, 10); ce.writeUInt32LE(crc(raw), 16); ce.writeUInt32LE(c.length, 20); ce.writeUInt32LE(raw.length, 24); ce.writeUInt16LE(nb.length, 28); ce.writeUInt32LE(off, 42);
    loc.push(h, nb, c); cen.push(ce, nb); off += 30 + nb.length + c.length;
  });
  const cd = Buffer.concat(cen), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat(loc.concat([cd, e]));
}
const P = t => '<w:p><w:r><w:t>' + t + '</w:t></w:r></w:p>';
const body = '<w:document><w:body>' + P('提货说明 &amp; 备注') + '<w:tbl><w:tr><w:tc>' + P('规格') + '</w:tc><w:tc>' + P('吨数') + '</w:tc></w:tr><w:tr><w:tc>' + P('Φ16×9000') + '</w:tc><w:tc>' + P('12.500') + '</w:tc></w:tr></w:tbl></w:body></w:document>';
[true, false].forEach(df => {
  const r = docxText(zip([['[Content_Types].xml', '<x/>'], ['word/document.xml', body], ['word/media/a.png', 'PNG']], df));
  L.ok(/^提货说明 & 备注\n/.test(r.text) && r.cut === 0, '1 ' + (df ? '压缩' : '直存') + '：段落文字取出，实体还原');
  L.ok(/规格  吨数\nΦ16×9000  12\.500/.test(r.text), '2 ' + (df ? '压缩' : '直存') + '：表格按行、单元格之间两个空格');
  L.ok(!/PNG|w:t|<w:/.test(r.text), '3 不带嵌入图片内容和标签');
});
let err = ''; try { docxText(Buffer.from('不是zip文件'.repeat(10))); } catch (e) { err = e.message; }
L.ok(err === '文件打不开', '4 非 zip 报「文件打不开」');
err = ''; try { docxText(zip([['x.txt', 'a']], false)); } catch (e) { err = e.message; }
L.ok(err === '不是 Word 文档', '5 zip 里没有正文报「不是 Word 文档」');
const big = docxText(zip([['word/document.xml', '<w:document><w:body>' + P('字'.repeat(MAX + 500)) + '</w:body></w:document>']], true));
L.ok(big.text.length === MAX && big.cut === 500, '6 超长截断并报被截字数');
// L100：看图通道不落盘不上传
const cloud = require('wx-server-sdk'); let ups = 0;
const oup = cloud.uploadFile; cloud.uploadFile = async () => { ups++; return { fileID: 'x' }; };
cloud.downloadFile = async () => ({ fileContent: Buffer.from('IMG') });
const fs = require('fs'), ow = fs.writeFileSync; let ws = 0; fs.writeFileSync = function () { ws++; return ow.apply(this, arguments); };
const ocr = require('../cloudfunctions/ai/ocr.js');
ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: [{ DetectedText: '甲', Polygon: [{ X: 1, Y: 1 }, { X: 5, Y: 5 }] }] }), LicensePlateOCR: async () => ({ Number: '晋A12345' }) });
(async () => {
  const a = await ocr.readText('f1'), b = await ocr.readPlates('f2');
  fs.writeFileSync = ow; cloud.uploadFile = oup;
  L.ok(a.length === 1 && b.length === 1, '7 L100 认字、认车牌照常出结果');
  L.ok(ups === 0 && ws === 0, '8 L100 认图过程没有上传副本（' + ups + '）、没有写本地文件（' + ws + '）');
  const src = L.src('cloudfunctions/ai/ocr.js') + L.fs.readFileSync(L.path.join(L.ROOT, 'cloudfunctions/ai/doc.js'), 'utf8');
  L.ok(!/uploadFile|writeFile|createWriteStream/.test(src), '9 L100 ocr.js、doc.js 源码里没有上传或写文件调用');
  const ix = L.src('cloudfunctions/ai/index.js');
  L.ok(/\.docx\$\/i\.test\(envFilePath\(fileID\)\)\) lines = require\('\.\/docx\.js'\)\.docxText\(buf\)\.text\.split/.test(ix), '10 L099 单据识别入口（docShadow）见到 .docx 先转文字，不走图片 OCR');
  L.ok(/TICKET_EXT = \[[^\]]*'docx'\]/.test(ix), '11 L099 上传白名单含 docx，目录前缀与本人校验（fileOk）不变');
  L.done(__filename, { no_table_sep: 1, no_cap: 1, copy_img: 1, no_wire: 1, no_ext: 1 });
})();
