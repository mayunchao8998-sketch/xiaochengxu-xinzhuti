// d1612 · E18 路（10-10）：业务页 AI 暂不可用时入口置灰＋「暂不可用」状态点、聊天页输入条置灰；总开关关＝入口整个不出现（规则 19）；闻喜库不动
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const { mkPage } = require('./mpload');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const W = globalThis.wx; let role = 'sales', route = 'pages/stock/index', cfg = { on: true };
W.getStorageSync = k => (k === 'user_role' ? role : '');
W.cloud.callFunction = async ({ name, data }) => (name === 'ai' && data.action === 'aiConfig' ? { result: { ok: true, data: cfg } } : { result: { ok: true, data: 0 } });
globalThis.getCurrentPages = () => [{ route }];
async function bar(r, rt, c) { role = r; route = rt; cfg = c; const x = mkPage('custom-tab-bar/index.js', { call: async () => 0 }); Object.assign(x, x.methods); x.refresh(); await sleep(120); return x.data; }
const MP = p => fs.readFileSync(path.join(__dirname, '../miniprogram', p), 'utf8');
function aiask(down) {
  let p, role = 'sales';
  vm.runInNewContext(MP('pages/aiask/index.js'), { Page: o => p = o, console, setTimeout, clearTimeout, setInterval, clearInterval, wx: { getDeviceInfo: () => ({ platform: 'ios', benchmarkLevel: 50 }), getWindowInfo: () => ({ windowHeight: 800 }), getSystemInfoSync: () => ({}) },
    require: n => n.endsWith('/x793_keep.js') ? require('../miniprogram/pages/aiask/x793_keep.js') : n.endsWith('/lite.js') ? require('./litestub')({ platform: 'ios', benchmarkLevel: 50 }) : n.endsWith('/ai.js') ? { config: () => Promise.resolve({ on: true, tempDown: down, leftCalls: 20 }), askFull: () => Promise.resolve({ ok: true, data: { quicks: [] } }) } : n.endsWith('/role.js') ? { getRole: () => role } : n.endsWith('/draft.js') ? { aiKey: () => 'k' } : n.endsWith('/micguard.js') ? require('../miniprogram/utils/micguard.js') : n.endsWith('/x088_carry.js') ? require('../miniprogram/pages/aiask/x088_carry.js') : /^\.\/(aicomp|x088_cp|x088a_input|x088b_\w+|x088c_\w+)\.js$/.test(n) ? require('../miniprogram/pages/aiask/' + n.slice(2)) : {} });   // 问092-22 fb：页面直接用这两个纯函数模块，桩给 {} 会让 onLoad 掉进 catch，改给真模块
  p.data = JSON.parse(JSON.stringify(p.data)); p.setData = o => Object.assign(p.data, o); return p;
}
(async () => {
  console.log('\n【d1612】AI 暂不可用的业务页显示');
  // ① 入口：暂不可用＝灰＋状态点，仍显示；正常＝不灰
  let d = await bar('sales', 'pages/stock/index', { on: true, tempDown: true });
  assert.strictEqual(d.aiShow, true); assert.strictEqual(d.aiDown, true);
  d = await bar('sales', 'pages/stock/index', { on: true, tempDown: false });
  assert.strictEqual(d.aiShow, true); assert.strictEqual(d.aiDown, false);
  d = await bar('sales', 'pages/stock/index', { on: true });
  assert.strictEqual(d.aiDown, false, '服务端没给 tempDown＝不灰');
  console.log('  ✅ 暂不可用：入口仍在、置灰（aiDown）；正常或没给：不灰');
  // ② 总开关关＝整个不出现，哪怕同时 tempDown
  d = await bar('sales', 'pages/stock/index', { on: false, tempDown: true });
  assert.strictEqual(d.aiShow, false); assert.ok(!d.aiDown, '关着的不再显示灰');
  for (const r of ['boss', 'admin', 'keeper', 'purchase', 'guest']) {
    const home = { boss: 'pages/planapprove/index', guest: 'pages/customer/index' }[r] || 'pages/stock/index';
    const x = await bar(r, home, { on: false, tempDown: true }); assert.strictEqual(x.aiShow, false, r);
  }
  console.log('  ✅ 总开关关：入口整个不出现（各岗位，规则 19），不会变成一个灰的');
  // ③ 闻喜库不动
  d = await bar('wenxi', 'pages/wxtask/index', { on: true, tempDown: true });
  assert.strictEqual(d.aiShow, false);
  console.log('  ✅ 闻喜库：仍不放入口');
  // ④ 版面
  const X = MP('custom-tab-bar/index.wxml').replace(/<!--[\s\S]*?-->/g, ''), C = MP('custom-tab-bar/index.wxss');
  assert.ok(/class="aib [^"]*\{\{aiDown \? 'down' : ''\}\}/.test(X) && /<text class="tag">\{\{aiDown \? '暂不可用' : '问AI'\}\}<\/text>/.test(X));
  assert.ok(/\.aib\.down\s/.test(C) && /\.aib\.down \.tag/.test(C));
  console.log('  ✅ 入口：置灰 class＋标签换「暂不可用」，样式在 wxss');
  // ⑤ 聊天页
  let a = aiask(true); a.onLoad(); await sleep(20);
  assert.strictEqual(a.data.on, true); assert.strictEqual(a.data.down, true);
  a = aiask(false); a.onLoad(); await sleep(20); assert.strictEqual(a.data.down, false);
  const K = MP('pages/aiask/index.wxml').replace(/<!--[\s\S]*?-->/g, '');
  assert.ok(/<view class="bar \{\{down \? 'down' : ''\}\} \{\{barMulti && input \? 'multi' : ''\}\}" wx:else>/.test(K), '输入条跟 down');  // 11-01 问411：思考态输入条整条收起（与 .thkd 互斥 wx:else），去掉 thk 可选段，多行类改为必有（barMulti 已显式传入 inbar），只放行这一种确切写法  // 10-29 问147-1 输入条加了多行 class，只放行这一种确切写法
  assert.ok(/class="dotst"[^>]*wx:if="\{\{down\}\}"/.test(K) && /暂不可用/.test(K));
  assert.ok(/disabled="\{\{\(typing && !fx\.queue\) \|\| usedUp \|\| down\}\}"/.test(K) && (K.match(/<textarea[^>]*class="inp"/g) || []).length === 1 && /<textarea[^>]*class="inp"[^>]*disabled="\{\{\(typing && !fx\.queue\) \|\| usedUp \|\| down\}\}"/.test(K), '暂不可用时输入框不可输入');
  assert.ok(/\.bar\.down/.test(MP('pages/aiask/index.wxss')));
  console.log('  ✅ 聊天页：暂不可用＝输入条置灰、不可输入、带「暂不可用」状态点；正常不灰');
  // ⑥ 没有说明句：暂不可用文案只有这四个字
  assert.deepStrictEqual((K.match(/暂不可[^<"']*/g) || []).filter((v, i, s) => s.indexOf(v) === i), ['暂不可用']);
  assert.ok(!/暂不可用[，。,]|稍后再试|请稍后/.test(X + K.slice(K.indexOf('dotst') - 40, K.indexOf('dotst') + 120)));
  console.log('  ✅ 无说明句：只有「暂不可用」四个字');
  // ⑦ .lite
  console.log('d1612：暂不可用置灰＋状态点、关则不出现、闻喜库不动、聊天页输入条置灰、无说明句 通过；真机未验');
})().catch(e => { console.error(e); process.exitCode = 1; });
