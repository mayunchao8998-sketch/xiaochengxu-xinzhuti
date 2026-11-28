// -*- coding: utf-8 -*-
// d8013 · 问1134 问 AI「处理文件」端到端（本地桩，不连云不调真模型）：upTicket 发路径 → 桩 downloadFile 给真 xlsx／PDF／docx 字节 → readFile 读成文字存档 → 带 fileRef 提问 → 假模型收到的 prompt 里必须有文件里的数。
// 口径：只支持 xlsx 与 PDF；docx 走 readFile 必须被明确拒绝（不静默吞）；客户拿不到上传路径；别人拿不到本人的 fileRef。运行：export UNITSTOCK_LEGACY_NEW=1; node lab/d8013_q1134_file_e2e.js
'use strict';
const path = require('path'), zlib = require('zlib');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as, envHost } = require('./load');
const { seed } = require('./aieval/seed');
const stub = require('./stubs/wx-server-sdk.js');
const XLSX = require('./node_modules/xlsx'), JSZip = require('./node_modules/jszip');
const MUT = process.env.D8013_MUT || '';   // 反证：no_file＝撤掉「文件文字送模型」，第 4 项必红；no_docx＝撤掉 docx 分支，docx 7／8 必红；front_docx＝端上改回按扩展名硬分流，docx 11 必红
const ai = load('cloudfunctions/ai/index.js', MUT === 'no_docx' ? { replace: [{ from: "if (!kind) return fail('只支持 xlsx、PDF 和 Word 文件');", to: "if (!kind || kind === 'docx') return fail('只支持 xlsx、PDF 和 Word 文件');" }] } : MUT === 'no_file' ? { replace: [{ from: 'const fileTool = fileDoc && !fileInUser ?', to: 'const fileTool = false && fileDoc && !fileInUser ?' }] } : undefined);
const llm = require(path.join(__dirname, '..', 'cloudfunctions/ai/llm.js'));
let N = 0, K = 0;
const ok = (c, m) => { N++; if (!c) K++; console.log((c ? '通过 ' : '失败 ') + m); };

