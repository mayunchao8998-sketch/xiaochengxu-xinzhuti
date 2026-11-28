// d3190 P83-2 AI 页上传文件（xlsx／PDF）：服务端读成文字交给模型，前端照定稿 问AI-补充二 帧 16a／16b 接上传
//   每条要求一正一反；末尾撤修反证（每条都应出现 ❌，再确认原文全绿）
const fs = require('fs'), path = require('path'), zlib = require('zlib'), cp = require('child_process');
const R = f => path.join(__dirname, '..', f);
const XLSX = require(R('lab/node_modules/xlsx'));
const SRC = { ft: 'cloudfunctions/ai/filetext.js', ix: 'cloudfunctions/ai/index.js', at: 'miniprogram/pages/aiask/aiText.js', js: 'miniprogram/pages/aiask/index.js', wx: 'miniprogram/pages/aiask/index.wxml', ss: 'miniprogram/pages/aiask/index.wxss', px: 'miniprogram/pages/aiask/x1024_l6.js' };
let n = 0, bad = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
require('./load');   // 装 wx-server-sdk 桩的解析钩子（filetext 复用 ocr.js，ocr.js 要 require 云函数 SDK）
const rq = p => (p[0] === '.' ? require(path.join(R('cloudfunctions/ai'), p)) : require(p));   // 被测源码里的相对 require 落到云函数目录
const load = (src) => { const m = { exports: {} }; new Function('module', 'exports', 'require', src)(m, m.exports, rq); return m.exports; };

// ── 造样本 ──
function xlsxBuf(sheets, extra) {
  const wb = XLSX.utils.book_new();
  sheets.forEach(([nm, rows]) => XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), nm));
  return XLSX.write(wb, Object.assign({ type: 'buffer', bookType: 'xlsx' }, extra || {}));
}
function mkPdf(pages, opt) {   // pages: 每页一段 ASCII 文字；opt.flate 压缩内容流；opt.cjk 用 Type0+ToUnicode 写汉字
  opt = opt || {};
  const objs = []; const add = s => { objs.push(s); return objs.length; };
  const cat = add(''), pgs = add(''); const kids = [];
  let fontRef;
  if (opt.cjk) {
    const cmap = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /A def 1 begincodespacerange <0000> <FFFF> endcodespacerange 3 beginbfchar <0001> <4EA7> <0002> <54C1> <0003> <5438> endbfchar endcmap end end';
    const tu = add('<< /Length ' + cmap.length + ' >>\nstream\n' + cmap + '\nendstream');
    const cf = add('<< /Type /Font /Subtype /CIDFontType2 /BaseFont /X /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> >>');
    fontRef = add('<< /Type /Font /Subtype /Type0 /BaseFont /X /Encoding /Identity-H /DescendantFonts [' + cf + ' 0 R] /ToUnicode ' + tu + ' 0 R >>');
  } else fontRef = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>');
  pages.forEach(t => {
    const body = opt.cjk ? 'BT /F1 12 Tf 50 700 Td <000100020003> Tj ET' : 'BT /F1 12 Tf 50 700 Td (' + t + ') Tj ET';
    let st = Buffer.from(body, 'latin1'), flt = '';
    if (opt.flate) { st = zlib.deflateSync(st); flt = ' /Filter /FlateDecode'; }
    const c = add('<< /Length ' + st.length + flt + ' >>\nstream\n' + st.toString('latin1') + '\nendstream');
    kids.push(add('<< /Type /Page /Parent ' + pgs + ' 0 R /MediaBox [0 0 612 792] /Contents ' + c + ' 0 R /Resources << /Font << /F1 ' + fontRef + ' 0 R >> >> >>'));
  });
  objs[cat - 1] = '<< /Type /Catalog /Pages ' + pgs + ' 0 R >>';
  objs[pgs - 1] = '<< /Type /Pages /Count ' + kids.length + ' /Kids [' + kids.map(k => k + ' 0 R').join(' ') + '] >>';
  let out = '%PDF-1.4\n'; objs.forEach((s, i) => { out += (i + 1) + ' 0 obj\n' + s + '\nendobj\n'; });
  out += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R' + (opt.enc ? ' /Encrypt 99 0 R' : '') + ' >>\n%%EOF\n';
  return Buffer.from(out, 'latin1');
}

