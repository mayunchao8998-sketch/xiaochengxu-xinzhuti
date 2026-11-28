// 身份读失败必须退出加载态；晚到的旧请求不能恢复旧身份/旧进货数字。
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '../miniprogram');
const deferred = () => { let resolve, reject; const promise = new Promise((a, b) => { resolve = a; reject = b; }); return { promise, resolve, reject }; };
const tick = async () => { for (let i = 0; i < 15; i++) await Promise.resolve(); };
function make() {
  let p; const identities = [], reads = [];
  const price = { exports: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'utils/price.js'), 'utf8'), {
    module: price, require: n => n === './api.js' ? {} : require(path.join(root, 'utils', n))
  });
  vm.runInNewContext(fs.readFileSync(path.join(root, 'pages/dayin/index.js'), 'utf8'), {
    Page: x => { p = x; }, wx: {}, console,
    require: n => n.endsWith('/api.js') ? { call: a => { const d = deferred(); reads.push({ a, ...d }); return d.promise; } }
      : n.endsWith('/user.js') ? { peekMe: () => ({ role: 'purchase' }), fetchMe: () => { const d = deferred(); identities.push(d); return d.promise; } }
      : n.endsWith('/role.js') ? { getRole: () => 'purchase' }
      : n.endsWith('/orgunits.js') ? { scopeTag: m => m && m.unitScope }
      : n.endsWith('/price.js') ? price.exports
      : n.endsWith('/go.js') ? {} : require(path.join(root, 'pages/dayin', n))
  });
  p.setData = d => Object.assign(p.data, d); p.data.date = '2026-10-09';
  return { p, identities, reads };
}
(async () => {
  const a = make(); a.p.gate(); a.identities[0].reject(new Error('offline')); await tick();
  assert.strictEqual(a.p.data.loading, false, '身份失败不能无限载入');
  assert.strictEqual(a.p.data.error, '身份没取到，请重试');
  assert.strictEqual(a.reads.length, 0, '身份未确认不读取采购数据');
  const b = make(); b.p.gate(); b.p.gate();
  b.identities[1].resolve({ role: 'boss', unitScope: 'unit-test' }); await tick();
  b.identities[0].resolve({ role: 'purchase' }); await tick();
  assert.strictEqual(b.p.data.noPerm, true); assert.strictEqual(b.reads.length, 0, '旧身份不能重开已关闭权限');
  const c = make(); c.p.load(); c.p.load();
  const order = w => [{ _id: 'synthetic', mode: 'in', date: '2026-10-09', items: [{ spec: 'Φ20×9000', weight: w, settled: true, costPrice: 3000, costAmount: w * 3000 }] }];
  c.reads[2].resolve(order(2)); c.reads[3].resolve([]); await tick();
  assert.strictEqual(c.p.data.sumW, '2.000'); assert.strictEqual(c.p.data.sumAmt.replace(/,/g, ''), '6000.00', '真实 lineCost：2吨×3000');
  c.reads[0].resolve(order(9)); c.reads[1].resolve([]); await tick();
  assert.strictEqual(c.p.data.sumW, '2.000', '旧成功不能盖过最新读数');
  c.p.load(); c.p.load(); c.reads[6].resolve(order(-1)); c.reads[7].resolve([]); await tick();
  c.reads[4].reject(new Error('old failure')); c.reads[5].resolve([]); await tick();
  assert.strictEqual(c.p.data.sumW, '-1.000'); assert.strictEqual(c.p.data.sumAmt.replace(/,/g, ''), '−3000.00');
  assert.strictEqual(c.p.data.error, '', '旧失败不能把新成功标成失败');
  console.log('d1027：身份失败退出载入、旧身份不得复活、进货新旧读数与负数金额隔离');
})().catch(e => { console.error(e); process.exitCode = 1; });
