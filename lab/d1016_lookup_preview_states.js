const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const base = path.join(__dirname, '../miniprogram/pages/lookup/index');
let page, result = { ok: true, rows: [{ label: '测试规格', has: true, stock: '80.000', hasOther: true, others: [{ spec: '测试定尺', weight: '12.000' }] }], total: 1, hit: 1 }, fail = false;
vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
  Page: p => { page = p; }, console: { error() {} },
  wx: { getDeviceInfo: () => ({ benchmarkLevel: 10 }), showLoading() {}, hideLoading() {}, cloud: { uploadFile: () => Promise.resolve({ fileID: 'synthetic-file' }), callFunction: () => fail ? Promise.reject(new Error('内部错误')) : Promise.resolve({ result }) } },
  require: n => n.endsWith('/lite.js') ? require('./litestub')({ benchmarkLevel: 10 }) : n.endsWith('/role.js') ? { guardPage: () => true } : n.endsWith('/ai.js') ? { upPath: () => Promise.resolve('lookup/synthetic.xlsx'), on: () => Promise.resolve(true), ask: () => Promise.resolve({ items: [{ spec: '测试规格' }] }), NOTE: '仅提示' } : {}
});
page.setData = d => Object.assign(page.data, d);
const tick = async () => { for (let i = 0; i < 14; i++) await Promise.resolve(); };
(async () => {
  page.onLoad(); assert.strictEqual(page.data.done, false); assert.strictEqual(page.data.lite, true);
  page.run('synthetic-path', '测试清单.xlsx', false); await tick();
  assert.strictEqual(page.data.fileName, '测试清单'); assert.strictEqual(page.data.total, 1); assert.strictEqual(page.data.hit, 1); assert.strictEqual(page.data.done, true);
  page.reset(); result = { ok: true, rows: [], total: 0, hit: 0 }; page.run('synthetic-path', '测试清单.xlsx', false); await tick();
  assert.strictEqual(page.data.done, true); assert.strictEqual(page.data.rows.length, 0);
  fail = true; page.run('synthetic-path', '测试清单.xlsx', false); await tick();
  assert.strictEqual(page.data.done, false); assert.strictEqual(page.data.error, '服务暂不可用，请稍后再试或联系管理员');
  fail = false; result = { ok: false, msg: '没认出钢筋规格' }; page.run('synthetic-path', '测试清单.xlsx', false); await tick();
  assert.strictEqual(page.data.done, false); assert(page.data.aiTip.includes('AI 看着像：测试规格'));
  page.reset(); assert.strictEqual(page.data.aiTip, ''); assert.strictEqual(page.data.error, '');
  const w = fs.readFileSync(base + '.wxml', 'utf8'), css = fs.readFileSync(base + '.wxss', 'utf8');
  assert(w.includes('清单里没认出规格') && w.includes('再查一份'));
  assert(w.includes('class="nc"') && w.includes('同直径其他定尺'));
  assert(/\.lite \.g3\{[^}]*backdrop-filter:none[^}]*box-shadow:none/.test(css));
  console.log('d1016：查库存六帧入口、结果、空态、故障、AI提示与lite契约通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
// P084 Codex0003§二7：降级判定统一走 utils/lite.js，按本演练机型桩跑真判定
