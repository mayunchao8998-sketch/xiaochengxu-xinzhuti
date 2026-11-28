const assert = require('assert');
const { mkPage } = require('./mpload');
const tick = () => new Promise(r => setImmediate(r));
(async () => {
  const p = mkPage('pages/inventory/index.js', { me: { _openid: 'synthetic-a', companyKey: 'synthetic-co', role: 'sales' }, call: async () => null });
  let resolve;
  wx.cloud.uploadFile = async () => ({ fileID: 'synthetic-file' });
  wx.cloud.callFunction = () => new Promise(r => { resolve = r; });
  p.setData({ lkOpen: true }); p.lkRun('synthetic-path', 'synthetic.xlsx', false);
  await tick(); p.onHide();
  resolve({ result: { ok: true, rows: [{ spec: 'synthetic-private' }], total: 1, hit: 1 } });
  await tick(); assert.deepStrictEqual(p.data.lkRows, [], '已离开页面的结果不能串入');
  p.setData({ lkOpen: true, lkBusy: false });
  wx.cloud.callFunction = async () => ({ result: { ok: true, total: 1, hit: 1 } });
  p.lkRun('synthetic-path', 'synthetic.xlsx', false); await tick();
  assert(p.data.lkError, '残缺清单不能报成功空列表'); assert.strictEqual(p.data.lkDone, false);
  console.log('d1077 清单异步离页作废、缺行不冒充空结果');
})().catch(e => { console.error(e); process.exitCode = 1; });
