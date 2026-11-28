// d5640 · 问450 寄存货入口本版隐藏（11-02 用户原话「这一版隐藏」）
// 问1184-02 寄存货取消、pages/unitstock 已删：原①我的页格／②二级页／④反证随页退役（原文见 docs/问1184-03-演练退役清单-C组.md），本件只留③ AI 页「今天先办」入口里没有寄存货。
const path = require('path'), fs = require('fs');
require('./mpload');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const ROOT = path.join(__dirname, '..');
const rd = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
global.wx.navigateBack = () => {};

(async () => {
  console.log('\n【d5640】问450 寄存货入口本版隐藏');
  console.log('\n③ AI 页「今天先办」：任何岗位入口里没有寄存货');
  const at = require('../miniprogram/pages/aiask/aitoday.js');
  const names = [];
  ['boss', 'sales', 'keeper', 'purchase', 'admin', 'guest'].forEach(r => [false, true].forEach(csu => (at.entriesOf ? at.entriesOf(r, csu) : []).forEach(e => names.push(e.label))));
  ok(at.entriesOf && names.length > 0 && names.indexOf('寄存货') < 0, 'aitoday 各岗入口（含集采／本部物采）没有「寄存货」（' + names.length + ' 个入口）');
  const cs = at.entriesOf('purchase', true);
  ok(cs.length === 1 && cs[0].label === '询价', '集采／本部物采只剩「询价」');
  ok(!/unitstock\/owners/.test(rd('miniprogram/pages/aiask/aitoday.js').replace(/\/\/[^\n]*/g, '')), 'aitoday 源码不再链到 unitstock/owners');

  console.log(bad ? '\n❌ d5640 有 ' + bad + ' 处不对' : '\n✅ d5640 全部通过');
  process.exitCode = bad ? 1 : 0;
})().catch(e => { console.log('❌ 异常', e && e.stack || e); process.exit(1); });
