const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
function make(allowed) {
  let p, failWrite = false, apiM;
  const calls = [], dialogs = [], alerts = [], titles = [];
  let rv = { list: [{ _id: 'case-a', actName: '测试动作', objNo: '测试单', actCode: 'test.act', summary: '测试摘要', trace: { state: 'partial', hits: [{ col: '测试对象', no: '测试单' }] }, byLabel: '合成人员', submitAt: 1, canVoid: false, recheck: false }] };
  let audit = { list: [{ _id: 'audit-a', act: '测试审计', opKey: 'test.key', note: '测试摘要', src: 'fence', by: '合成人员', at: 1 }], more: true };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../miniprogram/pages/reqverify/index.js'), 'utf8'), {
    Page: x => { p = x; }, console,
    wx: { setNavigationBarTitle: o => titles.push(o.title) },
    require: n => n.endsWith('/submitFlow.js') ? { submitFlow: (a, d) => apiM.call(a, d) } : n.endsWith('/api.js') ? (apiM = { call: (a, d) => { calls.push([a, d]); if (a === 'qReqVerify') return Promise.resolve(rv); if (a === 'qAuditMiss') return Promise.resolve(audit); if (failWrite) return Promise.reject({ message: '服务端拒绝' }); rv = { list: [] }; audit = { list: [], more: false }; return Promise.resolve({ ok: true }); }, modal: o => dialogs.push(o), alert: (t, e) => alerts.push([t, e]) }) : n.endsWith('/role.js') ? { guardPage: () => allowed } : n.endsWith('/fmt.js') ? { stamp: () => '合成时间' } : n.endsWith('/lite.js') ? { lite: () => true } : { takeLocate: () => null }
  });
  p.setData = d => Object.assign(p.data, d);
  return { p, calls, dialogs, alerts, titles, fail: () => { failWrite = true; } };
}
const tick = async () => { for (let i = 0; i < 14; i++) await Promise.resolve(); };
const e = { currentTarget: { dataset: { id: 'case-a', v: 'done' } } };
(async () => {
  const no = make(false); no.p.onLoad({}); await tick(); assert.strictEqual(no.calls.length, 0);
  const x = make(true); x.p.onLoad({}); await tick(); assert.strictEqual(x.p.data.lite, true);
  assert.strictEqual(x.p.data.list[0].tr, '有痕迹，没完成：测试对象 测试单');
  assert.strictEqual(x.p.data.list[0].canVoid, false); assert.strictEqual(x.p.data.amMore, true);
  x.p.decide(e); assert.strictEqual(x.dialogs[0].title, '已办成'); assert.strictEqual(x.dialogs[0].warn, true);
  x.dialogs[0].success({ confirm: true }); assert.strictEqual(x.dialogs[1].editable, true);
  x.dialogs[1].success({ confirm: true, content: '  ' }); await tick();
  assert(!x.calls.some(c => c[0] === 'reqVerifyDecide'), '空依据不能提交');
  x.p.decide(e); x.dialogs[2].success({ confirm: true }); x.dialogs[3].success({ confirm: true, content: '  合成核对依据  ' }); await tick();
  const write = x.calls.find(c => c[0] === 'reqVerifyDecide'); assert.strictEqual(write[1].why, '合成核对依据');
  assert.strictEqual(write[1].verdict, 'done'); assert.strictEqual(x.p.data.busy, ''); assert.strictEqual(x.p.data.list.length, 0);
  const a = make(true); a.p.onLoad({ kind: 'auditMiss' }); await tick();
  assert.strictEqual(a.titles[0], '审计没写上'); assert(!a.calls.some(c => c[0] === 'qReqVerify'));
  assert.strictEqual(a.p.data.amList[0].fence, true);
  a.fail(); a.p.backfill({ currentTarget: { dataset: { id: 'audit-a' } } }); await tick();
  assert.strictEqual(a.p.data.busy, ''); assert.strictEqual(a.alerts[0][1].message, '服务端拒绝');
  console.log('d1026：核实页普通/审计专页、无权、警示、空依据、成功消项、失败恢复、lite状态通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
// P084 Codex0003§二7：降级判定统一走 utils/lite.js（原桩 board4.js 的 lite 改桩 lite.js）
