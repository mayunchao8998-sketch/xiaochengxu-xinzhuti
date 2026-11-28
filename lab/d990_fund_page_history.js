// 合成历史记录回归；不是生产 CONFIG 证据，也不写数据库。
require('./clock_after_launch');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createRequire } = require('module');
const { load, S, as } = require('./load');
const api = load('cloudfunctions/api/index.js');
const pageFile = path.resolve(__dirname, '../miniprogram/pages/climit/index.js');
const localRequire = createRequire(pageFile);
const price = localRequire('../../utils/price.js');
const me = { _id: 'b', _openid: 'o-b', name: '测试领导', role: 'boss', status: 'active', phoneVerified: true };
const batches = [
  { id: 'a', date: '2026-08-14', amount: 4800000 },
  { id: 'b', date: '2026-09-10', amount: '1300000', kind: 'pay' },
  { id: 'c', date: '2026-10-01', amount: 1850000 }
];
const orders = [{ _id: 'in1', code: 'RK-in1', mode: 'in', date: '2026-10-07', items: [
  { spec: 'Φ12×9000', weight: 30, settled: true, costAmount: 5769832.24, costPrice: 5769832.24 / 30 }
] }];
S.users = [me]; S.orders = orders; S.prices = []; S.plans = []; S.oplogs = [];
let page, configOverride;
vm.runInNewContext(fs.readFileSync(pageFile, 'utf8'), {
  Page(p) { page = p; }, wx: {},
  require(name) {
    if (name === '../../utils/api.js') return { call: async e => {
      if (e === 'getConfig' && configOverride) return configOverride;
      as('o-b'); const r = await api.main({ action: e });
      if (!r.ok) throw new Error(r.msg); return r.data;
    } };
    if (name === '../../utils/user.js') return { fetchMe: async () => me, peekMe: () => me };
    if (name === '../../utils/price.js') return Object.assign({}, price, { loadPriced: async () => ({ orders, prices: [] }) });
    if (name === '../../utils/intentbar.js') return { load() {} };
    return localRequire(name);
  }
}, { filename: pageFile });
page.setData = p => Object.assign(page.data, p);
const drain = async () => { for (let i = 0; i < 5; i++) await new Promise(resolve => setImmediate(resolve)); };
(async () => {
  S.millstock = [{ _id: 'CONFIG', fundLimit: 0, fundBatches: batches }];
  const before = JSON.stringify(S.millstock);
  page.load(); await drain();
  assert.equal(page.data.error, ''); assert.equal(page.data.usageErr, '');
  assert.equal(page._fbTot, 7950000);
  assert.equal(page.data.totalWan, '795.000');
  assert.equal(page.data.usedWan, '576.983');
  assert.equal(page.data.availWan, '218.017');
  assert.equal(page.data.pct, 73);
  assert.equal(page.data.batches.length, 3);
  assert.equal(price.fundUsed(orders, []), 5769832.24);
  assert.equal(JSON.stringify(S.millstock), before, '只读链路不能改历史记录');
  for (const f of ['cloudfunctions/api/fundbatch.js', 'cloudfunctions/ai/fundbatch.js']) {
    assert.equal(fs.readFileSync(path.resolve(__dirname, '..', f), 'utf8'),
      fs.readFileSync(path.resolve(__dirname, '../miniprogram/utils/fundbatch.js'), 'utf8'), '部署包算法同源');
  }
  S.millstock = [{ _id: 'CONFIG', fundLimit: 0, fundBatches: [] }];
  page.load(); await drain();
  assert.equal(page.data.totalWan, '0.000');
  assert.equal(page.data.usedWan, '576.983');
  assert.equal(page.data.availWan, '−576.983');
  for (const limit of [undefined, null, '', 'invalid', Infinity]) {
    configOverride = { canSeeBatch: true, fundLimit: limit };
    page.load(); await drain();
    assert.equal(page.data.error, '额度暂不可用', '缺失或异常额度不能显示为0：' + String(limit));
  }
  console.log('d990 历史3批 API→额度页：已预付795.000万、已用576.983万、可用218.017万、73%，累计采购额不变；空记录可复现截图0，不能据此认定生产记录为空；api/ai/前端分摊文件逐字一致。');
})().catch(e => { console.error(e); process.exitCode = 1; });
