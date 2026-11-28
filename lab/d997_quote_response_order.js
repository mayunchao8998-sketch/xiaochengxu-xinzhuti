const assert = require('assert');
const { mkPage } = require('./mpload');
const deferred = () => { let resolve, reject; const promise = new Promise((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject }; };
const order = weight => [{ _id: 'i', code: 'I', mode: 'in', date: '2026-10-01', items: [{ spec: 'Φ16×9000', weight, settled: true, costPrice: 3000 }] }];
(async () => {
  for (const role of ['boss', 'sales']) for (const oldFails of [false, true]) {
    const first = deferred(), second = deferred(); let count = 0;
    const action = role === 'sales' ? 'qQuoteStock' : 'qOrders';
    const page = mkPage('pages/profit/index.js', { call: a => a === action ? (++count === 1 ? first.promise : second.promise) : Promise.resolve([]), me: { role } });
    page._sales = role === 'sales';
    const old = page.load(true), latest = page.load(true);
    const response = weight => role === 'sales' ? { rows: [{ spec: 'Φ16×9000', tons: weight, guide: 3300 }] } : order(weight);
    second.resolve(response(3)); await latest;
    if (oldFails) first.reject(new Error('旧请求断网')); else first.resolve(response(10));
    await old;
    assert.strictEqual(page.data.error, '', '旧失败不能覆盖新成功');
    const tons = role === 'sales' ? Number(page.data.qrows[0].tons) : page._stock[0].bal;
    assert.strictEqual(tons, 3, role + '旧响应不得回写新库存');
  }
  console.log('d997 两岗旧成功/旧失败都不能覆盖最新库存：通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
