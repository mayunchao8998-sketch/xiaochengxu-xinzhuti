// d1892 · 2026-10-15 G03/G04 前端接线：aiask 卖还是压卡 + aiprio 页。小程序跑不起来，这里用 vm 跑真页面 JS 的排版函数 + 查模板/注册。
// 反证：每条关键判断，把对应源码改回去，对应断言必须红（不删探针、不改期望）。
const fs = require('fs'), path = require('path'), vm = require('vm');
const R = p => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
let bad = 0, n = 0;
const ok = (c, m) => { n++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const stubReq = () => new Proxy(function () {}, { get: () => stubReq(), apply: () => stubReq() });
function ctx(src) {
  const c = { Page: () => {}, console, wx: {}, require: id => /ai\.js$/.test(id) ? { askFull: () => Promise.resolve(null) } : stubReq(), getApp: () => ({}), setTimeout, clearTimeout, Date, Math };
  vm.createContext(c); vm.runInContext(src, c); return c;
}
function suite(S) {
  const a = ctx(S.askJs), P = ctx(S.prioJs);
  const okSh = { status: 'ok', quote: 910, tons: 30, rangeLabel: '挂牌价统计，不是成交预测', range: { low: 900, high: 950 }, cases: [{ days: 0, interest: 0, pnl: -2700 }, { days: 30, interest: 405, pnl: -3105 }, { days: 60, interest: 810, pnl: -3510 }] };
  const v = a.shapeSell(okSh);
  ok(v && v.ok && v.cells.map(c => c.v).join() === '-2,700.00,-3,105.00,-3,510.00' && v.cells.every(c => c.neg), 'G03 三格：-2,700.00/-3,105.00/-3,510.00（元 2 位加千分位）且全标红');
  ok(v.ints.join() === '0.00,405.00,810.00', 'G03 新增利息行 0.00/405.00/810.00');
  ok(v.head === '锁定盈亏' && v.hq === '910.00' && v.ht === '30.000' && !/·/.test(v.head), 'G03 头：锁定盈亏；按现价 910、数量 30 吨进数格（问080-⑤ 不再用「·」串数字）');
  ok(v.range && v.range.text === '900.00～950.00' && v.range.label === '挂牌价统计，不是成交预测', 'G03 挂牌区间与口径标签');
  const nq = a.shapeSell({ status: 'unavailable', label: '暂不可算', reasons: ['NO_QUOTE'], cases: [], range: { low: 900, high: 950 }, rangeLabel: '挂牌价统计，不是成交预测' });
  ok(nq && !nq.ok && nq.pill === '缺报价，不给结论' && nq.cells.every(c => c.v === '缺报价' && c.warn) && !nq.head && !nq.ints && nq.range, 'G03 缺报价：三格缺报价、胶囊、无按现价、区间仍在');
  const fn = a.shapeSell({ status: 'unavailable', label: '暂不可算', reasons: ['FIFO_NOT_READY'], cases: [] });
  ok(fn && fn.cells.every(c => c.v === '暂不可算') && !/\d/.test(fn.cells.map(c => c.v).join('')), 'G03 先进先出未就绪：暂不可算，无数');
  ok(a.shapeSell(undefined) === null, '无 sellhold 不出卡');
  ok(/class="shc fin"/.test(S.askWxml) && /item\.sh\.range\.label/.test(S.askWxml) && /新增利息/.test(S.askWxml), 'aiask 模板有 G03 卡、口径、新增利息');
  ok(/\.lite \.shc\{/.test(S.askWxss), 'G03 卡有 .lite 降级帧');
  ok(/去提计划/.test(S.askJs) && /pages\/aiprio\/index/.test(S.askJs), 'aiask 回答带「去提计划」与 G04 入口');
  // G04
  const pr = { status: 'ok', unit: false, layerLabel: '账面成本层，不是实物批次', rows: [{ spec: 'S12', tons: 30, band: '31–60 天', daily: 56.3, pnl: -2492.4, layers: [{ no: 1, price: 1000, tons: 40 }] }] };
  const pv = P.shapePrio(pr);
  ok(pv.ok && pv.rows[0].layers[0].k === '层 1' && pv.rows[0].layers[0].price === '1,000.00' && pv.rows[0].layers[0].tons === '40.000' && pv.rows[0].tons === '30.000' && pv.rows[0].daily === '56.30' && pv.layerLabel === '账面成本层，不是实物批次', 'G04 公司领导：层展开、标签');
  const up = P.shapePrio({ status: 'ok', unit: true, rows: [{ spec: 'S12', tons: 30, band: '31–60 天', daily: 56.3 }] });
  ok(up.unit && up.rows[0].layers.length === 0 && !up.layerLabel, 'G04 分公司／部门：无层、无标签');
  ok(!P.shapePrio({ status: 'unavailable', rows: [] }).ok, 'G04 暂不可算不出表');
  ok(/"root": "pages\/aiprio"/.test(S.appJson), 'aiprio 已注册为分包页');
  ok(/wx:if="\{\{!loading && ok && !unit\}\}" wx:for="\{\{rows\}\}"/.test(S.prioWxml) && /open === item\.i\}\}/.test(S.prioWxml) && /建议 吨/.test(S.prioWxml) && /库龄档/.test(S.prioWxml) && /每日利息 元/.test(S.prioWxml), 'aiprio 模板：列头、展开仅非单位视图');
}
const base = { askJs: R('miniprogram/pages/aiask/index.js'), askWxml: R('miniprogram/pages/aiask/index.wxml'), askWxss: R('miniprogram/pages/aiask/index.wxss'), prioJs: R('miniprogram/pages/aiprio/index.js'), prioWxml: R('miniprogram/pages/aiprio/index.wxml'), appJson: R('miniprogram/app.json') };
suite(base);
// 反证
const rev = [
  ['缺报价仍给数', { askJs: base.askJs.replace("v: noQuote ? '缺报价' : '暂不可算'", "v: '0'") }, 'askJs'],
  ['单位视图带层', { prioJs: base.prioJs.replace("(x.layers || [])", "(x.layers || [{no:9,price:1,tons:1}])") }, 'prioJs'],
  ['未注册页', { appJson: base.appJson.replace('"root": "pages/aiprio"', '"root": "pages/aiprioX"') }, 'appJson'],
  ['亏损不标红', { askJs: base.askJs.replace("neg: !!(c[i] && c[i].pnl < 0)", "neg: false") }, 'askJs']
];
rev.forEach(([name, patch, key]) => {
  if (patch[key] === base[key]) { n++; bad++; console.log('  ❌ 反证锚点未命中：' + name); return; }
  const b0 = bad, n0 = n; const saveLog = console.log; let red = 0; console.log = (s) => { if (/❌/.test(s)) red++; };
  try { suite(Object.assign({}, base, patch)); } catch (e) { red++; }
  console.log = saveLog; bad = b0; n = n0;
  n++; console.log((red > 0 ? '  ✅ ' : '  ❌ ') + '反证：' + name + ' → 断言变红（' + red + ' 条）'); if (!red) bad++;
});
console.log(bad ? '❌ d1892 有失败（' + bad + '）' : '✅ d1892 全部通过（共 ' + n + ' 条）');
process.exit(bad ? 1 : 0);
