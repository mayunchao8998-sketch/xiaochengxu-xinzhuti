// d6201 · 问796：「山晋智能体建议」入口右侧胶囊写「N 条建议」，不再借首页签名（待处理／待我决定／待核数量…）。
// 反证：D6201_MUT=old（label 回借首页签）／anytype（any＝false 也改成条建议，丢了页签名）／pending（组件里写死待处理）都必须红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = path.join(__dirname, '..', 'miniprogram');
const MUT = process.env.D6201_MUT || '';
let fail = 0; const ok = (c, m) => { if (!c) { fail++; console.log('FAIL ' + m); } else console.log('ok   ' + m); };
let src = fs.readFileSync(path.join(R, 'utils/aiTradeCount.js'), 'utf8');
if (MUT === 'old') src = src.replace("any ? '条建议' : first.label", 'first.label');
if (MUT === 'anytype') src = src.replace("any ? '条建议' : first.label", "'条建议'");
const T = { read: (a) => a === 'tradeConfig' ? Promise.resolve(cfg) : Promise.resolve({ ok: true, data: { counts: { mine: 2 } } }) };
const TB = require(path.join(R, 'utils/aiTradeTabs.js'));
let cfg;
const mod = { exports: {} };
vm.runInNewContext(src, { module: mod, require: n => /aiTradeTabs/.test(n) ? TB : T, Promise, Number });
const C = mod.exports;
let comp = fs.readFileSync(path.join(R, 'components/ai-entry/index.js'), 'utf8');
if (MUT === 'pending') comp = comp.replace("r.n + ' ' + r.label", "r.n + ' 待处理'");
(async () => {
  for (const role of ['boss', 'admin', 'sales', 'purchase', 'keeper', 'guest']) {
    cfg = { ok: true, data: { role, scopeLabel: '' } };
    const r = await C.mineCount(true);
    ok(r.state === 'ok' && r.label === '条建议', role + '：入口胶囊 label＝条建议');
    const r0 = await C.mineCount(false);
    ok(r0.label === TB.tabsOf(role)[0].label, role + '：any＝false 仍给首页签名（页签文案不动）');
  }
  // 经组件渲染出来的胶囊文案
  let def; const sb = { Component: d => { def = d; }, wx: { getStorageSync: () => 'admin' }, require: n => /aiTradeCount/.test(n) ? C : /draft/.test(n) ? { aiKey: () => 'k' } : { lite: () => false }, console };
  vm.runInNewContext('const require=this.require;' + comp, sb);
  const self = { properties: { for: 'boss,admin' }, data: {}, setData(o) { Object.assign(this.data, o); } };
  Object.keys(def.methods).forEach(k => { self[k] = def.methods[k]; });
  cfg = { ok: true, data: { role: 'admin', scopeLabel: '' } };
  await def.methods.refresh.call(self);
  ok(self.data.cap === '2 条建议', '运维胶囊：2 条建议（实际「' + self.data.cap + '」）');
  ok(!/待处理/.test(self.data.cap), '胶囊里不再有「待处理」');
  // 入口行的全部宿主：都走 ai-entry 组件，没有谁自己拼胶囊文案
  const cp = ['components/pg-approve/index.wxml', 'components/pg-approve/index.wxml', 'pages/planexport/index.wxml', 'pages/list-tool/pg-myplan/index.wxml', 'pages/aiask/index.wxml'];
  cp.forEach(p => { const x = fs.readFileSync(path.join(R, p), 'utf8'); ok(/<ai-entry/.test(x) && !/\{\{[^}]*\}\}\s*待处理/.test(x), p + '：用 ai-entry、没有自拼「待处理」胶囊'); });
  console.log(fail ? 'd6201 红 ' + fail : 'd6201 全绿'); process.exit(fail ? 1 : 0);
})();
