const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
function make(role) {
  let p, done; const exports = [], toasts = [];
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/sfc/index.js'), 'utf8'), {
    Page: x => { p = x; }, console,
    wx: { getDeviceInfo: () => ({ benchmarkLevel: 10 }), showToast: o => toasts.push(o) },
    require: n => n.endsWith('/lite.js') ? require('./litestub')({ benchmarkLevel: 10 }) : n.endsWith('/role.js') ? { getRole: () => role } : n.endsWith('/fmt.js') ? { today: () => '2026-10-09' } : n.endsWith('/xls.js') ? { exportXls: d => { exports.push(d); return new Promise((resolve, reject) => { done = { resolve, reject }; }); } } : {}
  });
  p.setData = d => Object.assign(p.data, d);
  return { p, exports, toasts, done: () => done };
}
const tick = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
(async () => {
  const g = make('sales'); g.p.onLoad({}); g.p.exportIt();
  assert.strictEqual(g.p.data.canUse, false); assert.strictEqual(g.exports.length, 0, '无权页不能触发导出');
  const k = make('keeper'); k.p.onLoad({ from: 'import' });
  assert.strictEqual(k.p.data.fromImport, true); assert.strictEqual(k.p.data.lite, true);
  assert.strictEqual(k.p.data.start, '2026-10-01'); assert.strictEqual(k.p.data.end, '2026-10-09');
  k.p.pickQuick({ currentTarget: { dataset: { k: 'last' } } });
  assert.strictEqual(k.p.data.start, '2026-09-01'); assert.strictEqual(k.p.data.end, '2026-09-30');
  k.p.onStart({ detail: { value: '2026-10-01' } }); k.p.exportIt();
  assert.strictEqual(k.exports.length, 0); assert.strictEqual(k.toasts[0].title, '开始日期不能晚于结束日期');
  k.p.onEnd({ detail: { value: '2026-10-09' } }); k.p.exportIt(); k.p.exportIt();
  assert.strictEqual(k.exports.length, 1); assert.strictEqual(k.p.data.busy, true);
  assert.strictEqual(k.exports[0].type, 'sfc'); assert.strictEqual(k.exports[0].start, '2026-10-01');
  k.done().reject(new Error('模拟导出失败')); await tick(); assert.strictEqual(k.p.data.busy, false);
  k.p.exportIt(); k.done().resolve(); await tick(); assert.strictEqual(k.p.data.busy, false);
  const bad = make('keeper'); bad.p.onLoad({ ym: '2026-13' });
  assert.strictEqual(bad.p.data.start, '2026-10-01', '无效月份不能自动归一为另一个年份');
  console.log('d1022：收发存默认、识别、生成防重、日期错误、失败恢复、无权和lite状态通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
// P084 Codex0003§二7：降级判定统一走 utils/lite.js，按本演练机型桩跑真判定
