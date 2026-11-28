// d2482 · 2026-10-17 问058-6／问058-7：待我确认页（pages/losspending）
//   6：算不出（bookFen 为 null／unavail）的待确认，结算毛利格显示「暂不可用」，不许出 -0.00；确认时不传 confirmLossFen。
//   7：kind=dateChange 的行不显示「退回」（wxml wx:if），确认成功提示「已确认」，其余仍「已出账」。
//   9：kind=direct 的行也不显示「退回」；加单页（pages/add、pages/add-tool/logic）返回 lossPending 时提示「已记账，亏损已送领导确认」。
//   12：「低于保本价，出账后这单按亏记账」一行算不出或改日期的行不显示（wx:if）。
// 撤修再红：D2482_REVERT=f6|f7|f9|f12 在内存里把对应处换回修前写法，该组必须红；反向（有账面盈亏的行照旧）仍绿。
'use strict';
const fs = require('fs'), path = require('path');
const REVERT = process.env.D2482_REVERT || '';
const dir = path.join(__dirname, '..', 'miniprogram/pages/losspending');
let js = fs.readFileSync(path.join(dir, 'index.js'), 'utf8');
let wxml = fs.readFileSync(path.join(dir, 'index.wxml'), 'utf8');
const swap = (t, a, b) => { if (t.indexOf(a) < 0) { console.log('撤修锚点没找到：' + a.slice(0, 40)); process.exit(3); } return t.replace(a, b); };
if (REVERT === 'f6') {
  js = swap(js, "unavail ? '暂不可用' : '-' + yuan(lossFen)", "'-' + yuan(lossFen)");
  js = swap(js, "o.unavail ? { id: o.id } : { id: o.id, confirmLossFen: Number(o.bookFen) }", "{ id: o.id, confirmLossFen: Number(o.bookFen) }");
}
if (REVERT === 'f7') {
  wxml = swap(wxml, 'wx:if="{{item.kind !== \'dateChange\' && item.kind !== \'direct\'}}" ', '');
  js = swap(js, "o.kind === 'dateChange' ? '已确认' : '已出账'", "'已出账'");
}
let addJs = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/add/index.js'), 'utf8');
let toolJs = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/add-tool/logic.js'), 'utf8');
if (REVERT === 'f9') {
  addJs = swap(addJs, "if (res && res.lossPending) {", "if (false) {");
  toolJs = swap(toolJs, "if (res && res.lossPending) {", "if (false) {");
}
if (REVERT === 'f12') wxml = swap(wxml, '<view class="note" wx:if="{{!item.unavail && item.kind !== \'dateChange\'}}">', '<view class="note">');
let bad = 0;
const ok = (id, c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + id + ' ' + m); if (!c) bad++; };
const calls = [], toasts = [];
let pageCfg;
const fakeReq = p => {
  if (/api\.js$/.test(p)) return { call: async () => [], modal: o => o.success && o.success({ confirm: true }) };
  if (/submitFlow/.test(p)) return { submitFlow: (a, d) => { calls.push([a, d]); return Promise.resolve({}); } };
  return {};
};
new Function('require', 'Page', 'wx', 'module', js)(fakeReq, c => { pageCfg = c; }, { showToast: o => toasts.push(o.title) }, {});
const page = Object.assign({}, pageCfg, { data: Object.assign({}, pageCfg.data), setData(d) { Object.assign(this.data, d); }, load() {} });
// view 在页面内部：经 load 里的 map 取。这里直接 eval 取出
const viewFn = new Function('require', 'Page', 'wx', 'module', js + '\n;return view;')(fakeReq, () => {}, {}, {});
(async () => {
  console.log('【d2482】待我确认页' + (REVERT ? '（撤修 ' + REVERT + '）' : ''));
  const loss = viewFn({ id: 'a', code: 'CK-A', bookFen: -123400, kind: 'bill', text: '亏', wholeFen: null, minPrice: 0 });
  const un = viewFn({ id: 'b', code: 'CK-B', bookFen: null, unavail: true, kind: 'dateChange', text: '算不出', wholeFen: null, minPrice: 0 });
  const un2 = viewFn({ id: 'b', code: 'CK-B', bookFen: null, kind: 'bill', text: '', minPrice: 0 });
  ok('f6.1', un.cells[0].v === '暂不可用' && !/-0\.00|NaN/.test(JSON.stringify(un.cells)) && un.unavail === true, '算不出的待确认：结算毛利格「暂不可用」，没有 -0.00');
  ok('f6.1b', un2.cells[0].v === '暂不可用', '只有 bookFen 为 null（没带 unavail）也是「暂不可用」');
  ok('f6.2', loss.cells[0].v === '-1,234.00' && loss.cells[0].c === 'dn' && !loss.unavail, '【反向】有账面盈亏的行照旧显示 -1,234.00');
  for (const [r, id] of [[loss, 'f6.3'], [un, 'f6.4']]) {
    calls.length = 0; toasts.length = 0; page.data.list = [r]; page.data.busy = '';
    await page.pass({ currentTarget: { dataset: { i: 0 } } });
    await new Promise(x => setTimeout(x, 5));
    if (id === 'f6.3') ok(id, calls.length === 1 && calls[0][1].confirmLossFen === -123400 && toasts[0] === '已出账', '【反向】有账面盈亏：传 confirmLossFen，提示「已出账」');
    else ok(id, calls.length === 1 && !('confirmLossFen' in calls[0][1]) && toasts[0] === '已确认', '算不出且 dateChange：不传 confirmLossFen，提示「已确认」');
  }
  ok('f7.1', /wx:if="\{\{item\.kind !== 'dateChange'[^}]*\}\}"[^>]*bindtap="back"/.test(wxml), 'wxml：「退回」带 wx:if 排除 dateChange');
  ok('f9.1', /wx:if="\{\{[^}]*item\.kind !== 'direct'[^}]*\}\}"[^>]*bindtap="back"/.test(wxml), 'wxml：「退回」也排除 direct（直发单已发货只能确认）');
  ok('f9.2', /已记账，亏损已送领导确认/.test(addJs) && /res && res\.lossPending/.test(addJs) && /已记账，亏损已送领导确认/.test(toolJs) && /res && res\.lossPending/.test(toolJs), '加单页两处（add、add-tool）：addOrder 返回 lossPending 时提示「已记账，亏损已送领导确认」');
  ok('f9.3', /已提交'/.test(addJs) && /已提交' \+ codeText/.test(toolJs), '【反向】没有 lossPending 时仍是「已提交…」');
  // 问108-P：照 P1 预览，整句红条撤掉，改为金额点开讲解半屏；判据：红条与「低于保本价…」灰字都不许有，且单元格接 openEx、页面挂 xsheet
  const f121 = w => !/class="lossal/.test(w) && !/低于保本价，出账后这单按亏记账/.test(w) && /catchtap="openEx"/.test(w) && /<xsheet/.test(w);
  ok('f12.1', f121(wxml), 'wxml：P1 无整句红条、无「低于保本价」灰字，金额点开讲解半屏');
  ok('f12.1反证', !f121(wxml.replace('<xsheet', '<view class="lossal"></view><xsheet')) && !f121(wxml.replace(/catchtap="openEx"/g, '')), '【反证】塞回红条或去掉点开入口即变红');
  ok('f7.2', /bindtap="pass"/.test(wxml) && !/wx:if[^>]*bindtap="pass"/.test(wxml), '【反向】「知道亏，照出」始终显示');
  console.log(bad ? '\nd2482 ❌ ' + bad + ' 项不过' : '\nd2482 ✅ 全过');
  process.exit(bad ? 1 : 0);
})();
