// 演练三六五〇 · 2026-10-24 问099（用户令）：看板「规格结存」结存为 0 的规格不显示，有了库存再显示。
// 守：模板循环 specsShow、空态跟 specsShow；过滤式只滤掉「吨 0、件 0、没锁」三者全空的行，超卖负数、已锁照出；specs 原样给导出。
// 反证：循环改回 specs、过滤丢负数、过滤丢已锁，必须变红。
require('./rep_gate'); // 问1104-28：反证替换命中闸（.rg＝.replace＋没命中就记红）
const fs = require('fs');
const path = require('path');
const P = path.join(__dirname, '..', 'miniprogram', 'pages', 'stock');
const wxml = fs.readFileSync(path.join(P, 'index.wxml'), 'utf8');
const js = fs.readFileSync(path.join(P, 'index.js'), 'utf8');
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
function check(W, J, tag) {
  let b = 0; const k = (c) => { if (!c) b++; };
  k(/<view class="sblk[^"]*" wx:for="\{\{specsShow\}\}" wx:key="spec">/.test(W));   // 问108-16：每行外包 sblk（srow 在内），循环仍是 specsShow
  k(!/wx:for="\{\{specs\}\}"/.test(W));
  k(/<emptydraw show="\{\{!loading && specsShow\.length === 0 && !error\}\}"/.test(W));
  const m = J.match(/specsShow: specs\.filter\((x => [^)]*)\)/);
  k(!!m);
  k(/\n    specsShow: \[\],\n/.test(J));
  k(/\n        specs,\n/.test(J));   // 原 specs 照旧下发（导出现货图、在库计数用）
  if (m) {
    const f = eval(m[1]);
    const rows = [
      { left: 0, pieces: 0, lockText: '' },          // 隐
      { left: 2.344, pieces: 1, lockText: '' },      // 显
      { left: -0.18, pieces: 0, lockText: '' },      // 超卖照显
      { left: 0, pieces: 0, lockText: '1.000' },     // 已锁照显
      { left: 0, pieces: 2, lockText: '' }           // 件数不平照显
    ];
    const got = rows.map(r => !!f(r)).join(',');
    k(got === 'false,true,true,true,true');
  }
  return b;
}
ok(check(wxml, js) === 0, '现行代码：循环 specsShow、空态跟 specsShow、零行隐、负数/已锁/件数不平照显、specs 原样下发');
// 反证
ok(check(wxml.rg('wx:for="{{specsShow}}"', 'wx:for="{{specs}}"'), js) > 0, '反证①循环改回 specs 必红');
ok(check(wxml, js.rg('x.left !== 0', 'x.left > 0')) > 0, '反证②过滤丢掉超卖负数必红');
ok(check(wxml, js.rg(' || x.lockText', '')) > 0, '反证③过滤丢掉已锁必红');
ok(check(wxml.rg('specsShow.length === 0', 'specs.length === 0'), js) > 0, '反证④空态跟回 specs 必红');
console.log(bad ? '❌ d3650 有 ' + bad + ' 项不过' : '✅ d3650 全过');
process.exit(bad ? 1 : 0);
