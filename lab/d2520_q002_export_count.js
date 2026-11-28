// d2520 · 问002「导出 undefined 张」：aiask 勾选导出键的张数缺省时取 items.length，任何情况不出现 undefined
//   反证 D2520_REVERT=1：把兜底还原成 item.pick.n 直出 → 缺省那几条必须红
const fs = require('fs'), path = require('path');
let w = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/aiask/index.wxml'), 'utf8');
if (process.env.D2520_REVERT === '1') {
  const fx = "'导出 ' + (item.pick.n === undefined || item.pick.n === null ? (item.pick.items.length || 0) : item.pick.n) + ' 张'";
  if (w.indexOf(fx) < 0) { console.log('撤修锚点没找到'); process.exit(3); }
  w = w.split(fx).join("'导出 ' + item.pick.n + ' 张'");
}
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const m = w.match(/bindtap="pickGo">\{\{(item\.pick\.busy \? '生成中' : (.+?))\}\}<\/text>/);
ok(!!m, '找到导出键表达式');
const ev = item => new Function('item', 'return (' + m[1] + ');')(item);
const cases = [
  [{ pick: { n: 3, items: [1, 2, 3, 4] } }, '导出 3 张'],
  [{ pick: { n: 0, items: [1, 2] } }, '导出 0 张'],
  [{ pick: { items: [1, 2, 3, 4] } }, '导出 4 张'],
  [{ pick: { n: null, items: [1, 2] } }, '导出 2 张'],
  [{ pick: { n: undefined, items: [] } }, '导出 0 张'],
];
cases.forEach(([it, want], i) => { let r; try { r = ev(it); } catch (e) { r = 'ERR ' + e.message; } ok(r === want && !/undefined|NaN/.test(r), '#' + (i + 1) + ' ' + JSON.stringify(it) + ' → ' + r); });
ok(/\(item\.pick\.items\.length \|\| 0\)/.test(w), '兜底写在 wxml 里');
console.log(bad ? 'd2520 ❌ ' + bad + ' 项不过' : 'd2520 ✅ 全过');
process.exit(bad ? 1 : 0);
