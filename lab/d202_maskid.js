// d202 · 2026-09-23 隐私返修（设计查出，审核派）：证件号不足 15 位原来原样返回，填错 / 半截的号明文露出
// 规则：≥15 位前 6 后 4；4～14 位只露后 2 位；≤3 位全星；空值回空。小程序 fmt.maskId 与云函数 api maskIdS 同一规则；
// 显示点：详情「司机身份证号」走 idMask（maskId），提车下拉走 maskId，改单差异走服务端 maskIdS
const fs = require('fs'), path = require('path');
process.env.NODE_PATH = [path.join(__dirname, 'node_modules'), path.join(__dirname, 'vendor/node_modules')].join(path.delimiter);
require('module').Module._initPaths();
let bad = 0;
const ok = (c, m) => { console.log((c ? '  ✅ ' : '  ❌ ') + m); if (!c) bad++; };
const { maskId } = require('../miniprogram/utils/fmt.js');
const SRC = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/index.js'), 'utf8');
const PROJ = fs.readFileSync(path.join(__dirname, '..', 'cloudfunctions/api/proj.js'), 'utf8');   // 2026-10-23 问092-18：maskIdS 搬进了 proj.js，调用处（SRC）仍在 index.js
const m = PROJ.match(/function maskIdS\(v\) \{[\s\S]*?\n\}/);
const maskIdS = m ? new Function(m[0] + '; return maskIdS;')() : null;
console.log('\n【d202】证件号打码');
// 样例全是编的，不是真号
const CASES = [
  ['正常 18 位', '110101199001011234', '110101********1234'],
  ['老证 15 位', '110101900101123', '110101********1123'],
  ['半截（10 位）', '1101011990', '********90'],
  ['短号（4 位）', '1234', '**34'],
  ['3 位', '123', '***'],
  ['1 位', '7', '*'],
  ['空值', '', ''],
  ['null', null, ''],
  ['带空格的半截', '1101 0119 90', '********90']
];
for (const [k, v, want] of CASES) {
  ok(maskId(v) === want, '小程序 maskId · ' + k + '：' + JSON.stringify(maskId(v)));
  ok(!!maskIdS && maskIdS(v) === want, '云函数 maskIdS · ' + k + '：' + JSON.stringify(maskIdS && maskIdS(v)));
}
ok(!CASES.slice(2, 6).some(([, v]) => maskId(v).indexOf(String(v).slice(0, 3)) >= 0), '★ 不足 15 位的：开头几位一位都不露');
const DJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail/index.js'), 'utf8');
const DW = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/detail/index.wxml'), 'utf8');
const PJ = fs.readFileSync(path.join(__dirname, '..', 'miniprogram/pages/plan/index.js'), 'utf8');
ok(/idMask: maskId\(d\.driverIdNo\)/.test(DJ) && /\{\{fullPii && showId \? o\.driverIdNo : o\.idMask\}\}/.test(DW), '详情页显示走 maskId（全号只给 fullPii 且点了「显示」）');
ok(/maskId\(x\.idNo\)/.test(PJ), '提计划页车辆下拉走 maskId');
ok(/k === 'driverIdNo' \? maskIdS/.test(SRC) && (SRC.match(/k === 'driverIdNo' \? maskIdS/g) || []).length === 2, '改单差异（两处）走 maskIdS');
console.log(bad ? ('\n❌ d202 有 ' + bad + ' 处不对') : '\n✅ d202 全部通过');
process.exit(bad ? 1 : 0);
