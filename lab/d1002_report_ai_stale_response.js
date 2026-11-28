const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const source = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/report/index.js'), 'utf8');
let def, releaseOld, releaseNew, n = 0;
const pending = [new Promise(r => { releaseOld = r; }), new Promise(r => { releaseNew = r; })];
const ctx = { Page: d => { def = d; }, require: p => p.endsWith('/ai.js') ? { daily: () => pending[n++] } : {}, wx: {} };
vm.runInNewContext(source, ctx);
const pg = Object.assign({}, def, { data: { kind: 'week' }, setData(p) { Object.assign(this.data, p); } });
const view = { ok: true, stamps: { full: true }, factors: {}, wPos: true };
(async () => {
  pg._seq = 1; pg.aiLoad(view);
  pg._seq = 2; pg.aiLoad(view);
  releaseNew({ weekInsight: '新研判。新内容', stale: false }); await Promise.resolve(); await Promise.resolve();
  releaseOld({ weekInsight: '旧研判。旧内容', stale: true }); await Promise.resolve(); await Promise.resolve();
  assert.strictEqual(pg.data.ai.line, '新研判');
  assert.strictEqual(pg._aiD.weekInsight, '新研判。新内容', '迟到旧请求不能污染下一次使用的AI缓存');
  pg._seq = 3; pg.aiLoad(view);
  assert.strictEqual(pg.data.ai.line, '新研判', '第三次读取不复活旧研判');
  console.log('d1002 周报迟到AI回包不污染缓存：通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
