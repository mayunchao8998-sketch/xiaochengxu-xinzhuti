// d3185 代码审查三条修复（cloudfunctions/ai）：xlsx 原型污染防护、readPdf 逐页失败保留已读页、filetext 复用 ocr.js 的 PDF 函数
//   每条一正一反；反证用 git show 1b72bd3b:路径 读改前版本，对应断言必须红。
const fs = require('fs'), path = require('path'), zlib = require('zlib'), cp = require('child_process');
const R = f => path.join(__dirname, '..', f);
require('./load');   // wx-server-sdk 桩的解析钩子
const XLSX = require(R('lab/node_modules/xlsx'));
const BASE = '1b72bd3b';
const cur = f => fs.readFileSync(R(f), 'utf8');
const old = f => cp.execFileSync('git', ['show', BASE + ':' + f], { cwd: R('.'), encoding: 'utf8' });
const F = { ft: 'cloudfunctions/ai/filetext.js', oc: 'cloudfunctions/ai/ocr.js', ix: 'cloudfunctions/ai/index.js' };
let n = 0, bad = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const loadMod = (src, ocrMod) => {
  const m = { exports: {} };
  const rq = p => (p === './ocr.js' && ocrMod ? ocrMod : (p[0] === '.' ? require(path.join(R('cloudfunctions/ai'), p)) : require(p)));
  new Function('module', 'exports', 'require', src)(m, m.exports, rq); return m.exports;
};
const xlsxBuf = rows => { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), '表一'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); };
const det = (t, y) => ({ DetectedText: t, Polygon: [{ X: 10, Y: y }, { X: 90, Y: y }, { X: 90, Y: y + 20 }, { X: 10, Y: y + 20 }] });
const mkScan = n => Buffer.from('%PDF-1.4\n1 0 obj<</Type /Pages>>endobj\n' + Array.from({ length: n }, (_, i) => (i + 2) + ' 0 obj<</Type /Page /Parent 1 0 R>>endobj\n').join(''), 'latin1');
const mkTextPdf = txt => {   // 带转义的文字层 PDF（FT 与 OC 两条解析都能读）
  const content = 'BT /F1 12 Tf 50 700 Td (' + txt + ') Tj ET';
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    '<< /Length ' + content.length + ' >>\nstream\n' + content + '\nendstream', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let o = '%PDF-1.4\n'; objs.forEach((s, i) => { o += (i + 1) + ' 0 obj\n' + s + '\nendobj\n'; }); return Buffer.from(o + 'trailer\n<< /Root 1 0 R >>\n%%EOF\n', 'latin1');
};

