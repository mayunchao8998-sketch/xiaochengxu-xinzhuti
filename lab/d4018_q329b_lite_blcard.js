// -*- coding: utf-8 -*-
// d4018 · 补2（审核派）：流水页 .lite 降级帧下 .card.bl-card 被 .page.v2.lite .card（!important，特异性更高）盖回灰底带边框
//   同类扫全站：.card.<修饰> 写 background:transparent !important 的只此 1 处；其余 .lite .card 规则无透明修饰被盖
//   反证：撤掉 .page.v2.lite .card.bl-card 这条必须变红
const fs = require('fs'), path = require('path');
const S = fs.readFileSync(path.join(__dirname, '../miniprogram/pages/list/index.wxss'), 'utf8');
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log('\u274c ' + m); } };
// 问1276-03 重钉：问1199（e8b26f5bf，流水页按 V2 预览重排）把 bl-card 由透明改为白玻璃 .72，.lite 复位随之改为 rgba(255,255,255,.72)；
//   判据仍要求高特异性复位 !important 压过 .page.v2.lite .card，并更严：底色必须是 .72 白、不许回到灰底，且仍无边框无阴影
const has = s => /\.page\.v2\.lite \.card\.bl-card\{[^}]*background:rgba\(255,255,255,\.72\) !important[^}]*border:none !important[^}]*box-shadow:none !important/.test(s);
ok(has(S), '.lite 下 bl-card 需有高特异性透明复位（压过 .page.v2.lite .card）');
const gen = S.replace(/\.page\.v2\.lite \.card\.bl-card\{[^}]*\}\n?/, '');
ok(gen !== S && !has(gen), '反证：撤复位没变红');
// 同类扫全站：.card.<修饰> 写底色 !important 的（透明或白玻璃）共 1 处，只此 bl-card，其余 .lite .card 修饰无被盖
const cnt = (S.match(/^\.card\.[\w-]+\{[^}]*background:[^;]*!important/gm) || []).length;
ok(cnt === 1, '同类底色修饰共 1 处，现 ' + cnt);
const grey = S.replace(/(\.page\.v2\.lite \.card\.bl-card\{[^}]*background:)rgba\(255,255,255,\.72\)/, '$1#F6F6F4');
ok(grey !== S && !has(grey), '反证：复位改回灰底必须变红');
if (!fails) console.log('\u2705 d4018 全部通过（4 项）');
process.exit(fails ? 1 : 0);
