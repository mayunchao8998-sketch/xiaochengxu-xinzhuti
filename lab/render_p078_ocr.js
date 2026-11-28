// 问044/078/079 落地渲染：真页面方法驱动 → 真 wxml/wxss 展开 → html。用法：node lab/render_p078_ocr.js <输出目录>
// 照片位用纸面示意图（data URI），其余照真数据。仅供对照出图，不进演练。
const fs = require('fs'), path = require('path');
process.env.UNITSTOCK_LEGACY_NEW = '1';
const OUT = process.argv[2]; fs.mkdirSync(OUT, { recursive: true });
const log0 = console.log; console.log = () => {};
const { pageHtml } = require('./e5b_expand'); const { mkPage } = require('./mpload');
console.log = log0;
const PAPER = process.env.P078_PAPER || '';
const me = { _openid: 'o-k', name: '库管', role: 'keeper', status: 'active', orgUnit: '公司领导' };
const mk = (r, extra) => mkPage(r + '.js', Object.assign({ me, call: async () => ({}), modal() {}, alert() {} }, extra || {}));
const wait = ms => new Promise(r => setTimeout(r, ms));
const W = (n, route, data) => fs.writeFileSync(path.join(OUT, n + '.html'), pageHtml(route, data, true));
(async () => {
  // ---- 入库页 ----
  const addBase = async () => { const p = mk('pages/add/index'); try { p.onLoad && p.onLoad({ mode: 'in' }); } catch (e) {} await wait(50);
    Object.assign(p.data, { showForm: true, modKey: '', mode: 'in', isSalesView: false, fromSettle: false, canIn: true, photos: [PAPER, PAPER] }); return p; };
  let p = await addBase(); W('add1', 'pages/add/index', p.data);                          // 问044-1 入口
  p = await addBase(); Object.assign(p.data, { ocrSt: 'run', ocrTitle: '识别中', ocrThumb: '', ocr: {}, ocrCnt: {} }); W('add9', 'pages/add/index', p.data);   // 9 识别中（无图图标）
  p = await addBase();
  p.ocrApply({ fileID: 'f1', ai: { truck: '晋MA8392', ticketNo: 'SJRK-202610-017', party: '建龙钢铁', rows: [{ spec: 'Φ25×12000', pieces: 208, weight: 12.48 }, { spec: 'Φ20×9000', pieces: 160, weight: 7.89 }] }, low: ['rows.0.weight', 'rows.1.pieces'] });
  await wait(60); p.data.ocrThumb = PAPER; W('add10', 'pages/add/index', p.data);           // 10 回填待核对（有图）
  p._ocrEdit && p._ocrEdit('rows.0.weight', '12.840'); await wait(60); W('add5', 'pages/add/index', p.data);   // 5 人改后
  p = await addBase();
  p.ocrApply({ fileID: 'f2', ai: { truck: '晋MA8392', blur: ['ticketNo'], rows: [] }, low: [] });
  await wait(60); p.data.ocrSt = 'fail'; p.data.ocrTitle = '只认出车牌'; W('add11', 'pages/add/index', p.data);   // 11 失败
  // ---- 详情（出库单识别）----
  const detBase = async () => { const q = mk('pages/detail/index');
    Object.assign(q.data, { ready: true, aiPlates: [], showMore: true, dtAll: true, error: '', o: { isSale: true, wbDone: false, saleSettled: false, items: [], cars: [] }, canUploadWb: true, wbOpen: true, wbCars: [{ truck: '晋MA8392', files: [] }], wbNo: 'SJTH-202610-031', wbFile: '', wbRows: [{ spec: 'Φ25×12000', disp: 'Φ25×12000', planW: '12.500', wText: '12.480' }], wbW: '12.480' }); return q; };
  let q = await detBase(); Object.assign(q.data, { ocrSt: 'run', ocrTitle: '识别中', ocrThumb: '', ocr: {}, ocrCnt: {} }); W('det2', 'pages/detail/index', q.data);   // 2 识别中
  q = await detBase(); try { q._ocrWb({ billNo: 'SJTH-202610-031', truck: '晋MA8392', rows: [{ spec: 'Φ25×12000', weight: 12.48 }], sum: 12.48, sumOk: false }, null); } catch (e) { console.error('ocrWb', e.message); }
  await wait(60); q.data.ocrThumb = PAPER;
  Object.assign(q.data, { cfShow: true, cfFile: 'f3', cfFields: [{ key: 'truck', label: '车牌', value: '晋MA8392', seen: true }, { key: 'no', label: '单据编号', value: 'SJTH-202610-031', seen: true }, { key: 'w1', label: 'Φ25 实发吨数', value: '12.480', seen: false, low: true }] });
  W('det3', 'pages/detail/index', q.data);        // 3 回填
  q = await detBase(); Object.assign(q.data, { ocrSt: 'fail', ocrTitle: '只认出车牌', ocrThumb: '', ocr: {}, ocrCnt: {} }); W('det4', 'pages/detail/index', q.data);   // 4 失败
  // ---- 同类 ----
  p = mk('pages/plan/index'); try { p.onLoad && p.onLoad({}); } catch (e) {} await wait(50);
  Object.assign(p.data, { isSalesRole: true, isStaff: true, inbox: [{ _id: 'a1', customerName: '太原鑫源贸易', schemeCode: 'A2', meta: 'Φ25 × 12000　10-18', w: '24.360', payProof: [PAPER, PAPER, 'P3'] }], imgErr: { 'i0_2': true } }); W('s_plan', 'pages/plan/index', p.data);
  p = mk('pages/plan/index'); try { p.onLoad && p.onLoad({}); } catch (e) {} await wait(50);
  try { p.setMode({ currentTarget: { dataset: { m: 'single' } } }); } catch (e) {} await wait(80);
  Object.assign(p.data, { isSalesRole: false, isStaff: false, inbox: [], payProofs: [PAPER, PAPER, 'P3'], payUploading: false, imgErr: { p2: true } }); W('s_pay', 'pages/plan/index', p.data);
  const ih = { data: { show: true, lite: false, idx: 0, left: 2, sub: '第 1 张', rows: [{ disp: 'Φ25×12000', pieces: '208', wText: '12.480' }, { disp: 'Φ20×9000', pieces: '160', wText: '7.890' }], from: '建龙钢铁', ticketNo: 'SJRK-202610-017', photos: [PAPER, PAPER, 'P3'], dropping: false, reason: '', busy: false, err: '' } };
  W('s_ihs', 'pages/add-tool/sheets/inbound-hold-sheet/index', ih.data);
  q = mk('pages/detail/index'); Object.assign(q.data, { ready: true, aiPlates: [], showMore: true, dtAll: true, error: '', o: { isSale: true, voided: false, ourLogi: true, isPickup: false, modeText: '我方物流', wbDone: false, saleSettled: false, items: [], cars: [] },
    carCars: [{ truck: '晋MA8392', head: PAPER, tail: PAPER, unload: '', tracks: [PAPER, 'P2', 'P3'] }], canCarMedia: true, hasTracks: true, badImg: { P3: true } }); W('s_det', 'pages/detail/index', q.data);
  // ---- 问044-6 出库详情入口行 / 7 进项发票半屏 / 8 窄屏核对弹层 ----
  q = await detBase(); W('det6', 'pages/detail/index', q.data);
  const iv = mk('pages/add-tool/sheets/invoice-sheet/index'); Object.assign(iv.data, { show: true, canWrite: true, fileName: '建龙进项发票-202610.zip', error: '', loading: false,
    head: { subject: '建龙钢铁进项发票', period: '2026-10-15', invCount: 1, pdfCount: 1, totalInc: '48,620.50' },
    checks: { internalOk: true, noMatch: false, batchOk: true, diffCount: 0, invInc: '48,620.50', stInc: '48,620.50', dInc: 0, dIncText: '0.00', lineVsMeta: '0.00' },
    invoices: [{ no: '24142000000318', date: '2026-10-15', tax: '5,593.64', inc: '48,620.50', taxn: 5593.64 }], rows: [], showRows: false, noSettleData: false, unsettled: 0, verdict: 'ok', applying: false, applied: null, lite: false });
  try { iv.methods.ocrApply.call(iv, { fileID: 'f7', ai: { no: '24142000000318', date: '2026-10-15', inc: '48620.50', tax: '5593.64' }, low: ['inc', 'tax'] }); } catch (e) { console.error('ocrApply7', e.message); }
  await wait(60); iv.data.ocrThumb = PAPER; W('inv7', 'pages/add-tool/sheets/invoice-sheet/index', iv.data);
  q = await detBase();
  try { q._ocrWb({ billNo: 'SJTH-202610-031', truck: '晋MA8392', rows: [{ spec: 'Φ25×12000', weight: 12.48 }], sum: 12.48, sumOk: false }, null); } catch (e) {}
  await wait(60); q.data.ocrThumb = PAPER;
  Object.assign(q.data, { cfShow: true, cfFile: 'f8', cfFields: [{ key: 'truck', label: '车牌', value: '晋MA8392', seen: true }, { key: 'no', label: '单据编号', value: 'SJTH-202610-031', seen: true }, { key: 'w1', label: 'Φ25 实发吨数', value: '12.480', seen: false, low: true }] });
  W('det8', 'pages/detail/index', q.data);
  console.log('ok'); process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
// 后处理：blank gif 换纸面示意图（add/det 全换；同类图只换前 N 张，其余保留加载态）
(function () {
  if (!PAPER) return;
  const GIF = 'src="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=="';
  const keep = { s_plan: 2, s_pay: 2, s_ihs: 2, s_det: 3 };
  process.on('exit', () => {
    for (const f of fs.readdirSync(OUT).filter(x => x.endsWith('.html'))) {
      const n = f.slice(0, -5); const lim = keep[n] === undefined ? 1e9 : keep[n];
      const parts = fs.readFileSync(path.join(OUT, f), 'utf8').split(GIF);
      let s = parts[0]; for (let i = 1; i < parts.length; i++) s += (i <= lim ? 'src="' + PAPER + '"' : GIF) + parts[i];
      fs.writeFileSync(path.join(OUT, f), s);
    }
  });
})();
