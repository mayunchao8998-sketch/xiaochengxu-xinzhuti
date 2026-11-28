// d803 · 2026-10-04 X-03（G-04）：库管传库房盖章出库单——识别只预填、人工确认后才上传
// 真本 pages/planexport：拍照→识别预填→提示（合计对不上/没合计行/规格对不上/只认出几行）→点「确认上传」才发；
// 识别本身不触发提交；没拍照/有行没填吨数不能传；识别失败不挡手工填。伪造识别结果，本地桩，样本 FAKE_ 前缀，不连线上
const { mkPage } = require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const flush = () => new Promise(r => setTimeout(r, 30));
(async () => {
  console.log('\n【d803】X-03 库管出库单：识别预填后人工确认');
  const calls = []; let modals = [], toasts = [], ocr = null, ocrFail = false;
  const handlers = { me: { _id: 'u-k', openid: 'o-k', role: 'keeper', name: 'FAKE_库管' },
    call: async (a, d) => { calls.push({ a, d }); if (a === 'uploadWarehouseBill') return { totalWeight: 10, wFix: [] }; return {}; },
    modal: o => { modals.push(o); } , alert() {}, askNotice: async () => true };
  global.wx.setStorageSync('user_role', 'keeper');
  global.wx.showToast = o => toasts.push(o.title);
  global.wx.chooseMedia = o => o.success({ tempFiles: [{ tempFilePath: 'FAKE_tmp.jpg' }] });
  global.wx.cloud.uploadFile = async () => ({ fileID: 'cloud://FAKE_outbill.jpg' });
  global.wx.cloud.callFunction = async () => { if (ocrFail) throw { errMsg: 'FAKE_timeout' }; return { result: ocr }; };
  const pg = mkPage('pages/planexport/index.js', handlers);
  pg.getTabBar = () => ({ setData() {}, refresh() {} });
  const P = { _id: 'p1', orderId: 'O1', code: 'FAKE_C1', wbRows: [
    { spec: 'Φ16×9000', disp: 'Φ16', planW: 5, wText: '5.000', pcText: '' }, { spec: 'Φ20×9000', disp: 'Φ20', planW: 5, wText: '5.000', pcText: '' }] };
  pg.setData({ list: [P] });
  const open = () => { pg.setData({ wbOpen: '' }); pg.openWb({ currentTarget: { dataset: { i: 0 } } }); calls.length = 0; modals = []; toasts = []; };
  const scan = async () => { pg.scanWb(); await flush(); await flush(); };
  const up = () => pg.doUploadWb({ currentTarget: { dataset: { i: 0 } } });
  const bill = (o) => Object.assign({ billNo: 'FAKE_No1', shipDate: '2026-10-03', truck: '', total: 10, sum: 10, sumOk: true,
    rows: [{ spec: 'Φ16×9000', weight: 4.2, pieces: 3 }, { spec: 'Φ20×9000', weight: 5.8, pieces: 4 }] }, o || {});

  open(); ocr = { ok: true, bill: bill() }; await scan();
  let d = pg.data;
  ok(d.wbRows[0].wText === '4.200' && d.wbRows[1].wText === '5.800' && d.wbRows[0].pcText === '3', '识别后吨数、件数预填到每个规格行');
  ok(d.wbNo === 'FAKE_No1' && d.wbDate === '2026-10-03' && d.wbFile === 'cloud://FAKE_outbill.jpg', '单号、日期、原图一并带上');
  ok(d.wbTip === '' && !calls.some(c => c.a === 'uploadWarehouseBill'), '全部对上无提示；识别完没有任何上传/提交调用');
  up(); ok(modals.length === 1 && /实发合计 10\.000 吨/.test(modals[0].content) && !calls.length, '点上传先弹确认框（写明实发合计），没点确认前不发');
  modals[0].success({ confirm: false }); await flush(); ok(!calls.length, '确认框点取消：不发');
  modals[0].success({ confirm: true }); await flush();
  const u = calls.find(c => c.a === 'uploadWarehouseBill');
  ok(u && u.d.id === 'O1' && u.d.rows.length === 2 && u.d.rows[0].weight === 4.2 && u.d.files[0] === 'cloud://FAKE_outbill.jpg' && u.d.ocr.length === 2, '点确认才发 uploadWarehouseBill：带人核后的行与识别原文');

  open(); ocr = { ok: true, bill: bill({ sumOk: false, total: 12, sum: 10 }) }; await scan();
  ok(/单上合计 12 吨，明细加起来是 10 吨，两个数对不上/.test(pg.data.wbTip), '合计对不上：提示两个数');
  open(); ocr = { ok: true, bill: bill({ sumOk: undefined, noTotal: true }) }; await scan();
  ok(/没找到合计行/.test(pg.data.wbTip) && /10 吨/.test(pg.data.wbTip), '没认出合计行：明说没法自核，让人自己加');
  open(); ocr = { ok: true, bill: bill({ rows: [{ spec: 'Φ99×9000', weight: 3 }] }) }; await scan();
  ok(/对不上，请照纸手工填/.test(pg.data.wbTip) && pg.data.wbRows[0].wText === '5.000', '规格全对不上：提示手工填，原值不覆盖');
  open(); ocr = { ok: true, bill: bill({ rows: [{ spec: 'Φ16×9000', weight: 4, pieces: 1 }] }) }; await scan();
  ok(/只认出 1 行/.test(pg.data.wbTip) && pg.data.wbRows[1].wText === '5.000', '只认出一行：提示只认出 1 行，另一行不覆盖');
  open(); ocr = { ok: true, bill: bill({ rows: [{ spec: 'Φ16×9000', weight: 1, pieces: 1 }, { spec: 'Φ16×9000', weight: 2.5, pieces: 2 }, { spec: 'Φ20×9000', weight: 6.5 }] }) }; await scan();
  ok(pg.data.wbRows[0].wText === '3.500' && pg.data.wbRows[0].pcText === '3', '同规格两行识别：累加不覆盖');

  open(); ocr = { ok: false, msg: 'FAKE_没认出来' }; await scan();
  ok(pg.data.wbTip === 'FAKE_没认出来' && pg.data.wbBusy === false, '识别不成功：给提示、解除忙，仍可手工填');
  open(); ocrFail = true; await scan(); ocrFail = false;
  ok(/识别失败.*可以直接手工填/.test(pg.data.wbTip) && pg.data.wbBusy === false, '识别接口报错：提示手工填，不卡死');
  up(); ok(modals.length === 1, '识别失败后（已有原图）手工填数照样能走到确认框');

  open(); up(); ok(toasts.includes('先把库房出库单拍上来') && !modals.length && !calls.length, '没拍照直接点上传：拦，提示先拍');
  pg.setData({ wbFile: 'cloud://FAKE_x.jpg' }); pg.data.wbRows[0].wText = ''; toasts = []; up();
  ok(toasts.some(t => /未填吨数/.test(t)) && !modals.length, '有一行没填吨数：拦，指到那一行');
  pg.data.wbRows[0].wText = '5'; pg.setData({ wbBusy: true }); toasts = []; up(); ok(!modals.length, '正在上传（wbBusy）时再点：不重复弹');
  console.log(bad ? '\n❌ d803 有 ' + bad + ' 条不过' : '\n✅ d803 全部通过');
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
