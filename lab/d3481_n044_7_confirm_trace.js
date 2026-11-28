// d3481 · 问044-⑦：出库单（库房盖章单）识别后人确认上传，补接 confirmDoc 留痕
// 真本 pages/planexport 与 pages/pickup-tool（logic.js）：识别过（有 fileID）且上传成功后才记一笔 docConfirm；
// 没识别直接上传、上传失败都不记；反证：撤掉补的调用，正例必红。本地桩，样本 FAKE_ 前缀，不连线上
const fs = require('fs');
const { mkPage } = require('./mpload');
let total = 0, pass = 0;
const ok = (c, m) => { total++; if (c) pass++; console.log((c ? '  ✅ ' : '  ❌ ') + m); };
const flush = () => new Promise(r => setTimeout(r, 40));

const origRead = fs.readFileSync;
let mutate = false;
fs.readFileSync = function (f, ...a) {
  const s = origRead.call(this, f, ...a);
  if (mutate && typeof s === 'string' && /(planexport\/index|pickup-tool\/logic)\.js$/.test(String(f))) return s.split('AI.confirmDoc(').join('(function () {})(');
  return s;
};

const BILL = { billNo: 'FAKE_No1', shipDate: '2026-10-03', truck: '晋A12345', total: 10, sum: 10, sumOk: true,
  rows: [{ spec: 'Φ16×9000', weight: 4.2, pieces: 3 }, { spec: 'Φ20×9000', weight: 5.8, pieces: 4 }] };

async function scene(rel, label) {
  const ai = []; let uploadFail = false;
  const handlers = { me: { _id: 'u-k', openid: 'o-k', role: 'keeper', name: 'FAKE_库管' },
    call: async (a) => { if (a === 'uploadWarehouseBill') { if (uploadFail) throw new Error('FAKE_拒绝'); return { totalWeight: 10, wFix: [] }; } return {}; },
    modal: o => { handlers._m.push(o); }, alert() {}, askNotice: async () => true, _m: [] };
  global.wx.setStorageSync('user_role', 'keeper');
  global.wx.chooseMedia = o => o.success({ tempFiles: [{ tempFilePath: 'FAKE_tmp.jpg' }] });
  global.wx.cloud.uploadFile = async () => ({ fileID: 'cloud://FAKE_outbill.jpg' });
  global.wx.cloud.callFunction = async ({ name, data }) => {
    if (name === 'ai') { ai.push(data); if (data.action === 'aiConfig') return { result: { ok: true, data: { on: true } } }; return { result: { ok: true, data: {} } }; }
    return { result: { ok: true, bill: BILL } };
  };
  const pg = mkPage(rel, handlers);
  pg.getTabBar = () => ({ setData() {}, refresh() {} });
  const P = { _id: 'p1', orderId: 'O1', code: 'FAKE_C1', wbRows: [
    { spec: 'Φ16×9000', disp: 'Φ16', planW: 5, wText: '5.000', pcText: '' }, { spec: 'Φ20×9000', disp: 'Φ20', planW: 5, wText: '5.000', pcText: '' }] };
  pg.setData({ list: [P], o: {} });
  const open = () => { pg.setData({ wbOpen: '' }); pg.openWb({ currentTarget: { dataset: { i: 0 } } }); ai.length = 0; handlers._m.length = 0; };
  const up = async () => { pg.doUploadWb({ currentTarget: { dataset: { i: 0 } } }); handlers._m[handlers._m.length - 1].success({ confirm: true }); await flush(); await flush(); };
  const cd = () => ai.filter(x => x.action === 'docConfirm');

  // 正例：识别后确认上传
  open(); pg.scanWb(); await flush(); await flush();
  ok(ai.some(x => x.action === 'docShadow' && x.kind === 'outBill' && x.fileID === 'cloud://FAKE_outbill.jpg'), label + ' 识别后留了识别底（docShadow，kind=outBill）');
  pg.onWbDate && pg.onWbDate({ detail: { value: '2026-10-04' } });
  await up();
  const c = cd();
  ok(c.length === 1 && c[0].kind === 'outBill' && c[0].fileID === 'cloud://FAKE_outbill.jpg', label + ' 识别后确认上传成功：调了 docConfirm，kind、fileID 对');
  const f = c[0] && c[0].final || {};
  ok(f.billNo === 'FAKE_No1' && f.truck && f.shipDate === '2026-10-04' && f.rows && f.rows.length === 2 && f.rows[0].weight === 4.2, label + ' final 是人最终提交的值（单号、车牌、日期取页内最终，明细取提交行）');
  ok(Array.isArray(c[0] && c[0].adopted) && c[0].adopted.length === 0 && Array.isArray(c[0] && c[0].unconfirmed), label + ' adopted、unconfirmed 为数组');
  ok(c[0] && c[0].unconfirmed.length > 0 && c[0].unconfirmed.every(x => /weight|pieces|rows/.test(x)), label + ' unconfirmed 带提交时仍未确认的数字字段');

  // 没识别直接上传
  open(); pg.setData({ wbFile: 'cloud://FAKE_manual.jpg' }); await up();
  ok(handlers._m.length > 0 && cd().length === 0, label + ' 没识别直接上传：不调 docConfirm');

  // 上传失败
  open(); pg.scanWb(); await flush(); await flush(); uploadFail = true; ai.length = 0; await up(); uploadFail = false;
  ok(cd().length === 0, label + ' 识别后上传失败：不调 docConfirm');
}