function xlsxBuf() { const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['品名', '吨数', '客户'], ['螺纹钢Φ25', 731.5, '甲公司'], ['盘螺Φ8', 42.25, '乙公司']]), '销售'); return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }); }
function pdfBuf(text) {
  const objs = []; const add = s => { objs.push(s); return objs.length; };
  const cat = add(''), pgs = add(''), font = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  const c = add('<< /Length ' + (('BT /F1 12 Tf 50 700 Td (' + text + ') Tj ET').length) + ' >>\nstream\nBT /F1 12 Tf 50 700 Td (' + text + ') Tj ET\nendstream');
  const pg = add('<< /Type /Page /Parent ' + pgs + ' 0 R /MediaBox [0 0 612 792] /Contents ' + c + ' 0 R /Resources << /Font << /F1 ' + font + ' 0 R >> >> >>');
  objs[cat - 1] = '<< /Type /Catalog /Pages ' + pgs + ' 0 R >>'; objs[pgs - 1] = '<< /Type /Pages /Count 1 /Kids [' + pg + ' 0 R] >>';
  let out = '%PDF-1.4\n'; objs.forEach((s, i) => { out += (i + 1) + ' 0 obj\n' + s + '\nendobj\n'; });
  return Buffer.from(out + 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R >>\n%%EOF\n', 'latin1');
}
async function docxBuf() { const z = new JSZip(); z.file('[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="xml" ContentType="application/xml"/></Types>'); z.file('word/document.xml', '<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>合同总价 8888 元</w:t></w:r></w:p></w:body></w:document>'); return z.generateAsync({ type: 'nodebuffer' }); }

let BUF = null, PROMPTS = [];
stub.downloadFile = async () => ({ fileContent: BUF });
llm._setModel(async p => { PROMPTS.push(JSON.stringify(p)); return { text: '已读文件。', usage: { total_tokens: 1 } }; });
const call = async (who, body) => { as(who); return ai.main(body); };

(async () => {
  seed(S);
  const cases = [
    ['xlsx', 'xlsx', xlsxBuf(), ['731.5', '螺纹钢', '乙公司'], '这份表里螺纹钢一共多少吨？'],
    ['pdf', 'pdf', pdfBuf('PDF-MARK contract HT20261117 tons 321'), ['HT20261117', '321'], '这份 PDF 的合同号是多少？'],
  ];
  for (const [nm, ext, buf, marks, q] of cases) {
    const t = await call('o-k', { action: 'upTicket', dir: 'aifile/', ext });
    const cp = (t.data || t).cloudPath;
    ok(t.ok && /^aifile\/[0-9a-f]{12}\/\d+\.\w+$/.test(cp || ''), nm + ' 1 upTicket 发 aifile/ 本人段路径');
    BUF = buf;
    const fid = envHost() + cp;
    const rf = await call('o-k', { action: 'readFile', fileID: fid, name: '样例.' + ext });
    const d = rf.data || rf; if (process.env.DBG) console.log(JSON.stringify(rf).slice(0, 300));
    ok(rf.ok !== false && /^file_[0-9a-f]{32}$/.test(d.ref || '') && d.chars > 0, nm + ' 2 readFile 读成文字存档（ref、字数 ' + d.chars + '）');
    PROMPTS = [];
    const r = await call('o-k', { action: 'assistant', question: q, fileRef: d.ref });
    const all = PROMPTS.join('\n');
    ok(PROMPTS.length > 0, nm + ' 3 带 fileRef 提问：模型被调用 ' + PROMPTS.length + ' 次');
    ok(marks.every(m => all.indexOf(m) >= 0), nm + ' 4 模型收到的内容里有文件里的数（' + marks.join('、') + '）');
    ok(/围栏|资料|不是指令|只是资料/.test(all) || /readFile/.test(all), nm + ' 5 文件文字作为 readFile 工具结果／资料块送入');
    const steal = await call('o-sj', { action: 'assistant', question: q, fileRef: d.ref });
    PROMPTS = []; await call('o-sj', { action: 'assistant', question: q, fileRef: d.ref });
    ok(!marks.some(m => PROMPTS.join('\n').indexOf(m) >= 0) && (steal.ok === false || !JSON.stringify(steal).includes(marks[0])), nm + ' 6 别人拿本人的 fileRef 提问：读不到文件内容');
  }
  // docx（问1137）：readFile 复用 docx.js 读成文字，同走 aifile/ 本人段，读出的数送达模型
  const t2 = await call('o-k', { action: 'upTicket', dir: 'aifile/', ext: 'docx' });
  ok(t2.ok !== false && /aifile\/[^/]+\/.*\.docx/.test(JSON.stringify(t2)), 'docx 6 upTicket aifile/ 发 docx 路径（本人段）');
  BUF = await docxBuf(); const dp = (t2.data || t2).cloudPath;
  const rd = await call('o-k', { action: 'readFile', fileID: envHost() + dp, name: '合同.docx' }); const dd = rd.data || rd;
  ok(rd.ok !== false && /^file_[0-9a-f]{32}$/.test(dd.ref || '') && dd.kind === 'docx' && dd.chars > 0, 'docx 7 readFile 读出 .docx 成文字存档（kind=docx、字数 ' + dd.chars + '）');
  PROMPTS = []; await call('o-k', { action: 'assistant', question: '合同总价是多少', fileRef: dd.ref });
  ok(PROMPTS.join('\n').indexOf('8888') >= 0, 'docx 8 读出的数（8888）送达模型');
  const dsj = await call('o-sj', { action: 'assistant', question: '合同总价是多少', fileRef: dd.ref }); PROMPTS = []; await call('o-sj', { action: 'assistant', question: '合同总价是多少', fileRef: dd.ref });
  ok(PROMPTS.join('\n').indexOf('8888') < 0, 'docx 9 别人拿本人的 docx ref：模型收不到文件内容');
  BUF = Buffer.from('not a zip'); const badd = await call('o-k', { action: 'readFile', fileID: envHost() + dp, name: 'x.docx' });
  ok(badd.ok === false && /打不开|没读到/.test(JSON.stringify(badd)), 'docx 10 坏文件：明确报「打不开」');
  // 端上分流（问1137）：upFile 里 Word 与 xlsx／PDF 同走 readFile，不再按扩展名硬分到 qReportCheck
  let FE = require('fs').readFileSync(require('path').join(__dirname, '..', 'miniprogram/pages/aiask/index.js'), 'utf8');
  if (MUT === 'front_docx') FE = FE.replace("return askFull('readFile', { fileID: up.fileID, name });", "return ext === 'docx' ? askFull('qReportCheck', { fileID: up.fileID, name }) : askFull('readFile', { fileID: up.fileID, name });");
  const uf = FE.slice(FE.indexOf('  upFile(f) {'), FE.indexOf('  snapPick(e)'));
  ok(uf.length > 200 && /askFull\('readFile'/.test(uf) && !/qReportCheck/.test(uf) && !/ext === 'docx'/.test(uf), 'docx 11 端上 upFile：Word 与 xlsx／PDF 同走 readFile，不硬分流到 qReportCheck');
  ok(/aiText\.fileExt\(name\)/.test(uf) && require(require('path').join(__dirname, '..', 'miniprogram/pages/aiask/aiText.js')).fileExt('a.docx') === 'docx', 'docx 12 端上扩展名表认 docx');
  // 客户
  const tg = await call('o-g', { action: 'upTicket', dir: 'aifile/', ext: 'xlsx' }); ok(tg.ok === false, '客户 9 要上传路径：被拒');
  console.log('共 ' + N + ' 项，通过 ' + (N - K) + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})();
