// d926 客户现货（pages/customer 与 components/pg-spot）能不能吃到全局 V2：只下结论，不改结构。
// 结论一：全局 V2 段写在 app.wxss 末尾（页直接吃，pg-spot 自己 @import /app.wxss 一并带上）；灯珠选择器是双类加权，不需要根标记类。
// 结论二：这两处根节点不带 lite（首屏快照冻结，preflight 四十二／四十四），所以 .lite 变量继承到不了——精简模式下这两颗灯仍是完整光环。
require('./rep_gate');
const fs = require('fs'), path = require('path');
const R = path.join(__dirname, '..', 'miniprogram'), rd = p => fs.readFileSync(path.join(R, p), 'utf8');
const MUT = process.env.D926_MUT;
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('✗ ' + m); } };
let app = rd('app.wxss'), v2 = app;
if (MUT === 'import') v2 = v2.rg('/* ==V2 全局 begin', '/* zz');
if (MUT === 'lamp') v2 = v2.rg(/\.cu-mine-dot\.cu-mine-dot/g, '.zz');
const cuW = rd('pages/customer/index.wxml'), spW = rd('components/pg-spot/index.wxml'), spS = rd('components/pg-spot/index.wxss');
ok(v2.includes('/* ==V2 全局 begin'), 'app.wxss 里有全局 V2 段');
ok(/@import "\/app\.wxss"/.test(spS), 'pg-spot 自己引 /app.wxss（带上 v2）');
// 2026-10-05 终版合并期望值改：主线 8919fca0「§八-13 裁撤客户『我的存货』入口」把 cu-mine-dot 那颗灯连入口一起撤了，页里只剩看板那颗 mboard-dot；撤掉的那颗不许回来
for (const w of [cuW, spW]) { ok(/mboard-dot/.test(w) && !/cu-mine-dot/.test(w), '看板那颗灯的类在页里，「我的存货」那颗已随入口撤掉'); ok(!/lite/.test(w), '根上不带 lite（快照冻结）'); }
ok(/\.cu-mine-dot\.cu-mine-dot[^{]*\{/.test(v2) && /\.mboard-dot\.mboard-dot[^{]*\{/.test(v2), '全局灯珠规则双类加权，盖过页内同权重规则');
ok(!/\.v-customer|\.v-pg-spot/.test(v2), '全局里没有给这两处挂标记类的选择器');
console.log('结论：全局 V2 对客户现货生效（灯珠）；lite 继承不到（根无 lite，精简模式下仍是完整光环，如需降级要等首屏冻结解除）');
console.log(bad ? '✗ d926 有 ' + bad + ' 处' : '✅ d926 全过');
process.exit(bad ? 1 : 0);
