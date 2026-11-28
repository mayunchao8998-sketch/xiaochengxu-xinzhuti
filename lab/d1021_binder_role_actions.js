const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
function make(role) {
  let p; const writes = [], dialogs = [], alerts = [], toasts = []; let unknown = false;
  const stat = { n: 2, out: { n: 2, ok: 2, miss: 0, marked: false }, pickup: { n: 2, ok: 2, miss: 0 } };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/binder/index.js'), 'utf8'), {
    Page: x => { p = x; }, console, setTimeout,
    wx: { showModal: o => dialogs.push(o), showToast: o => toasts.push(o) },
    require: n => n.endsWith('/role.js') ? { getRole: () => role } : n.endsWith('/lite.js') ? { lite: () => true } : n.endsWith('/fmt.js') ? { today: () => '2026-10-08' } : n.endsWith('/todolocate.js') ? { takeLocate() {} } : n.endsWith('/api.js') ? { call: () => Promise.resolve(stat), alert: (t, e) => alerts.push(e) } : n.endsWith('/submitFlow.js') ? { submitFlow: (a, d) => { writes.push([a, d]); return unknown ? Promise.reject({ unknown: true, message: '还没确认是否提交上' }) : Promise.resolve({ ok: true }); } } : {}
  });
  p.setData = d => Object.assign(p.data, d);
  return { p, writes, dialogs, alerts, toasts, unknown: () => { unknown = true; } };
}
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
const e = { currentTarget: { dataset: { book: 'out' } } };
(async () => {
  for (const role of ['boss', 'sales', 'guest']) {
    const x = make(role); x.p.onLoad({}); await tick(); x.p.markBook(e); x.p.unmarkBook(e); await tick();
    assert.strictEqual(x.writes.length, 0, role + ' 只读/无权岗位不触发装订写请求');
    assert.strictEqual(x.dialogs.length, 0, role + ' 不出现撤销确认');
  }
  const k = make('keeper'); k.p.onLoad({}); await tick();
  k.p.openSfc(); assert.strictEqual(k.p.data.sfcStart, '2026-10-01'); assert.strictEqual(k.p.data.sfcEnd, '2026-10-08');
  k.p.data.sfcBusy = true; k.p.closeSfc(); assert.strictEqual(k.p.data.sfcOpen, true, '生成中不能关闭报表半屏');
  k.p.data.sfcBusy = false; k.p.closeSfc(); assert.strictEqual(k.p.data.sfcOpen, false);
  k.p.markBook(e); await tick(); assert.strictEqual(k.writes[0][0], 'markBinder');
  assert.strictEqual(k.p.data.marking, ''); assert.strictEqual(k.toasts[0].title, '已标记装订');
  k.unknown(); k.p.markBook(e); await tick(); assert.strictEqual(k.alerts.length, 1); assert.strictEqual(k.alerts[0].unknown, true);
  assert.strictEqual(k.p.data.marking, '');
  k.p.unmarkBook(e); assert.strictEqual(k.dialogs[0].title, '撤销装订标记');
  k.dialogs[0].success({ confirm: false }); await tick(); assert.strictEqual(k.writes.length, 2);
  k.p.unmarkBook(e); k.dialogs[1].success({ confirm: true }); await tick(); assert.strictEqual(k.writes[2][0], 'unmarkBinder');
  assert.strictEqual(k.alerts.length, 2); assert.strictEqual(k.p.data.marking, '');
  console.log('d1021：装订只读/无权不发写请求，成功、撤销取消及结果未明出口通过');
})().catch(e => { console.error(e); process.exitCode = 1; });
// P084 Codex0003§二7：降级判定统一走 utils/lite.js（原桩 board4.js 的 lite 改桩 lite.js）
