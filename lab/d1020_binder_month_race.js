// 切月份后旧请求晚到，不能把旧账册展示成新月份。
const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
let p; const reads = [];
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/binder/index.js'), 'utf8'), {
  Page: x => { p = x; }, console, wx: {}, setTimeout,
  require: n => n.endsWith('/api.js') ? { call: (a, d) => new Promise((resolve, reject) => reads.push({ a, d, resolve, reject })) } : n.endsWith('/fmt.js') ? { today: () => '2026-10-08' } : {}
});
p.setData = d => Object.assign(p.data, d);
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
(async () => {
  p.data.ym = '2026-09'; p.data.stat = { n: 99 }; p.load();
  assert.strictEqual(p.data.stat, null, '换月取数时旧账册立即移除，不能保留旧月份写入口');
  p.data.ym = '2026-10'; p.load();
  reads[1].resolve({ n: 2, out: { n: 2 } }); await tick();
  assert.strictEqual(p.data.stat.n, 2);
  reads[0].resolve({ n: 9, out: { n: 9 } }); await tick();
  assert.strictEqual(p.data.stat.n, 2, '九月晚到不能覆盖十月账册');
  p.load(); p.load();
  reads[3].resolve({ n: 3 }); await tick(); reads[2].reject(new Error('旧请求失败')); await tick();
  assert.strictEqual(p.data.stat.n, 3); assert.strictEqual(p.data.err, '');
  p.load(); reads[4].reject(new Error('本次失败')); await tick();
  assert.strictEqual(p.data.stat, null); assert.strictEqual(p.data.err, '加载失败，重试');
  console.log('d1020：装订换月份立即清旧数，晚到成功/失败不能串月份');
})().catch(e => { console.error(e); process.exitCode = 1; });
