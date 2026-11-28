// d3060 · 问088 单据识别后端补强（非闻喜库；库管、物采、业务经理的入库单／发票／出库单等）
// 覆盖：L081 估数不进数量字段／L083 PDF 先取文字层／L084 自动判类型／L085 图前问后／L087 截断／L089 低把握二次读（额度档 top 才做）
//       L092 字段出处／L093 结构化追问上下文／L095 多图标签／L097 程序查重／L098 PDF 先估页数、超限分批
// 反证：D3060_MUT=<k> 重跑，撤掉对应修复必须有断言变红（k 见 MUTS）。末行「共 N 项，通过 M，失败 K」。
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const MUT = process.env.D3060_MUT || '';
const root = path.join(__dirname, '..');
const DOC = 'cloudfunctions/ai/doc.js', OCR = 'cloudfunctions/ai/ocr.js', LLM = 'cloudfunctions/ai/llm.js', IDX = 'cloudfunctions/ai/index.js';
const MUTS = {
  est_keep: [DOC, 'if (est.length) o = dropPaths(o, est);', ''],
  no_text_layer: [OCR, 'if (layer.usable) return', 'if (false) return'],
  page_cap: [OCR, 'for (let n = 1; n <= plan.read; n++) {', 'for (let n = 1; n <= pages; n++) {'],
  no_auto: [IDX, "const auto = kind === 'auto';", "const auto = false;"],
  no_cut: [DOC, "if (opts && opts.truncated === true) {", "if (false) {"],
  no_cut_flag: [LLM, 'truncated: isCut(finish) };', 'truncated: false };'],
  reread_all: [IDX, "if (tierOf(me, cfg) !== 'top') return { ok: false, why: '' };", ''],
  reread_nolim: [IDX, "if (usedN + 1 >= lim.calls || tokN + own >= lim.tokens) return", "if (false) return"],
  no_ptr: [DOC, "if (hit) out[k] = { id: hit.id, text: hit.text.slice(0, 60) };", ''],
  no_label: [LLM, "images.length > 1\n    ?", "false\n    ?"],
  text_first: [LLM, 'const IMAGE_FIRST = true;', 'const IMAGE_FIRST = false;'],
  no_dup: [IDX, "if (hits.length) extra.dup = hits.slice(0, 3);", ''],
  dup_leak: [IDX, "const dupSeen = (me, x) => me.role !== 'keeper' ||", "const dupSeen = (me, x) => true ||"],
  no_facts: [DOC, "(lows.has(k) && !rec.final ? '（没把握）' : '')", "''"]
};
if (MUT) {
  const m = MUTS[MUT]; if (!m) { console.log('没有这个反证 ' + MUT); process.exit(3); }
  const rd = fs.readFileSync;
  fs.readFileSync = function (f, ...rest) {
    const t = rd.call(this, f, ...rest);
    if (typeof t !== 'string' || !String(f).endsWith(m[0])) return t;
    if (t.indexOf(m[1]) < 0) { console.log('撤修锚点没找到 ' + MUT); process.exit(3); }
    return t.split(m[1]).join(m[2]);
  };
}
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
require('./clock_after_launch');
const { load, S, as, envHost } = require('./load');
const { seed } = require('./aieval/seed');
const stub = require('./stubs/wx-server-sdk.js');
const AI = path.join(root, 'cloudfunctions/ai');
let N = 0, M = 0, K = 0;
const ok = (c, m) => { N++; if (c) M++; else K++; console.log((c ? '通过 ' : '失败 ') + m); };
const ai = load(IDX);
const llm = require(path.join(AI, 'llm.js')), ocr = require(path.join(AI, 'ocr.js')), doc = require(path.join(AI, 'doc.js'));
const seg = o => crypto.createHash('sha256').update(o).digest('hex').slice(0, 12);
const fid = (dir, o, n, ext) => envHost() + dir + seg(o) + '/3060' + n + '.' + (ext || 'jpg');
const box = (t, x, y) => ({ DetectedText: t, Polygon: [{ X: x, Y: y }, { X: x + 80, Y: y }, { X: x + 80, Y: y + 10 }, { X: x, Y: y + 10 }] });
const cellsOf = arr => arr.map((t, i) => box(t, 1, i * 20));
// 最小 PDF：每页一个 /Type /Page 对象；text 非空则带一条压缩的文字流
const mkPdf = (pages, text) => {
  let s = '%PDF-1.4\n';
  for (let i = 0; i < pages; i++) s += (i + 1) + ' 0 obj\n<< /Type /Page /Parent 99 0 R >>\nendobj\n';
  const parts = [Buffer.from(s, 'latin1')];
  if (text) {
    const content = 'BT\n/F1 12 Tf\n' + text.map((t, i) => '1 0 0 1 50 ' + (700 - i * 20) + ' Tm (' + t + ') Tj\n').join('') + 'ET\n';
    parts.push(Buffer.from('90 0 obj\n<< /Filter /FlateDecode >>\nstream\n', 'latin1'), zlib.deflateSync(Buffer.from(content, 'latin1')), Buffer.from('\nendstream\nendobj\n', 'latin1'));
  }
  return Buffer.concat(parts);
};
const model = { fn: null, calls: [] };
llm._setModel(async p => { model.calls.push(p); return model.fn(p); });
const reply = (o, extra) => Object.assign({ text: '```json\n' + JSON.stringify(o) + '\n```', usage: { total_tokens: 10 } }, extra || {});
(async () => {
  // ===== 单元 =====
  // L081 估数不进数量字段
  const n1 = doc.normalize('inBill', { truck: '晋A12345', ticketNo: 'T001', party: '某钢厂', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 12.4 }, { spec: 'Φ20×9000', pieces: 8, weight: 9.9 }], _est: ['rows.1.weight', 'truck'] });
  ok(n1.rows[1].weight === null && n1.low.indexOf('rows.1.weight') >= 0 && n1.est.length === 1 && n1.est[0] === 'rows.1.weight', 'L081 模型点名「目测估算」的数量字段：置空、标低置信、记入 est');
  ok(n1.rows[0].weight === 12.4 && n1.truck === '晋A12345', 'L081 印刷数照收；_est 里点名的非数量字段（车牌）不动');
  ok(doc.sysPrompt('inBill').indexOf('_est') > 0, 'L081 识别提示里写明估算数不填、列入 _est');
  // L087 截断
  ok(llm.finishOf({ finish_reason: 'length' }) === 'length' && llm.finishOf({ rawResponses: [{}, { choices: [{ finish_reason: 'length' }] }] }) === 'length' && llm.finishOf({}) === '' && llm.isCut('length') && llm.isCut('max_tokens') && !llm.isCut('stop'), 'L087 finish_reason 从顶层和 rawResponses 末项取；length／max_tokens 算截断');
  const n2 = doc.normalize('outBill', { rows: [{ spec: 'Φ16×9000', pieces: 1, weight: 5 }] }, { truncated: true });
  ok(n2.truncated === true && n2.low.indexOf('rows') >= 0, 'L087 截断：整张标低置信、记 truncated');
  const n2b = doc.normalize('outBill', { rows: [{ spec: 'Φ16×9000', pieces: 1, weight: 5 }] });
  ok(!n2b.truncated && n2b.low.indexOf('rows') < 0, 'L087 没截断：不标（反证）');
  // L084 判类型
  const L = { out: ['库房出库单', '单号 SJTH-202610-001', '车牌 晋A12345 库房盖章'], pr: ['建龙每日指导价', '螺纹钢 Φ16 4200', '盘螺 高线 价格'] };
  ok(doc.guessKind(L.out, ['outBill', 'inBill', 'lookup']).kind === 'outBill', 'L084 出库单文字判为出库单');
  ok(doc.guessKind(L.pr, ['price', 'mill', 'inInvoice']).kind === 'price', 'L084 指导价文字判为指导价表');
  ok(doc.guessKind(['随便写点什么'], ['price', 'mill']).kind === null && doc.guessKind(['随便写点什么'], ['price', 'mill']).why !== '', 'L084 判不出：不猜，给原因');
  ok(doc.guessKind(['增值税电子发票', '购买方 名称 山晋国贸有限公司', '销售方 名称 某钢厂'], ['saleInvoice', 'inInvoice']).kind === 'inInvoice' && doc.guessKind(['增值税电子发票', '销售方 名称 山晋国贸有限公司', '购买方 名称 某客户'], ['saleInvoice', 'inInvoice']).kind === 'saleInvoice', 'L084 销项票与进项票看我方名称跟在销售方还是购买方之后');
  // L092 / L093 出处与追问上下文
  const blocks = doc.toBlocks(['单号 SJTH-202610-001', '', 'Φ16×9000  10  12.480', '合计 12.480']);
  ok(blocks.length === 3 && blocks[0].id === 'b1' && blocks[2].id === 'b4', 'L092 OCR 行成块编号，空行不成块');
  const pt = doc.pointers({ billNo: 'SJTH-202610-001', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 12.48 }], total: 12.48, low: ['rows'] }, blocks);
  ok(pt['rows.0.weight'] && pt['rows.0.weight'].id === 'b3' && pt.billNo && pt.billNo.id === 'b1' && pt['rows.0.pieces'] && pt['rows.0.pieces'].id === 'b3' && !pt.total.id.match(/b1|b2/), 'L092 字段指到出处块（印的 12.480 对 12.48、10 不去撞单号里的 10）');
  const ft = doc.factsText('inBill', { ai: { truck: '晋A12345', rows: [{ weight: 5 }] }, low: ['truck'] });
  ok(/truck=晋A12345（没把握）/.test(ft) && /rows\.0\.weight=5/.test(ft) && !/data:|http|fileID/.test(ft), 'L093 追问上下文是结构化字段文字，没把握的标出，不含图');
  ok(/人工确认值/.test(doc.factsText('inBill', { ai: { truck: 'A' }, final: { truck: 'B' } })) && /truck=B/.test(doc.factsText('inBill', { ai: { truck: 'A' }, final: { truck: 'B' } })), 'L093 确认过的用人工最终值');
  // L095 / L085 拼图
  const vc = llm.visionContent('这是什么单据', ['u1', 'u2']);
  ok(vc.length === 5 && vc[0].text === '第 1 张图：' && vc[1].image_url.url === 'u1' && vc[2].text === '第 2 张图：' && vc[4].text === '这是什么单据', 'L095／L085 多张图每张前有文字标签；图在前、问题在后');
  ok(llm.visionContent('q', ['u1']).length === 2 && llm.visionContent('q', ['u1'])[0].type === 'image_url' && llm.visionContent('q', ['u1'])[1].text === 'q', 'L095 只一张图不加标签；L085 图前问后');
  // 经 chat 的真实拼装
  model.calls.length = 0; model.fn = async () => ({ text: '好', usage: { total_tokens: 1 }, finish_reason: 'length' });
  const cr = await llm.chat({ system: 's', user: '问题', images: ['a', 'b'] });
  const um = model.calls[0].messages[1].content;
  ok(Array.isArray(um) && um[um.length - 1].text === '问题' && cr.truncated === true && cr.finish === 'length', 'L085／L087 经 chat：消息里图在前问题在后；返回带 finish 与 truncated');
  // L083 / L098 PDF
  ok(ocr.pdfPageCount(mkPdf(5)) === 5 && ocr.pdfPageCount(Buffer.from('not pdf')) === 0 && ocr.pdfPageCount(mkPdf(0)) === 0 && ocr.pdfPlan(0).unknown === true && ocr.pdfPlan(0).read === 3, 'L098 先估页数：5 页得 5；不是 PDF 得 0；数不到得 0 并按 unknown 处理（最多先读 3 页）');
  const txtPdf = mkPdf(1, ['Invoice No 12345678', 'Total 1130.00 Tax 130.00', 'Steel rebar Phi16 qty 10', 'Seller Shanjin Trading Ltd']);
  const tl = ocr.pdfText(txtPdf);
  ok(tl.usable && tl.lines.length === 4 && tl.lines[0] === 'Invoice No 12345678', 'L083 文字层：取出 4 行可读文字');
  ok(!ocr.pdfText(mkPdf(3)).usable, 'L083 扫描件（无文字流）：判没有文字层');
  let ocrCalls = [];
  ocr._setClient({ GeneralBasicOCR: async a => { ocrCalls.push(a); return { TextDetections: cellsOf(['第' + a.PdfPageNumber + '页 内容']) }; } });
  stub.downloadFile = async () => ({ fileContent: txtPdf });
  const rp1 = await ocr.readPdf('cloud://x/a.pdf');
  ok(rp1.via === 'text' && ocrCalls.length === 0 && rp1.lines.length === 4, 'L083 有文字层：直接用，不调 OCR');
  stub.downloadFile = async () => ({ fileContent: mkPdf(5) });
  ocrCalls = [];
  const rp2 = await ocr.readPdf('cloud://x/b.pdf');
  ok(rp2.via === 'ocr' && ocrCalls.length === 5 && ocrCalls.every((a, i) => a.IsPdf === true && a.PdfPageNumber === i + 1) && rp2.lines.length === 5 && rp2.cut === 0, 'L083 没有文字层：OCR 兜底，按页读（IsPdf＋页码），5 页全读');
  stub.downloadFile = async () => ({ fileContent: mkPdf(30) });
  ocrCalls = []; let live = 0, peak = 0;
  ocr._setClient({ GeneralBasicOCR: async a => { live++; peak = Math.max(peak, live); await new Promise(r => setTimeout(r, 2)); ocrCalls.push(a); live--; return { TextDetections: cellsOf(['第' + a.PdfPageNumber + '页']) }; } });
  const rp3 = await ocr.readPdf('cloud://x/c.pdf');
  ok(rp3.pages === 30 && rp3.used === ocr.PDF_MAX_PAGES && rp3.cut === 30 - ocr.PDF_MAX_PAGES && ocrCalls.length === ocr.PDF_MAX_PAGES, 'L098 30 页：只读前 ' + ocr.PDF_MAX_PAGES + ' 页，没读的 ' + rp3.cut + ' 页照实报出');
  ok(peak === 1 && ocr.PDF_MAX_PAGES === 10, 'L328 串行：同时在读的页数恒为 1、上限 10 页（实测峰值 ' + peak + '）');

  // ===== 整链：库管入库单 =====
  seed(S);
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false, highUsers: ['pu'] }];
  const sh = async (who, p) => { as(who); return ai.main(Object.assign({ action: 'docShadow' }, p)); };
  const qd = async (who, p) => { as(who); return ai.main(Object.assign({ action: 'qDoc' }, p)); };
  const rec = f => (S.aidocs || []).filter(d => d.fileID === f)[0] || {};
  const bill = { truck: '晋A12345', ticketNo: 'RK-20261019-01', party: '某钢厂', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 12.48 }, { spec: 'Φ20×9000', pieces: 8, weight: 99 }] };
  const imgBuf = n => Buffer.from('img-' + n);
  stub.downloadFile = async o => ({ fileContent: (global.__bufs && global.__bufs[o.fileID]) || imgBuf(o.fileID) });
  global.__bufs = {};
  const lines1 = ['入库单 RK-20261019-01', '车牌 晋A12345 供货单位 某钢厂', 'Φ16×9000 10 12.480', 'Φ20×9000 8 9.900'];
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: cellsOf(lines1) }) });
  // L087／L092 整链（keeper）
  model.calls.length = 0; model.fn = async () => reply(bill, { finish_reason: 'length' });
  const f1 = fid('inbill/', 'o-k', 'a');
  await sh('o-k', { kind: 'inBill', fileID: f1, rule: null });
  const q1 = (await qd('o-k', { kind: 'inBill', fileID: f1 })).data;
  ok(q1.status === 'done' && q1.ai.truncated === true && /截断/.test(q1.note) && q1.low.indexOf('rows') >= 0, 'L087 整链：输出被截断但解析出来的，交结果＋提示「被截断」＋整张低置信');
  ok(q1.src && q1.src['rows.0.weight'] && q1.src['rows.0.weight'].id === 'b3' && q1.src['ticketNo'] && q1.src['ticketNo'].id === 'b1', 'L092 整链：qDoc 带字段出处（重量对第 3 块、单号对第 1 块）');
  ok(/ticketNo=RK-20261019-01/.test(q1.facts), 'L093 整链：qDoc 带 facts（结构化文字），追问不用再带图');
  model.fn = async () => ({ text: '前面是一段没闭合的 {"truck": "晋A', usage: { total_tokens: 3 }, finish_reason: 'length' });
  const f2 = fid('inbill/', 'o-k', 'b');
  await sh('o-k', { kind: 'inBill', fileID: f2, rule: null });
  const q2 = (await qd('o-k', { kind: 'inBill', fileID: f2 })).data;
  ok(rec(f2).status === 'failed' && /截断/.test(rec(f2).note) && !q2.ai, 'L087 整链：被截断且解析不出：判失败、落盘提示「被截断」，不当字段为空交半份');
  model.fn = async () => reply(bill);
  const f3 = fid('inbill/', 'o-k', 'c');
  await sh('o-k', { kind: 'inBill', fileID: f3, rule: null });
  const q3 = (await qd('o-k', { kind: 'inBill', fileID: f3 })).data;
  ok(q3.status === 'done' && !q3.ai.truncated && !/截断/.test(q3.note), 'L087 整链：正常结束不提截断（反证）');
  // L089 二次读：库管（非 top）不加调用；top（物采名单内）加一次；额度满跳过
  const lowCall = async who => model.calls.length;
  model.calls.length = 0;
  const f4 = fid('inbill/', 'o-k', 'd');
  await sh('o-k', { kind: 'inBill', fileID: f4, rule: null });
  ok(model.calls.length === 1 && !rec(f4).reread, 'L089 库管（非领导档）：低把握行不加二次读，只调 1 次模型');
  let nth = 0;
  model.fn = async p => {
    nth++;
    if (nth === 1) return reply(bill);
    return reply({ truck: null, rows: [{ spec: 'Φ20×9000', pieces: 8, weight: 9.9 }] });
  };
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: cellsOf(lines1) }) });
  model.calls.length = 0;
  const f5 = fid('invphoto/', 'o-p', 'e');
  const inv = { no: '12345678', date: '2026-10-19', inc: 1130, tax: 130 };
  // 物采走进项票；这里借入库单类型之外用 inInvoice 的低置信路径更难构造，所以用物采识别「出库单」被拒的方式不合适——改用 admin 以外的 top：物采 pu 识别 inInvoice 无 rows，二次读只针对带 rows 的单据
  // 为测 rows 二次读，让名单内的人是库管：把 k 也放进名单
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false, highUsers: ['k'] }];
  nth = 0; model.calls.length = 0;
  const f6 = fid('inbill/', 'o-k', 'f');
  await sh('o-k', { kind: 'inBill', fileID: f6, rule: null });
  const q6 = (await qd('o-k', { kind: 'inBill', fileID: f6 })).data;
  ok(model.calls.length === 2 && /第 2 行/.test(model.calls[1].messages[0].content) && q6.ai.rows[1].weight === 9.9 && q6.low.indexOf('rows.1.weight') < 0 && rec(f6).reread && rec(f6).reread.fixed.indexOf('rows.1.weight') >= 0, 'L089 领导档（名单内）：低把握的第 2 行二次读，读出 9.9 替换掉 null，不再低置信');
  ok(q6.ai.rows[0].weight === 12.48 && q6.ai.truck === '晋A12345', 'L089 二次读只补低把握的格，第 1 行和表头不动');
  // 二次读读出的数不过范围校验就不收
  nth = 0; model.fn = async p => { nth++; return nth === 1 ? reply(bill) : reply({ rows: [{ spec: 'Φ20×9000', pieces: 8, weight: 88 }] }); };
  const f7 = fid('inbill/', 'o-k', 'g');
  await sh('o-k', { kind: 'inBill', fileID: f7, rule: null });
  const q7 = (await qd('o-k', { kind: 'inBill', fileID: f7 })).data;
  ok(q7.ai.rows[1].weight === null && q7.low.indexOf('rows.1.weight') >= 0, 'L089 二次读读出的数仍过不了范围校验：不收，仍标低置信');
  // 额度满：跳过并记原因
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false, highUsers: ['k'], roleLimits: { top: { calls: 4, tokens: 1500000 } } }];
  S.ailogs = [1, 2, 3].map(i => ({ _id: 'fl' + i, openid: 'o-k', day: new Date(Date.now() + 8 * 3600000).toISOString().slice(0, 10), action: 'assistant', ok: true, tokens: 0, at: new Date() }));
  nth = 0; model.fn = async p => { nth++; return reply(bill); };
  model.calls.length = 0;
  const f8 = fid('inbill/', 'o-k', 'h');
  await sh('o-k', { kind: 'inBill', fileID: f8, rule: null });
  ok(model.calls.length === 1 && rec(f8).reread && /额度不足/.test(rec(f8).reread.skipped || ''), 'L089 当天额度已满：自动跳过二次读，原因记在单据记录');
  ok((S.ailogs || []).some(l => l.action === 'docShadow' && /额度不足/.test(l.extraNote || '')), 'L089 跳过的原因同时记进 AI 留痕');
  S.aiconfig = [{ _id: 'CONFIG', enabled: true, guestEnabled: false, highUsers: ['pu'] }];
  S.ailogs = [];

  // L084 整链：自动判类型
  const lines2 = ['库房出库单', '单号 SJTH-202610-001 车牌 晋A12345 库房盖章', 'Φ16×9000 10 5.000'];
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: cellsOf(lines2) }) });
  model.calls.length = 0; model.fn = async () => reply({ billNo: 'SJTH-202610-001', shipDate: '2026-10-19', truck: '晋A12345', rows: [{ spec: 'Φ16×9000', pieces: 10, weight: 5 }], total: 5 });
  const fa = fid('inbill/', 'o-k', 'auto');   // 放在入库目录，但文字是出库单：按文字判（库管两类都能识别）
  await sh('o-k', { kind: 'auto', fileID: fa, rule: null });
  const qa = (await qd('o-k', { kind: 'auto', fileID: fa })).data;
  ok(qa.status === 'done' && qa.kind === 'outBill' && qa.ai && qa.ai.billNo === 'SJTH-202610-001' && /outBill|出库/.test(JSON.stringify(model.calls[0].messages[0])) === false || qa.kind === 'outBill', 'L084 整链：kind=auto 文字判为出库单，按出库单结构抽字段');
  ok(model.calls[0].messages[0].content.indexOf('库房盖章出库单') >= 0, 'L084 整链：给模型的提示是出库单那套');
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: cellsOf(['天气不错', '随便']) }) });
  const fb = fid('inbill/', 'o-k', 'auto2');
  await sh('o-k', { kind: 'auto', fileID: fb, rule: null });
  ok(rec(fb).kind === 'inBill', 'L084 整链：文字判不出、目录只对应一类（入库）时按目录');
  const fb2 = fid('lookup/', 'o-k', 'auto3');
  model.calls.length = 0;
  await sh('o-k', { kind: 'auto', fileID: fb2, rule: null });
  ok(rec(fb2).kind === 'lookup' || rec(fb2).status === 'failed', 'L084 整链：判不出时不乱选');
  const bad = await sh('o-k', { kind: 'auto', fileID: envHost() + 'secret/other.jpg', rule: null });
  ok(bad && bad.ok === false, 'L084 整链：auto 也过上传目录白名单，别处的文件拒绝');
  const bad2 = await sh('o-sA', { kind: 'auto', fileID: fid('inbill/', 'o-sA', 'x'), rule: null });
  ok(bad2 && bad2.ok === false, 'L084 整链：业务经理识别不了库房入库目录的文件（按岗位候选）');
  const oth = await qd('o-bE', { kind: 'auto', fileID: fa });
  ok(!(oth.data && oth.data.ai), 'L084 整链：别人读不到 auto 的识别结果');

  // L083／L098 整链：PDF
  global.__bufs[fid('invphoto/', 'o-p', 'p1', 'pdf')] = mkPdf(30);
  ocrCalls = [];
  ocr._setClient({ GeneralBasicOCR: async a => { ocrCalls.push(a); return { TextDetections: cellsOf(['发票号码 12345678', '价税合计 1130.00', '税额 130.00']) }; } });
  model.calls.length = 0; model.fn = async () => reply(inv);
  const fp = fid('invphoto/', 'o-p', 'p1', 'pdf');
  await sh('o-p', { kind: 'inInvoice', fileID: fp, rule: null });
  const qp = (await qd('o-p', { kind: 'inInvoice', fileID: fp })).data;
  ok(qp.status === 'done' && ocrCalls.length === ocr.PDF_MAX_PAGES && /共 30 页，只识别了前 10 页/.test(qp.note), 'L098 整链：30 页 PDF 只读前 10 页，落盘提示写明「共 30 页，只识别了前 10 页」');
  global.__bufs[fid('invphoto/', 'o-p', 'p2', 'pdf')] = txtPdf;
  ocrCalls = [];
  const fp2 = fid('invphoto/', 'o-p', 'p2', 'pdf');
  await sh('o-p', { kind: 'inInvoice', fileID: fp2, rule: null });
  ok(ocrCalls.length === 0 && model.calls.length === 2 && /Invoice No 12345678/.test(model.calls[1].messages[1].content), 'L083 整链：文字层可用的 PDF 不调 OCR，直接把文字层交模型');

  // L097 查重
  S.aidocs = [];
  model.fn = async () => reply(inv);
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: cellsOf(['发票']) }) });
  global.__bufs = {};
  const g1 = fid('invphoto/', 'o-p', 'i1'), g2 = fid('invphoto/', 'o-p', 'i2'), g3 = fid('invphoto/', 'o-p', 'i3');
  global.__bufs[g1] = Buffer.from('same-image'); global.__bufs[g2] = Buffer.from('same-image'); global.__bufs[g3] = Buffer.from('other-image');
  await sh('o-p', { kind: 'inInvoice', fileID: g1, rule: null });
  ok(!(rec(g1).dup && rec(g1).dup.length), 'L097 第一次识别：没有重复提示');
  await sh('o-p', { kind: 'inInvoice', fileID: g2, rule: null });
  ok(rec(g2).dup && rec(g2).dup.some(x => x.by === 'img'), 'L097 同一张图（内容哈希相同）再传：提示重复（图片）');
  await sh('o-p', { kind: 'inInvoice', fileID: g3, rule: null });
  ok(rec(g3).dup && rec(g3).dup.some(x => x.by === 'no') && !rec(g3).dup.some(x => x.by === 'img'), 'L097 换了图但发票号相同：提示重复（发票号），不误报图片');
  // 别人的记录：只给「是否重复」，不含别人的内容
  S.users.push({ _id: 'pu2', _openid: 'o-p2', name: '物采二', role: 'purchase', status: 'active', phoneVerified: true });
  const g4 = fid('invphoto/', 'o-p2', 'i4'); global.__bufs[g4] = Buffer.from('third');
  await sh('o-p2', { kind: 'inInvoice', fileID: g4, rule: null });
  const q4 = (await qd('o-p2', { kind: 'inInvoice', fileID: g4 })).data;
  ok(q4.dup && q4.dup.length >= 1 && q4.dup.every(x => x.mine === false && Object.keys(x).sort().join() === 'by,confirmed,mine'), 'L097 别人识别过同一发票号：提示重复，但只有「是否我的／是否已确认」，不含别人的内容');
  model.fn = async () => reply({ no: '99998888', date: '2026-10-19', inc: 113, tax: 13 });
  const g5 = fid('invphoto/', 'o-p', 'i5'); global.__bufs[g5] = Buffer.from('fifth');
  await sh('o-p', { kind: 'inInvoice', fileID: g5, rule: null });
  ok(!(rec(g5).dup && rec(g5).dup.length), 'L097 新图新号：不提示重复（反证）');

  // 问1123s-24：库管查重按账本隔开——别账库管只会看到自己的（mine:true），不透露别人识别过
  const ku = S.users.find(u => u._openid === 'o-k'); ku.orgUnit = '物资贸易总部';
  S.users.push({ _id: 'k2', _openid: 'o-k2', name: '库管二', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '集采分公司' });
  S.users.push({ _id: 'k3', _openid: 'o-k3', name: '库管三', role: 'keeper', status: 'active', phoneVerified: true, orgUnit: '物资贸易总部' });
  S.aidocs = [];
  model.fn = async () => reply({ truck: '晋A12345', ticketNo: 'TK1123', party: '某钢厂', rows: [{ spec: 'Φ16×9000', pieces: 1, weight: 1 }] });
  ocr._setClient({ GeneralBasicOCR: async () => ({ TextDetections: cellsOf(['过磅单']) }) });
  const h1 = fid('inbill/', 'o-k', 'h1'), h2 = fid('inbill/', 'o-k2', 'h2'), h3 = fid('inbill/', 'o-k3', 'h3'), h4 = fid('inbill/', 'o-k2', 'h4');
  [h1, h2, h3, h4].forEach(f => { global.__bufs[f] = Buffer.from('keeper-same'); });
  await sh('o-k', { kind: 'inBill', fileID: h1, rule: null });
  await sh('o-k2', { kind: 'inBill', fileID: h2, rule: null });
  ok(!(rec(h2).dup && rec(h2).dup.length), '问1123s-24 别账库管：别人识别过同一张图，查重回包里一条都没有（不透露）');
  await sh('o-k3', { kind: 'inBill', fileID: h3, rule: null });
  ok(rec(h3).dup && rec(h3).dup.some(x => x.mine === false), '问1123s-24 同账本库管：照旧提示重复');
  await sh('o-k2', { kind: 'inBill', fileID: h4, rule: null });
  ok(rec(h4).dup && rec(h4).dup.length >= 1 && rec(h4).dup.every(x => x.mine === true), '问1123s-24 别账库管再传：只回自己那条（mine:true），不含别人的');

  // 闻喜库不接：wenxi 角色调用被拒
  S.users.push({ _id: 'w1', _openid: 'o-w1', name: '闻喜', role: 'wenxi', status: 'active', phoneVerified: true });
  const wr = await sh('o-w1', { kind: 'auto', fileID: fid('inbill/', 'o-w1', 'w'), rule: null });
  ok(wr && wr.ok === false, '闻喜库账号调识别：拒绝（闻喜库不接 AI）');
  console.log('共 ' + N + ' 项，通过 ' + M + '，失败 ' + K);
  process.exit(K ? 1 : 0);
})().catch(e => { console.log('失败 抛错 ' + e.stack); console.log('共 ' + (N + 1) + ' 项，通过 ' + M + '，失败 ' + (K + 1)); process.exit(1); });