(async () => {
  console.log('\n【d3481】问044-⑦ 出库单确认上传留痕');
  for (const [rel, label] of [['pages/planexport/index.js', '[planexport]'], ['pages/pickup-tool/index.js', '[pickup-tool]']]) await scene(rel, label);

  // 反证：撤掉补的调用，正例必红
  mutate = true;
  for (const [rel, label] of [['pages/planexport/index.js', '[反证 planexport]'], ['pages/pickup-tool/index.js', '[反证 pickup-tool]']]) {
    const ai = [];
    global.wx.cloud.callFunction = async ({ name, data }) => {
      if (name === 'ai') { ai.push(data); return { result: { ok: true, data: data.action === 'aiConfig' ? { on: true } : {} } }; }
      return { result: { ok: true, bill: BILL } };
    };
    global.wx.cloud.uploadFile = async () => ({ fileID: 'cloud://FAKE_outbill.jpg' });
    global.wx.chooseMedia = o => o.success({ tempFiles: [{ tempFilePath: 'FAKE_tmp.jpg' }] });
    const h = { me: { _id: 'u-k', openid: 'o-k', role: 'keeper', name: 'FAKE' }, call: async () => ({ totalWeight: 10, wFix: [] }), modal: o => h._m.push(o), alert() {}, askNotice: async () => true, _m: [] };
    const pg = mkPage(rel, h); pg.getTabBar = () => ({ setData() {}, refresh() {} });
    pg.setData({ list: [{ _id: 'p1', orderId: 'O1', wbRows: [{ spec: 'Φ16×9000', disp: 'Φ16', planW: 5, wText: '5.000', pcText: '' }] }], o: {} });
    pg.openWb({ currentTarget: { dataset: { i: 0 } } }); pg.scanWb(); await flush(); await flush();
    pg.doUploadWb({ currentTarget: { dataset: { i: 0 } } }); h._m[h._m.length - 1].success({ confirm: true }); await flush(); await flush();
    ok(ai.filter(x => x.action === 'docConfirm').length === 0, label + ' 撤掉补的调用后不再记 docConfirm（正例会红）');
  }
  mutate = false;
  const bad = total - pass;
  console.log('共 ' + total + ' 项，通过 ' + pass + '，失败 ' + bad);
  process.exit(bad ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
