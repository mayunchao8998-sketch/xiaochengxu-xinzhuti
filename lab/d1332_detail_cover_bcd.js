// d1332 · P005/P006 单据详情（Pd 路 10-10）：定稿 05——版式 B（提货计划）/C（销售结算单）/D（客户存货单）封面
// 与 A 同一块 slate 着色玻璃（.dh-band），类型胶囊带类型色小点；单帧注 2：告警条右端短标「差」
const fs = require('fs'); const path = require('path');
const ROOT = process.env.PD_ROOT || path.resolve(__dirname, '..');
const R = f => fs.readFileSync(path.join(ROOT, 'miniprogram', f), 'utf8');
let bad = 0; const ok = (c, m) => { console.log((c ? '  ✔ ' : '  ✗ ') + m); if (!c) bad++; };
const W = R('pages/detail/index.wxml'), S = R('pages/detail/index.wxss');
const wrapped = k => new RegExp('<view class="dh-band dhx">\\s*<view class="doctype[^"]*">' + k + '[\\s\\S]*?<view class="dhero').test(W);
ok(wrapped('提货计划'), 'B 提货计划：类型胶囊＋大数在 slate 封面内');
ok(wrapped('销售结算单'), 'C 销售结算单：同上');
ok(wrapped('客户存货'), 'D 客户存货单：同上');
ok(/\.dhx \.doctype::before\{[^}]*border-radius:50%/.test(S) && /\.dhx \.dhero \.big\{[^}]*var\(--sand-2\)/.test(S), '封面内胶囊有类型色小点、大数白字');
ok(/\.v2 \.dh-band\{[^}]*--v2-slate/.test(S), '.dh-band 在 .v2 下是 slate 着色玻璃（B/C/D 共用）');
ok(/\.v2 \.dh-kind::before\{[^}]*#6F8C7B/.test(S), 'A 入库单类型胶囊带 --in-fill 小点');
ok(/<view class="alerth" bindtap="toggleAlert">[^\n]*<text class="abtag">差<\/text><\/view>/.test(W), '告警条右端短标「差」');
ok((W.match(/wx:if="\{\{(?:!noMoney && )?ready && (plan|settle|cs) && !o\}\}"/g) || []).length === 3, '三版式 wx:if 不动');
console.log(bad ? `❌ d1332 ${bad} 项不过` : '✅ d1332 全过'); process.exit(bad ? 1 : 0);
