const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
let p, response = null;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/reqverify/index.js'), 'utf8'), {
  Page: x => { p = x; }, console, wx: {},
  require: n => n.endsWith('/api.js') ? { call: () => Promise.resolve(response) } : n.endsWith('/fmt.js') ? { stamp: () => '' } : {}
});
p.setData = d => Object.assign(p.data, d);
(async () => {
  p.data.list = [{ id: 'previous' }]; await p.loadRv();
  assert.strictEqual(p.data.list.length, 1, '缺失回包不能冒充空列表');
  assert.strictEqual(p.data.list[0].id, 'previous', '缺失回包不清掉待核实事项');
  assert.strictEqual(p.data.err, '加载失败，重试');
  p.data.amList = [{ id: 'previous-audit' }]; response = { list: {} }; await p.loadAm();
  assert.strictEqual(p.data.amList[0].id, 'previous-audit'); assert.strictEqual(p.data.amErr, '加载失败，重试');
  response = { list: [], more: false }; await p.loadRv(); await p.loadAm();
  assert.strictEqual(p.data.list.length, 0); assert.strictEqual(p.data.amList.length, 0);
  assert.strictEqual(p.data.err, ''); assert.strictEqual(p.data.amErr, '');
  console.log('d1025：核实/审计损坏回包保留旧待办，真正空列表才画空态');
})().catch(e => { console.error(e); process.exitCode = 1; });
