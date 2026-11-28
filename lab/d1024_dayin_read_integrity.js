// 损坏/缺失的读回包不能画成“当天没有记录”，更不能以空价表重算旧账。
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
function make(orders, prices) {
  let p;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/dayin/index.js'), 'utf8'), {
    Page: x => { p = x; }, console, wx: {},
    require: n => n.endsWith('/api.js') ? { call: a => Promise.resolve(a === 'qOrders' ? orders : prices) } : n.endsWith('/price.js') ? { expandPrices: x => x, lineCost: () => ({ price: 0, amount: 0, priced: false, settled: false }) } : n.endsWith('/fmt.js') ? { money: x => Number(x).toFixed(2) } : n.endsWith('/cars.js') ? { carTrips: () => 0 } : n.endsWith('/specs.js') ? { specShort: x => x } : {}
  });
  p.setData = d => Object.assign(p.data, d); p.data.date = '2026-10-09';
  return p;
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
(async () => {
  for (const [orders, prices] of [[null, []], [[], null], [undefined, []]]) {
    const p = make(orders, prices); p.data.orders = [{ id: 'previous', amt: '6000.00' }]; p.data.sumAmt = '6000.00';
    p.load(); await tick();
    assert.strictEqual(p.data.error, '没加载出来，', '缺失回包明确为读失败');
    assert.strictEqual(p.data.orders[0].id, 'previous', '保留旧列表，不能冒充没有记录');
    assert.strictEqual(p.data.sumAmt, '6000.00', '读失败不改旧金额');
  }
  const empty = make([], []); empty.load(); await tick();
  assert.strictEqual(empty.data.error, ''); assert.strictEqual(empty.data.orders.length, 0, '真正空数组才是空态');
  console.log('d1024：当日进货缺失读回包不冒充空态，旧数保留，真正空数组仍为空态');
})().catch(e => { console.error(e); process.exitCode = 1; });
