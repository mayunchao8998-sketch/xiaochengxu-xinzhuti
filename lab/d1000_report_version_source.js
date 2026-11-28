const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const file = path.join(__dirname, '../miniprogram/pages/report/index.js');
const source = fs.readFileSync(file, 'utf8');
// 2026-10-09 周报 A/E：页面多引了 weeklysay（结论句，纯函数）和 reportjump（跳转），桩里补上
const c = { require: m => /weeklysay/.test(m) ? require('../miniprogram/pages/report/weeklysay.js') : (/reportjump/.test(m) ? { canJump: () => false } : { specShort: s => s }), Page() {} };
vm.runInNewContext(source + '\nthis.render = view;', c, { filename: file });
const check = r => c.render(r, { fundOk: false }).stamps.ver;
assert.strictEqual(check({ calculationVersion: 'weekly-fifo-v2' }), '成本口径 weekly-fifo-v2', '不得用写死v1冒充服务端版本');
for (const v of [undefined, null, '', '   ', 123]) assert.strictEqual(check({ calculationVersion: v }), '成本口径未取得');
assert.strictEqual(check({ calculationVersion: 'weekly-fifo-v1' }), '成本口径 weekly-fifo-v1');
console.log('d1000 周报口径版本取服务端，缺失不伪造：通过');
