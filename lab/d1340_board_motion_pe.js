// d1340 · Pe 路看板动效补齐 P102 P104 P105 P107（只改 pages/stock/index.wxss，wxml 零改）
// 查：K3 刷新重播（fup/fdn 叠副本动画，原名保留）、K5 条宽过渡、K6 逐行 90ms 错开且行扫光跟行序、K8 光锥 reduce 关；均有 .lite 与 reduce 关闭；无 blur。
// D1340_ROOT 可指向另一份仓（修前红、撤修红用）。末尾做变异，每个必须红。
const fs = require('fs'), path = require('path');
const ROOT = process.env.D1340_ROOT || path.join(__dirname, '..');
const wxss = fs.readFileSync(path.join(ROOT, 'miniprogram/pages/stock/index.wxss'), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function checks(s) {
  const o = [], t = (c, m) => o.push([!!c, m]);
  const i = s.indexOf('看板动效 K1·K2·K3'), e = s.indexOf('/* ===== BOARD4 begin');
  const b = i > 0 ? s.slice(i, e) : '';
  const red = (b.match(/@media \(prefers-reduced-motion:reduce\)\{[^\n]*/) || [''])[0];
  // 2026-10-11 用户令：看板涨跌百分比胶囊全角色删除，样式随删
  t(!/hbadge|harw|k3[pqhiab]\b/.test(s), 'wxss 里已无 hbadge／harw 及其 K3 动画（P102 随删）');
  t(/\.kmfill,\.fbfill\{transition:width 900ms/.test(b), 'P104 条宽 900ms 过渡');
  t(/\.sjhero\.lite~\.kpiwrap \.kmfill,\.sjhero\.lite~\.fund \.fbfill\{transition:none/.test(b), 'P104 .lite 无过渡');
  t(/\.kmfill,\.fbfill\{transition:none!important\}/.test(red.replace(/\.gicon,\.gt,\.gicon-wrap::after,/, '')), 'P104 reduce 无过渡');
  // P105 逐行 90ms：第 k 行（子节点 4+k）小标 .12+.09(k-1)，行扫光再晚 .9s
  const dl = (k, re) => { const m = b.match(new RegExp(re.replace('N', 4 + k) + '\\{animation-delay:([\\d.]+)s\\}')); return m ? +m[1] : NaN; };
  let seq = true, sweep = true;
  for (let k = 1; k <= 12; k++) {
    const d = dl(k, '\\.dp \\.dp-row:nth-child\\(N\\) \\.dp-chg'), h = dl(k, '\\.dp \\.dp-row\\.hit:nth-child\\(N\\)::after');
    if (Math.abs(d - (.12 + .09 * (k - 1))) > 1e-6) seq = false;
    if (Math.abs(h - (d + .9)) > 1e-6) sweep = false;
  }
  t(seq, 'P105 前 12 行小标逐行晚 90ms');
  t(sweep, 'P105 行扫光比本行小标晚 .9s（跟行序）');
  t(!/nth-child\(n\+7\) \.dp-chg\{animation-delay:\.3s\}/.test(b), 'P105 旧三档错开已去');
  t(/\.dp \.dp-chg\{animation:k6c 560ms/.test(b), 'P105 小标 560ms 弹簧仍在');
  t(/\.lanewrap \.truck\.in::after\{display:none!important\}/.test(red), 'P107 reduce 光锥不显示');
  t(/\.sjhero\.lite~\.lanewrap \.truck\.in::after[^{]*\{display:none/.test(b), 'P107 .lite 不显示');
  t(!/backdrop-filter/.test(b), '动效段无 backdrop-filter');
  return o;
}
console.log('d1340 看板动效 Pe 补齐');
for (const [c, m] of checks(wxss)) ok(c, m);
console.log('变异（每个必须红）');
const muts = [
  ['P104 过渡改 300ms', s => s.replace('transition:width 900ms', 'transition:width 300ms')],
  ['P105 第 3 行错开改 .5s', s => s.replace('nth-child(7) .dp-chg{animation-delay:0.3s}', 'nth-child(7) .dp-chg{animation-delay:0.5s}')],
  ['P105 扫光不跟行序', s => s.replace('nth-child(8)::after{animation-delay:1.29s}', 'nth-child(8)::after{animation-delay:1.02s}')],
  ['P107 reduce 删', s => s.replace('.lanewrap .truck.in::after{display:none!important}', '')],
];
for (const [n, f] of muts) ok(checks(f(wxss)).some(x => !x[0]), '变异红：' + n);
console.log(bad ? '❌ d1340 有 ' + bad + ' 处失败' : '✅ d1340 全过');
process.exit(bad ? 1 : 0);
