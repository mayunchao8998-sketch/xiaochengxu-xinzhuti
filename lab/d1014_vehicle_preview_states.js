const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const base = path.join(__dirname, '../miniprogram/pages/vehicle/index');
let page, fail = false, result = { days: 90, n: 1, nIn: 0, nOut: 1, driver: '', phone: '', trips: [{ id: 'synthetic', date: '2026-10-08', dir: 'out', weight: 12.5, rows: [{ spec: '测试规格', plan: 40, act: 38, diff: -2 }], photos: [] }], inHidden: true };
vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
  Page: p => { page = p; }, require: name => name.endsWith('/api.js') ? { call: () => fail ? Promise.reject(new Error('内部诊断')) : Promise.resolve(result) } : name.endsWith('/lite.js') ? { lite: () => true } : name.endsWith('/speckey.js') ? require(path.join(__dirname, '../miniprogram/utils/speckey.js')) : {},   // 2026-10-26 问139：vehicle/index.js 引 utils/speckey.js 的 isCoil，沙箱改放真模块
  wx: {}
});
page.setData = p => Object.assign(page.data, p);
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
(async () => {
  page.onLoad({ truck: '测试车辆' }); assert.strictEqual(page.data.loading, true);
  await tick(); assert.strictEqual(page.data.lite, true); assert.strictEqual(page.data.shown.length, 1);
  assert.strictEqual(page.data.shown[0].rows[0].coil, false); assert.strictEqual(page.data.shown[0].wText, '12.500'); assert.strictEqual(page.data.shown[0].rows[0].diffText, '−2');
  page.pickSeg({ currentTarget: { dataset: { s: 'in' } } });
  assert.strictEqual(page.data.inHidden, true); assert.strictEqual(page.data.shown.length, 0);
  page.pickSeg({ currentTarget: { dataset: { s: 'all' } } });
  fail = true; page.retry(); await tick();
  assert.strictEqual(page.data.error, '加载失败，重试'); assert.strictEqual(page.data.shown.length, 1);
  fail = false; result = { days: 90, n: 0, nIn: 0, nOut: 0, trips: [] }; page.retry(); await tick();
  assert.strictEqual(page.data.error, ''); assert.strictEqual(page.data.shown.length, 0);
  fail = true; page.retry(); await tick(); assert.strictEqual(page.data.trips.length, 0);
  const w = fs.readFileSync(base + '.wxml', 'utf8');
  assert(w.includes("!loading && (!error || trips.length)"));
  assert(w.includes("error ? 'stale' : ''"));
  assert(w.includes('这一段你看不到') && w.includes('这段时间没有这辆车的记录'));
  const c = fs.readFileSync(base + '.wxss', 'utf8');
  assert(/\.lite \.grp\{[^}]*box-shadow:none[^}]*backdrop-filter:none/.test(c));
  console.log('d1014：车辆七帧载入、有数、无权、空态、读失败、旧列表、lite代码契约通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
// P084 Codex0003§二7：降级判定统一走 utils/lite.js（原桩 board4.js 的 lite 改桩 lite.js）
