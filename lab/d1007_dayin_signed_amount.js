const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
let page;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/dayin/index.js'), 'utf8'), {
  Page: p => { page = p; }, wx: {},
  require: p => {
    if (p.endsWith('/api.js')) return { call: a => Promise.resolve(a === 'qOrders' ? [{ _id: 'synthetic', mode: 'in', date: '2026-10-08', items: [{ weight: -2, amount: -6000, priced: true }] }] : []) };
    if (p.endsWith('/price.js')) return { expandPrices: () => [], lineCost: i => ({ price: 3000, amount: i.amount, priced: i.priced, settled: true }) };
    if (p.endsWith('/fmt.js')) return { money: n => Number(n).toFixed(2) };
    if (p.endsWith('/specs.js')) return { specShort: () => '测试规格' };
    if (p.endsWith('/cars.js')) return { carTrips: () => 1 };
    return {};
  }
});
page.data = { ...page.data, date: '2026-10-08', error: '没加载出来，' };
page.setData = p => Object.assign(page.data, p);
(async () => {
  page.load(); for (let i = 0; i < 8; i++) await Promise.resolve();
  assert.strictEqual(page.data.orders[0].items[0].amt, '-6000.00', '负金额冲销不能显示待定价');
  assert.strictEqual(page.data.sumAmt, '-6000.00');
  assert.strictEqual(page.data.error, '', '重试成功须移除错误与旧数据淡染');
  console.log('d1007：当日入库负金额如实显示，重试成功清除失败状态');
})().catch(e => { console.error(e); process.exitCode = 1; });
