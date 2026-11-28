const assert = require('assert');
const { mkPage } = require('./mpload');
(async () => {
  const page = mkPage('pages/profit/index.js', { call: async () => { throw new Error('断网'); }, me: { role: 'boss' } });
  const orders = [{ _id: 'i', code: 'I', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight: 5, settled: true, costPrice: 3000 }] }];
  page._stock = page.buildStock(orders, []);
  page.data = Object.assign({}, page.data, { price: '3500', si: 5, tons: '3' });
  await page.load(true);
  page.calc();
  assert.strictEqual(page.data.one, null, '取数失败后输入变化不能重新拿旧库存算盈利');
  for (const action of ['qOrders', 'qPrices']) {
    const boss = mkPage('pages/profit/index.js', { call: async a => a === action ? null : [], me: { role: 'boss' } });
    await boss.load();
    assert.match(boss.data.error, /没加载出来/, action + '响应缺失不能冒充空表');
  }
  for (const response of [null, {}, { rows: null }, { rows: [{ spec: 'Φ16×9000', tons: '坏值' }] }]) {
    const sales = mkPage('pages/profit/index.js', { call: async () => response, me: { role: 'sales' } });
    await sales.loadSales();
    assert.match(sales.data.error, /没加载出来/, '坏响应必须报错，不能冒充无库存');
    assert.strictEqual(sales.data.hasStock, false);
  }
  const empty = mkPage('pages/profit/index.js', { call: async () => ({ rows: [] }), me: { role: 'sales' } });
  await empty.loadSales();
  assert.strictEqual(empty.data.error, '', '合法空库存不是故障');
  console.log('d996 失效库存不能复算、报价坏响应与合法空库存：通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
