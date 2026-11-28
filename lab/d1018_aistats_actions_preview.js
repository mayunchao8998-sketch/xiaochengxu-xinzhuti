const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const base = path.join(__dirname, '../miniprogram/pages/aistats/index');
function make(role) {
  let p, reply = { ok: false, msg: '测试失败' }, statsFail = false;
  const modals = [], toasts = [], signs = [], sent = [];
  const s = { byAction: { assistant: { calls: 10, ok: 8 } }, a1: { checked: 2, match: 1, manual: 1, mismatch: 1, qaFlags: 0 }, a2: { ai: { total: 5, rate: 80 }, rule: { rate: 60 }, shadowed: 2, flagged: 1 }, b1: { due: 3, predictions: 4, hitRate: 66.7 }, b2: {}, l4: { flagged: 2 }, roles: [{ role: 'sales', name: '业务经理', limit: { calls: 30, tokens: 50000 }, used: { calls: 12, tokens: 12000 } }] };
  vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
    Page: x => { p = x; }, console: { error() {} },
    wx: { getDeviceInfo: () => ({ benchmarkLevel: 10 }), showToast: o => toasts.push(o), navigateBack() {} },
    require: n => n.endsWith('/lite.js') ? require('./litestub')({ benchmarkLevel: 10 }) : n.endsWith('/ai.js') ? { ask: () => Promise.resolve(statsFail ? null : s), askFull: (a, d) => { sent.push([a, d]); return Promise.resolve(reply); }, config: () => Promise.resolve({ enabled: false }) } : n.endsWith('/role.js') ? { getRole: () => role } : { modal: o => modals.push(o) }
  });
  p.setData = (d, cb) => { Object.assign(p.data, d); if (cb) cb(); };
  p.selectComponent = () => ({ play: t => signs.push(t) });
  return { p, modals, toasts, signs, sent, reply: r => { reply = r; }, statsFail: () => { statsFail = true; } };
}
const tick = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };
(async () => {
  const b = make('boss'); b.p.onLoad(); await tick();
  assert.strictEqual(b.p.data.allowed, true); assert.strictEqual(b.p.data.admin, false);
  assert.strictEqual(b.p.data.kpi[0].v, '10'); assert.strictEqual(b.p.data.kpi[2].v, '3');
  b.p.openQuota({ currentTarget: { dataset: { i: 0 } } }); assert.strictEqual(b.p.data.qOpen, false);
  b.statsFail(); await b.p.load(); assert(/^加载失败 E-[0-9A-Z]{4}$/.test(b.p.data.error), '页面级错误条：加载失败 E-xxxx（问205-67b），实际：' + b.p.data.error);
  const a = make('admin'); a.p.onLoad(); await tick(); assert.strictEqual(a.p.data.admin, true);
  a.p.openQuota({ currentTarget: { dataset: { i: 0 } } });
  assert.strictEqual(a.p.data.qCalls, '30'); assert.strictEqual(a.p.data.qTokens, '5');
  a.p.qInCalls({ detail: { value: '40' } }); a.p.closeQuota();
  assert.strictEqual(a.modals.at(-1).title, '不保存就关掉？'); assert.strictEqual(a.p.data.qOpen, true);
  a.modals.at(-1).success({ confirm: false }); assert.strictEqual(a.p.data.qOpen, true);
  a.p.saveQuota(); await tick(); assert.strictEqual(a.modals.at(-1).title, '没保存成功');
  assert.strictEqual(a.p.data.qOpen, true); assert.strictEqual(a.p.data.qCalls, '40');
  a.reply({ ok: true }); a.p.saveQuota(); await tick();
  assert.strictEqual(a.p.data.qOpen, false); assert.strictEqual(a.signs.at(-1), '已保存');
  const cfgSent = a.sent.filter(x => x[0] === 'setAiConfig').at(-1); assert.ok(cfgSent, '没发出 setAiConfig'); assert.strictEqual(cfgSent[1].roleLimits.sales.tokens, 50000);   // 2026-10-17 运维进页面后会多发 examStatus，按动作名取
  a.reply({ ok: false }); a.p.toggle({ currentTarget: { dataset: { f: 'enabled' } }, detail: { value: true } }); await tick();
  assert.strictEqual(a.toasts.at(-1).title, '没改成功'); assert.strictEqual(a.p.data.cfg.enabled, false);
  a.reply({ ok: true, data: { model: { model: '合成模型' } } });
  a.p.runOp({ currentTarget: { dataset: { op: 'ping' } } }); await tick();
  assert.strictEqual(a.p.data.busy, ''); assert.strictEqual(a.modals.at(-1).title, 'AI 自检');
  assert.strictEqual(a.modals.at(-1).content, '模型可用：合成模型');
  console.log('d1018：AI统计领导只读、运维额度半屏/失败保留/成功、开关失败、自检状态契约通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
// P084 Codex0003§二7：降级判定统一走 utils/lite.js，按本演练机型桩跑真判定
