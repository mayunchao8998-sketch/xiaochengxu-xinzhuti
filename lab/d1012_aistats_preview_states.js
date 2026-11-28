const assert = require('assert'), fs = require('fs'), vm = require('vm'), path = require('path');
const base = path.join(__dirname, '../miniprogram/pages/aistats/index');
const empty = { byAction: {}, a1: { mismatch: 0, qaFlags: 0, checked: 0, match: 0, manual: 0 }, a2: { ai: { total: 0 }, rule: {}, shadowed: 0, flagged: 0 }, b1: { due: 0, predictions: 0 }, b2: {}, l4: { flagged: 0 }, roles: [] };
let p, auditFail = false, calls = 0;
vm.runInNewContext(fs.readFileSync(base + '.js', 'utf8'), {
  Page: x => { p = x; }, console: { error() {} },
  wx: { showToast() {}, navigateBack() {}, getDeviceInfo: () => ({ benchmarkLevel: 10 }) },
  require: n => n.endsWith('/ai.js') ? { ask: a => { calls++; return a === 'aiStats' ? Promise.resolve(empty) : auditFail ? Promise.reject(new Error('查询失败')) : Promise.resolve({ rows: [] }); }, config: () => Promise.resolve(null) } : n.endsWith('/role.js') ? { getRole: () => 'sales' } : {}
});
p.setData = d => Object.assign(p.data, d);
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
(async () => {
  p.onLoad(); assert.strictEqual(calls, 0, '无权岗位不得请求统计');
  assert.strictEqual(p.data.allowed, false, '无权岗位整页不得渲染');
  await p.load();
  assert.strictEqual(p.data.rows.length, 0, '零调用必须出定稿空态，不能塞两行零统计');
  assert.strictEqual(p.data.kpi[0].v, '0');
  p.runAudit(); await tick(); assert.strictEqual(p.data.auDone, true);
  auditFail = true; p.runAudit();
  assert.strictEqual(p.data.auDone, false, '新查询尚未返回不能显示没有查到');
  await tick(); assert.strictEqual(p.data.auErr, '没取到数据，请稍后重试');
  const w = fs.readFileSync(base + '.wxml', 'utf8');
  // 10-10 随 V2 合并：根 view 前带版本标记类 vbN（aistats 根为 vb2）
  assert(/<view class="(?:vb\d+ )?page[^>]*wx:if="\{\{allowed\}\}"/.test(w));
  assert(w.includes('auDone && !auErr && !auBusy && !auRows.length'));
  assert(!w.includes('wx:for="{{metrics}}"'), '定稿不画内部集合口径说明');
  assert(/class="lrow lhead"[^>]*wx:if="\{\{rows\.length\}\}"/.test(w), '按功能非空表必须有定稿列头');
  assert(/class="ln">调用次数<\/text>/.test(w) && /class="lo">成功（%）<\/text>/.test(w));
  assert.strictEqual((w.replace(/<!--[^]*?-->/g, '').match(/>岗位额度<\/view>/g) || []).length, 1, '定稿仅保留一处岗位额度标题');
  console.log('d1012：AI统计无权隐藏、真实空态、审计失败不冒充空结果通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
