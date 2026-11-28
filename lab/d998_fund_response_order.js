const assert = require('assert');
const { mkPage } = require('./mpload');
const deferred = () => { let resolve, reject; const promise = new Promise((r, j) => { resolve = r; reject = j; }); return { promise, resolve, reject }; };
const drain = () => new Promise(r => setTimeout(r, 20));
(async () => {
  for (const fails of [false, true]) {
    const old = deferred(), recent = deferred(); let n = 0;
    const page = mkPage('pages/climit/index.js', { call: a => a === 'getConfig' ? (++n === 1 ? old.promise : recent.promise) : Promise.resolve([]), me: { role: 'boss', orgUnit: '公司领导' } });
    page.load(); page.load();
    const config = amount => ({ canSeeBatch: true, fundLimit: amount, fundBatches: [{ id: 'b', date: '2026-10-01', amount }] });
    recent.resolve(config(2000000)); await drain();
    if (fails) old.reject(new Error('旧读取失败')); else old.resolve(config(1000000));
    await drain();
    assert.strictEqual(page.data.error, '', '旧失败不得清掉最新额度');
    assert.strictEqual(page.data.totalWan, '200.000', '旧配置不得覆盖新额度');
  }
  console.log('d998 额度旧请求成功/失败均不覆盖最新配置：通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
