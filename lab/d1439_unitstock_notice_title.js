// d1439 · 单位寄存货提货通知单标题（审核 10-10；用户 10-04 定：标题去掉「（只记数量）」，全站不写说明性字样）
// 标题就是「单位寄存货提货通知单」，不带任何括注；反证：把括注加回去，检查必须红
const fs = require('fs'), path = require('path');
const F = path.join(__dirname, '..', 'cloudfunctions/api/unitstock_runtime.js');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
const title = src => { const m = /const aoa = \[\['([^']*)'\]/.exec(strip(src)); return m ? m[1] : null; };
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const src = fs.readFileSync(F, 'utf8');
ok(title(src) === '单位寄存货提货通知单', '标题恰为「单位寄存货提货通知单」（得「' + title(src) + '」）');
ok(!/只记数量|不涉及价格/.test(strip(src)), '服务端运行时代码（不含注释）里没有「只记数量」「不涉及价格」');
const old = src.replace("[['单位寄存货提货通知单']", "[['单位寄存货提货通知单（只记数量，不涉及价格）']");
ok(old !== src && title(old) !== '单位寄存货提货通知单' && /只记数量/.test(strip(old)), '反证：括注加回去，上两项判红');
console.log(bad ? '\n❌ d1439 有 ' + bad + ' 处不对' : '\n✅ d1439 全部通过');
process.exit(bad ? 1 : 0);
