// 页面已有lite:false不能让新版空态在Android上漏掉降级；旧版实例不改。
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const code = fs.readFileSync(path.join(__dirname, '../miniprogram/components/emptydraw/index.js'), 'utf8');
function make(v2, device) {
  let cfg; vm.runInNewContext(code, { Component: c => { cfg = c; }, wx: { getDeviceInfo: () => device }, require: n => n.endsWith('/lite.js') ? require('./litestub')(device) : require(n), console, encodeURIComponent, Math });
  const inst = Object.assign({}, cfg.methods || {}, { properties: { v2, lite: false }, data: Object.assign({}, cfg.data), setData(d) { Object.assign(this.data, d); } });
  if (cfg.lifetimes && cfg.lifetimes.attached) cfg.lifetimes.attached.call(inst);
  return { cfg, inst };
}
assert.strictEqual(make(true, { platform: 'android', benchmarkLevel: 50 }).inst.data.v2Lite, true);
assert.strictEqual(make(true, { platform: 'ios', benchmarkLevel: 10 }).inst.data.v2Lite, true);
assert.strictEqual(make(true, { platform: 'ios', benchmarkLevel: 50 }).inst.data.v2Lite, false);
assert.strictEqual(make(false, { platform: 'android', benchmarkLevel: 50 }).inst.data.v2Lite, false, '冻结页的默认样式不改变');
console.log('d1023：显式新版空态Android和低端iOS降级，默认旧版不改变');
// P084 Codex0003§二7：emptydraw 的 v2Lite 改走统一的 utils/lite.js，按本演练机型桩跑真判定