function suite(S) {
  const FT = load(S.ft);
  const X = (b, o) => FT.xlsxToText(b, Object.assign({ xlsx: XLSX }, o || {}));
  // 1 xlsx 正：多表读成文字
  const xb = xlsxBuf([['销售', [['品名', '吨数'], ['螺纹钢', 12.5]]], ['库存', [['规格', '余量'], ['32', 40]]]]);
  const a = X(xb);
  ok(a.ok && a.kind === 'xlsx' && a.pages === 2 && /工作表：销售/.test(a.text) && /螺纹钢 \| 12\.5/.test(a.text) && /工作表：库存/.test(a.text) && !a.truncated, '1 xlsx：两张表都读成文字，不截断');
  // 2 大小上限：给具体数字
  const big = Buffer.concat([xb, Buffer.alloc(FT.MAX_XLSX_BYTES + 100)]);
  const b = X(big);
  ok(!b.ok && /文件 5\.\d\d MB，超过上限 5 MB/.test(b.err), '2 xlsx 超 5 MB：报「文件 X.XX MB，超过上限 5 MB」具体数字');
  ok(X(xb).ok && FT.pdfToText(Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(FT.MAX_PDF_BYTES)])).err.indexOf('超过上限 10 MB') > 0, '3 反：未超限放行；PDF 上限 10 MB 同样报具体数字');
  // 4 截断
  const rows = []; for (let i = 0; i < 3000; i++) rows.push(['行' + i, '内容内容内容内容内容']);
  const t = X(xlsxBuf([['大表', rows]]));
  ok(t.ok && t.truncated && /【已截断：共 \d+ 字，只读了前 20000 字】/.test(t.text) && t.text.length < 20300, '4 超字数上限：截断并标「已截断」');
  ok(!a.truncated && a.text.indexOf('已截断') < 0, '5 反：没超限不带「已截断」');
  // 6 宏、公式、外链不读
  const wbm = XLSX.utils.book_new(); const ws = XLSX.utils.aoa_to_sheet([['合计', 0]]); ws.B1 = { t: 'n', v: 7, f: 'SUM(1+2)' }; XLSX.utils.book_append_sheet(wbm, ws, '表');
  const mb = XLSX.write(wbm, { type: 'buffer', bookType: 'xlsx' });
  const m = X(mb);
  ok(m.ok && /合计 \| 7/.test(m.text) && !/SUM\(/.test(m.text), '6 公式只读结果值 7，不读公式串');
  let seen = null; const spy = { read: (b, o) => { seen = o; return XLSX.read(b, o); }, utils: XLSX.utils };
  FT.xlsxToText(xb, { xlsx: spy });
  ok(seen && seen.bookVBA === false && seen.cellFormula === false && seen.sheetRows >= 1, '7 读取参数：bookVBA 关、cellFormula 关、限行数（不读宏）');
  // 8 压缩炸弹
  const nm = Buffer.from('xl/big.bin'), raw = Buffer.alloc(FT.MAX_UNZIP_BYTES + 1024 * 1024, 0), df = zlib.deflateRawSync(raw);
  const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(8, 8); lh.writeUInt32LE(df.length, 18); lh.writeUInt32LE(raw.length, 22); lh.writeUInt16LE(nm.length, 26);
  const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(8, 10); ch.writeUInt32LE(df.length, 20); ch.writeUInt32LE(raw.length, 24); ch.writeUInt16LE(nm.length, 28);
  const off = lh.length + nm.length + df.length, cdl = ch.length + nm.length;
  const ee = Buffer.alloc(22); ee.writeUInt32LE(0x06054b50, 0); ee.writeUInt16LE(1, 8); ee.writeUInt16LE(1, 10); ee.writeUInt32LE(cdl, 12); ee.writeUInt32LE(off, 16);
  const zb = Buffer.concat([lh, nm, df, ch, nm, ee]);
  const zr = X(zb);
  ok(zb.length < FT.MAX_XLSX_BYTES && !zr.ok && /展开后/.test(zr.err), '8 压缩炸弹：体积小但展开超 50 MB，直接拒');
  ok(!X(Buffer.from('not a zip at all, plain text')).ok && !X(Buffer.alloc(0)).ok, '9 非 xlsx、空内容：拒');
  // 10 pdf 正
  const p1 = FT.pdfToText(mkPdf(['Invoice 100 yuan', 'Second page']));
  ok(p1.ok && p1.pages === 2 && /【第 1 页】/.test(p1.text) && /Invoice 100 yuan/.test(p1.text) && /【第 2 页】/.test(p1.text), '10 PDF：按页读出文字，带页码');
  const p2 = FT.pdfToText(mkPdf(['Flate compressed text'], { flate: true }));
  ok(p2.ok && /Flate compressed text/.test(p2.text), '11 PDF：压缩流也能读');
  const p3 = FT.pdfToText(mkPdf(['x'], { cjk: true }));
  ok(p3.ok && /产品吸/.test(p3.text) || (p3.ok && p3.text.indexOf('产品吸') >= 0), '12 PDF：Type0＋ToUnicode 的汉字读成汉字');
  ok(!FT.pdfToText(mkPdf(['x'], { enc: true })).ok && /密码/.test(FT.pdfToText(mkPdf(['x'], { enc: true })).err), '13 反：加密 PDF 拒，说有密码');
  const sc = FT.pdfToText(mkPdf(['']));
  ok(!sc.ok && /扫描件/.test(sc.err), '14 反：没有文字的 PDF（扫描件）拒，引导拍照');
  ok(!FT.pdfToText(Buffer.from('hello world')).ok && FT.toText(Buffer.from('x'), 'a.docx').ok === false && FT.kindOf('c.docx') === 'docx' && FT.kindOf('A.PDF') === 'pdf' && FT.kindOf('b.xls') === '', '15 反：非 PDF、别的扩展名拒；扩展名不分大小写');
  const manyP = FT.pdfToText(mkPdf(Array.from({ length: 30 }, (_, i) => 'Page text number ' + i + ' ' + 'z'.repeat(1500))));
  ok(manyP.ok && manyP.truncated && manyP.readPages.length < 30 && /已截断/.test(manyP.text), '16 PDF 超字数：截断并标记，记下读到哪几页');

  // ── 服务端接线（静态）──
  const ix = S.ix;
  ok(/aiFile: *\['aifile\/'\]/.test(ix) && /readFile: *INTERNAL,/.test(ix), '17 上传目录只认 aifile/（带本人段）；readFile 仅内部五岗');
  ok(/fileOk\(fileID, UPLOAD_DIRS\.aiFile, me\)/.test(ix), '18 读文件前校验是本人刚传的（别人的 fileID 过不了）');
  ok(/d\.openid !== me\._openid/.test(ix) && /\^file_\[0-9a-f\]\{32\}\$/.test(ix), '19 fileRef 只认本人名下、格式严格');
  ok(/ALLOW[\s\S]{0,400}readFile/.test(ix) || /readFile: *INTERNAL,/.test(ix), '20 readFile 进名单');
  // 合并后（问088 L268＋L044）：文件文字默认作为 readFile 工具结果经 fileDoc: fileTool 送模型，AI_FILE_IN_USER=1 退回老写法时经 userQ（userOf）拼进问句；六处都带，且不许有不带文件的直拼问句
  const userLines = ix.split('\n').filter(l => /user: userQ \+ longTalk\(history, ctx\.m23\)/.test(l)), noFile = userLines.filter(l => !/fileDoc: fileTool/.test(l));
  // 2026-11-17 问1134 重钉：userQ0 现由 qModel（问197 回考 394e4c0cb：喂模型的问句过同一张错字表）而来，文件块照拼；问197 纠偏 2（ebefa89ff）加了第七处（递回混元重写 res7，带 fileDoc）；问1091-16 的 preroute 直取分支（PR.note）不带文件——该分支只在 !fileDoc 时才有计划（spine／pill 都有 !fileDoc，PR.pick 对 hasFile 返回 null）。口径只许更严：除这一处之外，每处送模型的 user 行必带 fileDoc: fileTool。
  // 2026-11-23 问1276：问1196-01（045273e9d）金额双跑去掉第二次混元，带文件的调模型处 7→6、userQ 拼问句行 8→7，仍钉死确切个数且仅 PR.note 一处不带文件
  ok((ix.match(/fileDoc: fileTool/g) || []).length === 6 && userLines.length === 7 && noFile.length === 1 && /PR\.note\(prp, got, preView\)/.test(noFile[0]) && /hasFile: !!fileDoc/.test(ix) && /if \(o\.off \|\| o\.hasFile\) return null;/.test(fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/ai/preroute.js'), 'utf8')) && (ix.match(/!fileDoc && me\.role !== 'guest' && require\('\.\/spine\.js'\)\.enabled\(\)/g) || []).length === 1 && /const qModel = require\('\.\/toolsel\.js'\)\.fix\(q, /.test(ix) && /const userQ0 = fileInUser \? require\('\.\/ragsrc\.js'\)\.userOf\(qModel, fileBlock\) : qModel;/.test(ix) && /const userQ = userQ0 \+ /.test(ix) && !/user: q \+ longTalk\(history/.test(ix) && /const fileTool = fileDoc && !fileInUser \?/.test(ix), '21 六处调模型都带文件文字（fileDoc 工具结果＋userQ 老写法，含问088 L141 金额双跑；2026-10-24 问088 L342 3a61c44e：userQ 由 userQ0 加指定类型尾注而来），无遗漏');
  ok(/tool: 'readFile'/.test(ix), '22 文件进 outs 作出处，回答里的数照常过核数');
  ok(/fileDoc\) *\{?[\s\S]{0,120}FAST|!fileDoc/.test(ix), '23 带文件时不走快答');
  // ── 前端（静态）──
  const AT = load(S.at);
  ok(AT.fileExt('对账.XLSX') === 'xlsx' && AT.fileExt('a.pdf') === 'pdf' && AT.fileExt('a.xls') === '' && AT.fileExt('') === '' && AT.fileExt(null) === '', '24 端上扩展名：xlsx／pdf 认，其余不认');
  ok(AT.fileTooBig(6 * 1048576, 'xlsx') === '文件 6.00 MB，超过上限 5 MB' && AT.fileTooBig(5 * 1048576, 'xlsx') === '' && AT.fileTooBig(11 * 1048576, 'pdf') === '文件 11.00 MB，超过上限 10 MB' && AT.fileTooBig(9 * 1048576, 'pdf') === '' && AT.fileTooBig(1, '') !== '', '25 端上大小：超限报具体数字、恰好上限放行、未知类型拒');
  ok(AT.fileSub({ pages: 12, truncated: false }) === '共 12 页' && AT.fileSub({ pages: 12, truncated: true }) === '共 12 页　已截断' && AT.fileSub({ pages: 0, truncated: true }) === '已截断' && AT.fileSub({}) === '', '26 文件卡副行：共 N 页、已截断');
  const js = S.js, wx = S.wx, ss = S.ss;
  ok(/upOk: \['boss', 'admin', 'keeper', 'purchase', 'sales'\]\.indexOf\(getRole\(\)\) >= 0/.test(js) && /if \(d\.upOk\) \{ if \(\(d\.snaps \|\| \[\]\)\.length\) \{ rows\.push\(\{ k: 'photo'[^\n]*\} rows\.push\(\{ k: 'file'/.test(S.px) && /k === 'file'\) \{ if \(!this\.data\.usedUp && !this\.data\.down\) this\.upOpen\(\)/.test(js) && /bindtap="plusOpen"/.test(wx), '27 ＋键只给内部五岗（其余岗位没有）');
  ok(/wx\.chooseMessageFile\(\{ count: 1, type: 'file', extension: \[k\]/.test(js) && /aiText\.fileTooBig\(f\.size, ext\)/.test(js), '28 选一个文件，先在端上核大小再传');
  ok(/AIU\.upPath\('aifile\/', ext\)/.test(js) && /askFull\('readFile'/.test(js), '29 传到 aifile/ 再让云函数读');
  ok(/this\.push\(\{ who: 'file'/.test(js) && /wx:elif="\{\{item\.who === 'file'\}\}"/.test(wx), '30 读好后文件卡进对话');
  ok(/req\.question && this\._fileRef && this\._fileRef\.ref\) \{ req = Object\.assign\(\{\}, req, \{ fileRef: this\._fileRef\.ref \}\); this\._fileRef = null;/.test(js), '31 下一问带 fileRef，发一次即清');
  ok(/data-k="photo"[^>]*bindtap="upPick"/.test(wx) && /data-k="xlsx"/.test(wx) && /data-k="pdf"/.test(wx) && /k === 'photo'\) \{ this\.snapOpen\(\)/.test(js), '32 抽屉三行：照片（走拍单据）、Excel、PDF');
  ok(/\.plusb\{[^}]*width:88rpx; height:88rpx/.test(ss) && /^\.me \.fcard\{[^}]*linear-gradient/m.test(ss) && !/^\.me \.fcard\{[^}]*background:#[0-9A-Fa-f]{3,6};/m.test(ss), '33 ＋键热区 88rpx；文件卡是染色玻璃，不是实心色块');
  // 2026-11-17 问1134 重钉：＋键在问088 L327（7b31760e1）改成无底、无玻璃的纯图标（.plusb background:none、.plusi 单色蒙版），没有可降级的玻璃，lite 专条随之去掉；判据改为「要么有 lite 专条，要么 ＋键的规则里没有 backdrop-filter／渐变底」，文件卡仍必须有 lite 专条。
  const plusRules = ss.split('\n').filter(l => /^\.plus[bi]\{/.test(l)).join('\n');
  ok((/\.page\.v8\.lite \.plusb/.test(ss) || (plusRules.length > 0 && /\.plusb\{[^}]*background:none/.test(plusRules) && !/backdrop-filter|gradient/.test(plusRules))) && /\.page\.v8\.lite \.me \.fcard/.test(ss), '34 降级帧（lite）有对应样式（＋键无玻璃可降；文件卡有 lite 专条）');
  ok(!/请(上传|选择)[^'"]*(格式|大小)/.test(wx), '35 界面不写说明性灰字');
}

(async () => {
  console.log('【d3190】P83-2 上传文件');
  const base = {}; Object.keys(SRC).forEach(k => base[k] = fs.readFileSync(R(SRC[k]), 'utf8'));
  suite(base);
  // 冻结区零差异
  // 2026-11-15 问1081-43：pages/wxtask 只容许问1017 两笔（b1a54d8ea、9361c6ecf）的那几行「出货单位」，见 lab/_wx1017.js；其余照旧零差异
  const dif = cp.spawnSync('git', ['diff', '--stat', '8190574a', '--', 'miniprogram/pages/millstock'], { cwd: R('.'), encoding: 'utf8' });
  // 2026-11-23 问1276：role.js 只容许问1184-02 裁定3（删寄存货页面与入口）那一行 T.custstock 的删除，其余零差异（ROLE_TABS 页签内容与顺序不动）
  const rd = cp.spawnSync('git', ['diff', '-U0', '8190574a', '--', 'miniprogram/utils/role.js'], { cwd: R('.'), encoding: 'utf8' });
  const rdLines = rd.stdout.split('\n').filter(l => /^[+-]/.test(l) && !/^(\+\+\+|---)/.test(l));
  const roleOk = rd.status === 0 && (rdLines.length === 0 || (rdLines.length === 1 && /^-\s+custstock: \{ path: '\/pages\/unitstock\/index'/.test(rdLines[0])));
  const difWx = cp.spawnSync('git', ['diff', '--stat', '8190574a', '--', 'miniprogram/pages/wxtask'], { cwd: R('.'), encoding: 'utf8' });
  ok(dif.status === 0 && dif.stdout.trim() === '' && roleOk && difWx.status === 0 && (difWx.stdout.trim() === '' || require('./_wx1017.js').only1017('8190574a')), '36 pages/wxtask、millstock、role.js 与基线零差异');
  ok(!/wxtask|millstock/.test(Object.keys(SRC).map(k => SRC[k]).join(' ')), '37 本件改动路径不含闻喜库');

  console.log('\n── 撤修反证（每条都应当出现 ❌）──');
  let allRed = true;
  const rev = (tag, key, from, to) => {
    const t = Object.assign({}, base);
    if (t[key].indexOf(from) < 0) { ok(false, '反证 ' + tag + ' 找不到原文'); allRed = false; return; }
    t[key] = t[key].split(from).join(to);
    const b0 = bad, n0 = n, log = console.log; console.log = () => {};
    try { suite(t); } catch (e) { bad++; } finally { console.log = log; }
    const red = bad > b0; bad = b0; n = n0;
    console.log('  ' + (red ? '❌(应红，已红) ' : '✅(未变红！反证失效) ') + tag); if (!red) allRed = false;
  };
  rev('去掉 xlsx 大小检查', 'ft', 'if (buf.length > max) return { ok: false, err: tooBig(buf.length, max) };\n  if (buf.length < 4', 'if (buf.length < 4');
  rev('去掉截断标记', 'ft', "acc += '\\n【已截断：共 '", "acc += '\\n【共 '");
  rev('打开宏读取', 'ft', 'bookVBA: false', 'bookVBA: true');
  rev('打开公式读取', 'ft', 'cellFormula: false', 'cellFormula: true');
  rev('去掉压缩炸弹检查', 'ft', 'if (us > MAX_UNZIP_BYTES)', 'if (false)');
  rev('放过加密 PDF', 'ft', "return { ok: false, err: 'PDF 有密码保护，读不了' };", 'void 0;');
  rev('上传目录放宽到 tmp/', 'ix', "aiFile: ['aifile/']", "aiFile: ['aifile/', 'tmp/']");
  rev('readFile 放给客户', 'ix', 'readFile:     INTERNAL,', "readFile:     INTERNAL.concat(['guest']),");
  rev('去掉本人名下校验', 'ix', 'd.openid !== me._openid', 'false');
  rev('端上大小改松', 'at', "5 * 1024 * 1024, pdf", "50 * 1024 * 1024, pdf");
  rev('＋键对所有人开放', 'px', 'if (d.upOk) { if ((d.snaps', 'if (true) { if ((d.snaps');
  rev('不清 fileRef', 'js', 'this._fileRef = null; }   // P83-2', '}   // P83-2');
  rev('文件卡改实心色', 'ss', '.me .fcard{ display:flex; align-items:center; max-width:560rpx; min-height:96rpx; padding:16rpx 24rpx; border-radius:24rpx; background:linear-gradient(180deg,rgba(169,198,243,.42),rgba(185,169,240,.28));', '.me .fcard{ display:flex; align-items:center; max-width:560rpx; min-height:96rpx; padding:16rpx 24rpx; border-radius:24rpx; background:#A9C6F3;');
  console.log('\n结果：' + (bad === 0 && allRed ? 'd3190 全绿，反证全红 ' : 'd3190 有未过项 ') + (n - bad) + '/' + n);
  process.exit(bad === 0 && allRed ? 0 : 1);
})();
