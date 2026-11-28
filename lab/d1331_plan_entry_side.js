// d1331 · P002 客户提计划页入口（Pd 路 10-10）：定稿 02 入口帧——「单车」主动作（灰绿渐变 .main）、「多车」次动作，两颗并排等宽
const fs = require('fs'); const path = require('path');
const ROOT = process.env.PD_ROOT || path.resolve(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, 'miniprogram', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const W = R('pages/plan/index.wxml'), S = R('pages/plan/index.wxss');
ok(/<view class="entrow[^"]*"><view class="[^"]*\bpbtn main" data-m="single" bindtap="setMode">单车<\/view><view class="[^"]*\bpbtn sub" data-m="multi" bindtap="setMode">多车<\/view><\/view>/.test(W), '入口一行：单车 .main ＋ 多车 .sub，同一 entrow');
ok(/\.entrow\{[^}]*display:flex/.test(S) && /\.entrow \.pbtn\{[^}]*flex:1 1 0/.test(S), '并排等宽');
ok(/\.v2 \.pbtn\.main\{background:var\(--pb\)/.test(S), '.main 在 .v2 下走灰绿渐变 --pb');
ok((W.match(/bindtap="setMode"/g) || []).length === 2, 'setMode 入口仍两个，业务不动');
console.log(bad ? `❌ d1331 ${bad} 项不过` : '✅ d1331 全过'); process.exit(bad ? 1 : 0);
