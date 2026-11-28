// d3148 · 问088 L328：PDF 按页数分档逐页识别（3 页内全读，4～10 页逐页读，超过 10 页只读前 10 页并如实报页数）。
// 反证：把上限 10 改大、去掉逐页页码、数页数失效，对应断言必须红。
const L = require('./lib_d313x');
const OC = 'cloudfunctions/ai/ocr.js';
L.mutate({
  maxBig: [OC, 'PDF_MAX = 10', 'PDF_MAX = 99'],
  noPageNo: [OC, 'IsPdf: true, PdfPageNumber: n', 'IsPdf: true, PdfPageNumber: 1'],
  noCount: [OC, "match(/\\/Type\\s*\\/Page(?![A-Za-z])/g)", "match(/\\/Type\\s*\\/Pagex(?![A-Za-z])/g)"],
});
require('./load');
const ocr = require('../cloudfunctions/ai/ocr.js');
const mk = n => Buffer.from('%PDF-1.4\n1 0 obj<</Type /Pages>>endobj\n' + Array.from({ length: n }, (_, i) => (i + 2) + ' 0 obj<</Type /Page /Parent 1 0 R>>endobj\n').join(''), 'latin1');
const det = (t, y) => ({ DetectedText: t, Polygon: [{ X: 10, Y: y }, { X: 90, Y: y }, { X: 90, Y: y + 20 }, { X: 10, Y: y + 20 }] });
(async () => {
  let asked = [];
  ocr._setClient({ GeneralBasicOCR: async p => { asked.push(p.PdfPageNumber); return { TextDetections: [det('第' + p.PdfPageNumber + '页', 10)] }; } });
  L.ok(ocr.pdfPageCount(mk(3)) === 3 && ocr.pdfPageCount(mk(12)) === 12, '1 页数从文件里数出来，/Type /Pages 不算');
  let r = await ocr.readPdf('x', mk(2));
  L.ok(r.read === 2 && r.cut === 0 && asked.join() === '1,2', '2 2 页全读：' + asked.join());
  asked = []; r = await ocr.readPdf('x', mk(8));
  L.ok(r.read === 8 && r.cut === 0 && asked.join() === '1,2,3,4,5,6,7,8', '3 8 页逐页全读，页码依次递增：' + asked.join());
  asked = []; r = await ocr.readPdf('x', mk(14));
  L.ok(r.read === 10 && r.cut === 4 && r.pages === 14 && asked.length === 10, '4 14 页只读前 10 页，报告被截 4 页（' + r.read + '/' + r.cut + '）');
  const ln = ocr.toLines(r.cells);
  L.ok(ln.length === 10 && /第1页/.test(ln[0]) && /第10页/.test(ln[9]), '5 每页各占一行、不混行、按页序');
  asked = []; r = await ocr.readPdf('x', Buffer.from('%PDF-1.5 stream-only', 'latin1'));
  L.ok(r.unknown === true && r.read <= 3 && r.cut === 0, '6 数不出页数：最多读 3 页并标 unknown（' + r.read + '）');
  L.done(__filename, { maxBig: 1, noPageNo: 1, noCount: 1 });
})();
