const assert = require('assert');
const fs = require('fs'), vm = require('vm'), path = require('path');
const base = path.join(__dirname, '../miniprogram/pages/reqverify/index');
let page;
vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
  Page: p => { page = p; },
  require: p => p.endsWith('/api.js') ? { call: () => Promise.reject(new Error('读取失败')), alert() {}, modal() {} } : {},
  wx: {}, console
});
page.data = { ...page.data, list: [{ id: 'synthetic' }], amList: [{ id: 'audit-synthetic' }] };
page.setData = p => Object.assign(page.data, p);
(async () => {
  await page.loadRv(); await page.loadAm();
  assert.strictEqual(page.data.err, '加载失败，重试');
  assert.strictEqual(page.data.amErr, '加载失败，重试');
  assert.strictEqual(page.data.list.length, 1);
  assert.strictEqual(page.data.amList.length, 1);
  page.data.list = []; page.data.amList = [];
  await page.loadRv(); await page.loadAm();
  assert.strictEqual(page.data.err, '读取失败', '首次读取失败保留原有错误口径');
  assert.strictEqual(page.data.amErr, '读取失败');
  const w = fs.readFileSync(base + '.wxml', 'utf8');
  assert(/class="card grp \{\{err \? 'stale'/.test(w));
  assert(/class="card grp \{\{amErr \? 'stale'/.test(w));
  assert.strictEqual((w.match(/bindtap="recheck"/g) || []).length, 3);
  assert(/\.stale\s*\{[^}]*opacity/.test(fs.readFileSync(base + '.wxss', 'utf8')));
  console.log('d1006：核实页刷新失败保留旧数据、淡染、错误行可重试');
})().catch(e => { console.error(e); process.exitCode = 1; });