async function suite(S) {
  const OC = loadMod(S.oc), FT = loadMod(S.ft, OC);
  // ── 1 xlsx 原型污染防护 ──
  const xb = xlsxBuf([['品名', '吨数'], ['螺纹钢', 12.5]]);
  const evil = Object.assign({}, XLSX, { read: (b, o) => { const wb = XLSX.read(b, o); Object.prototype.cr3185 = 'x'; return wb; } });
  let r = FT.xlsxToText(xb, { xlsx: evil });
  const leaked = Object.prototype.hasOwnProperty.call(Object.prototype, 'cr3185'); delete Object.prototype.cr3185;
  ok(r.ok === false && r.err === '文件内容异常，没读', '1-正 解析时写了 Object.prototype：按失败返回「文件内容异常，没读」');
  ok(!leaked, '1-正 被写入的原型键立即删掉');
  const ts = Object.prototype.toString;
  const evil2 = Object.assign({}, XLSX, { read: (b, o) => { const wb = XLSX.read(b, o); Object.prototype.toString = () => 'x'; return wb; } });
  r = FT.xlsxToText(xb, { xlsx: evil2 });
  const kept = Object.prototype.toString === ts; Object.prototype.toString = ts;
  ok(r.ok === false && kept, '1-正 原型上已有方法被改写：恢复原样并失败返回');
  let seen = null;
  FT.xlsxToText(xb, { xlsx: Object.assign({}, XLSX, { read: (b, o) => { seen = o; return XLSX.read(b, o); } }) });
  ok(seen && seen.cellFormula === false && seen.bookVBA === false && seen.cellHTML === false && seen.cellStyles === false, '1-正 XLSX.read 关掉公式、宏、HTML、样式');
  r = FT.xlsxToText(xb, { xlsx: XLSX });
  ok(r.ok && /螺纹钢 \| 12\.5/.test(r.text), '1-正 正常 xlsx 照常读出');
  const objCell = Object.assign({}, XLSX, { utils: Object.assign({}, XLSX.utils, { sheet_to_json: () => [[{ a: 1 }, '甲', 3]] }) });
  r = FT.xlsxToText(xb, { xlsx: objCell });
  ok(r.ok && r.text.indexOf('[object Object]') < 0 && /甲 \| 3/.test(r.text), '1-正 单元格值只取字符串和数字');
  // ── 2 readPdf 逐页失败保留已读页 ──
  let calls = [];
  OC._setClient({ GeneralBasicOCR: async p => { calls.push(p.PdfPageNumber); if (p.PdfPageNumber === 3) { const e = new Error('limit'); e.code = 'LimitExceeded'; throw e; } return { TextDetections: [det('第' + p.PdfPageNumber + '页', 10)] }; } });
  let p2 = null, err2 = null;
  try { p2 = await OC.readPdf('x', mkScan(5)); } catch (e) { err2 = e; }
  ok(p2 && p2.partial === true && p2.failPage === 3 && p2.read === 2 && p2.lines.length === 2 && !err2, '2-正 第 3 页限流：返回前 2 页，partial:true、failPage:3');
  ok(p2 && calls.join() === '1,2,3', '2-正 停在失败页，不再往后读');
  OC._setClient({ GeneralBasicOCR: async () => { const e = new Error('x'); e.code = 'LimitExceeded'; throw e; } });
  err2 = null; try { await OC.readPdf('x', mkScan(3)); } catch (e) { err2 = e; }
  ok(!!err2, '2-正 一页都没读到：照旧抛错');
  OC._setClient({ GeneralBasicOCR: async p => ({ TextDetections: [det('第' + p.PdfPageNumber + '页', 10)] }) });
  p2 = await OC.readPdf('x', mkScan(2));
  ok(p2.partial === undefined && p2.read === 2, '2-正 全部成功：无 partial 字段，形状不变');
  ok(/pdf\.partial[\s\S]{0,200}'只读到第 ' \+ pdf\.read \+ ' 页'/.test(S.ix), '2-正 actDocShadow 处理 partial：note 写「只读到第 N 页」');
  // ── 3 filetext 复用 ocr.js ──
  ok(typeof OC.pdfUnescape === 'function', '3-正 ocr.js 导出 pdfUnescape');
  ok(S.ft.indexOf("require('./ocr.js')") >= 0 && S.ft.indexOf("nx === 'n' ?") < 0, '3-正 filetext.js 复用 ocr.js，不再自带一套转义解码');
  const pdf = mkTextPdf('A\\(B\\)\\101 C\\\\D');
  r = FT.pdfToText(pdf, {});
  ok(r.ok && r.kind === 'pdf' && r.pages === 1 && r.readPages.join() === '1' && /A\(B\)A C\\D/.test(r.text), '3-正 转义文字读法不变，返回形状不变（kind、pages、readPages、text）');
}
(async () => {
  console.log('── 正例（改后）──');
  await suite({ ft: cur(F.ft), oc: cur(F.oc), ix: cur(F.ix) });
  const green = bad === 0;
  console.log('\n── 反证（改前版本，每组都应出现 ❌）──');
  let red = 0, tot = 0;
  for (const k of ['ft', 'oc', 'ix']) {
    const S = { ft: cur(F.ft), oc: cur(F.oc), ix: cur(F.ix) }; S[k] = old(F[k]);
    const b0 = bad, n0 = n, log = console.log; console.log = () => {};
    try { await suite(S); } catch (e) { bad++; } finally { console.log = log; }
    const hit = bad - b0; bad = b0; n = n0; tot++; if (hit > 0) red++;
    console.log('  ' + (hit > 0 ? '❌(应红，已红) ' : '✅(未变红！反证失效) ') + '改前 ' + k + '（红 ' + hit + ' 条）');
  }
  // 额外：改前 filetext 与改后 ocr 混用时，xlsx 污染那条必须红（单独细看）
  {
    const S = { ft: old(F.ft), oc: cur(F.oc), ix: cur(F.ix) };
    const OCm = loadMod(S.oc), FT = loadMod(S.ft, OCm);
    const evil = Object.assign({}, XLSX, { read: (b, o) => { const wb = XLSX.read(b, o); Object.prototype.cr3185 = 'x'; return wb; } });
    const r = FT.xlsxToText(xlsxBuf([['a', 'b']]), { xlsx: evil }); const leak = 'cr3185' in {}; delete Object.prototype.cr3185;
    tot++; if (leak && r.ok) { red++; console.log('  ❌(应红，已红) 改前 filetext：原型被污染且照常返回成功'); } else console.log('  ✅(未变红！反证失效) 改前 filetext 污染');
  }
  console.log('');
  if (green && red === tot) console.log('✅ d3185 正例全过，反证 ' + red + '/' + tot + ' 全红');
  else { console.log('❌ d3185 正例' + (green ? '全过' : '有红') + '，反证 ' + red + '/' + tot + ' 红'); process.exit(1); }
})();
