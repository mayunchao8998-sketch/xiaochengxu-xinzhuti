// 问1093-02（问892）：业务经理选择半屏放在 root-portal 里，不被宿主玻璃卡（backdrop-filter）困住。反证 MUT=1：去掉 root-portal 必红。
require('./_replace_gate');   // 问1104-29：替换式反证须真命中，否则记红
const fs = require('fs'), path = require('path');
let bad = 0, total = 0;
const ok = (c, m) => { total++; console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const MUT = process.env.MUT === '1';
let w = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/components/sales-pick/index.wxml'), 'utf8');
if (MUT) w = w.replace(/<\/?root-portal[^>]*>/g, '');
console.log('\n【d7923】问1093-02 业务经理半屏脱离玻璃卡' + (MUT ? '（反证）' : ''));
const code = w.replace(/<!--[\s\S]*?-->/g, '');
const m = code.match(/<root-portal[^>]*>([\s\S]*?)<\/root-portal>/);
ok(!!m && /<sheet\b/.test(m[1]) && /<\/sheet>/.test(m[1]), '<sheet> 整块在 root-portal 内');
ok(!!m && !/class="sp-row/.test(m[1]), '行（sp-row）仍在原位，不进 portal');
const sheets = (code.match(/<sheet\b/g) || []).length;
ok(sheets === 1, '组件内只有一个半屏');
const pw = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.wxml'), 'utf8');
ok(/<sales-pick wx:if="\{\{isAdmin\}\}"/.test(pw), '提计划页仍只对运维渲染');
console.log(bad ? '\n❌ d7923 有 ' + bad + ' 处不对（共 ' + total + ' 项）' : '\n✅ d7923 全部通过（' + total + ' 项）');
process.exit(bad ? 1 : 0);
